import express from 'express';
import cors from 'cors';
import corsOptions from './config/cors.js';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { ZodError } from 'zod';

import apiRoutes from './routes/index.routes.js';
import { requestContextMiddleware } from './middlewares/requestContext.middleware.js';
import { reportError } from './services/errorReportingService.js';
import { getContext } from './utils/requestContext.js';
import { cleanupUploadedFiles } from './utils/cloudinary.js';
import { config } from './config/env.js';

// Inngest + notification webhooks
import { inngest } from './notifications/inngest.js';
import { processNotificationEvent, deliverChannelNotification } from './notifications/consumer.js';
import { serve } from 'inngest/express';
import { processResendWebhookEvent, verifyResendWebhook } from './notifications/webhooks/resendWebhook.js';

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (config.nodeEnv === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

app.use(requestContextMiddleware);

app.use(cors(corsOptions));

// Resend webhook - needs raw body for Svix signature verification
// Must be registered BEFORE express.json() so the body stream is not consumed.
app.post('/api/webhooks/resend', express.raw({ type: '*/*' }), async (req, res) => {
  try {
    const payload = req.body.toString('utf8');
    const headers = req.headers;

    // Verify Svix signature (throws on invalid)
    await verifyResendWebhook(payload, headers);

    // Resend puts { type, data } in the JSON body, not in headers.
    const parsed = JSON.parse(payload);
    const result = await processResendWebhookEvent({
      type: parsed.type,
      data: parsed.data,
    });

    res.status(200).json(result);
  } catch (err) {
    console.error('[Webhook] Resend webhook failed:', err.message);
    res.status(400).json({ message: 'Invalid webhook' });
  }
});

app.use(morgan('dev'));
app.use(express.json({ limit: '1mb' }));

// Inngest endpoint - serves as the event/function endpoint for Inngest Cloud
app.use(
  '/api/inngest',
  serve({
    client: inngest,
    functions: [processNotificationEvent, deliverChannelNotification],
  })
);
// app.use(express.urlencoded({ extended: true }));  // not needed for now. include Per-request savings when required.

const globalApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => config.nodeEnv === 'test',
  message: { message: 'Too many requests, please try again later.' },
});

// Basic health check route
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'OK', message: 'SchoolChakra API is running' });
});


// Import and use routes here
app.use('/api', globalApiLimiter, apiRoutes);

// 404 Handler
app.use((req, res, next) => {
  res.status(404).json({ message: 'API Endpoint Not Found' });
});

// Global Error Handler
app.use((err, req, res, next) => {
  // Always log the full error for server-side debugging
  console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err);

  cleanupUploadedFiles(req).catch(() => {});

  if (err.message?.startsWith("CORS:")) {
    return res.status(403).json({ error: err.message });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ message: 'Malformed JSON request body' });
  }

  if (err.name === 'MulterError') {
    const message = err.code === 'LIMIT_FILE_SIZE'
      ? 'Uploaded file exceeds the allowed size limit.'
      : err.message;
    return res.status(400).json({ message });
  }

  // 1. Our own AppError subclasses (isOperational = true) — safe to send message to client
  if (err.isOperational) {
    return res.status(err.statusCode).json({
      message: err.message,
      ...(err.code ? { code: err.code } : {}),
      ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {}),
    });
  }

  // 2. Zod validation errors (from middleware or thrown manually)
  if (err.name === 'ZodError' || err instanceof ZodError) {
    const issues = err.issues || err.errors || [];
    const fieldErrors = issues.map(e => ({
      field: e.path.join('.'),
      message: e.message
    }));
    return res.status(400).json({ message: 'Validation failed', errors: fieldErrors });
  }

  // 3. Prisma known error codes — translate to client-friendly messages
  if (err.code === 'P2002') {
    // Unique constraint violation
    const target = err.meta?.target;
    let field = 'record';
    if (Array.isArray(target)) field = target.join(', ');
    else if (typeof target === 'string') field = target;
    return res.status(409).json({ message: `A record with this ${field} already exists.` });
  }
  if (err.code === 'P2003') {
    // Foreign key constraint failure
    return res.status(400).json({ message: 'Cannot complete this action because it references related records. Please remove dependent data first.' });
  }
  if (err.code === 'P2025') {
    // Record not found
    return res.status(404).json({ message: 'The requested record was not found.' });
  }

  const status = err.statusCode || err.status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return res.status(status).json({ message: err.message || 'Request failed' });
  }

  // 4. Unknown / unexpected errors — NEVER leak internals to the client
  const contextStore = getContext();
  // Non-blocking fire-and-forget
  reportError(err, contextStore).catch(() => {});

  res.status(500).json({
    message: 'An unexpected server error occurred. Please try again later.'
  });
});

export default app;
