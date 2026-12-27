import { config } from '../config/env.js';
import prisma from '../utils/db.js';
import crypto from 'crypto';
import os from 'os';

const SENSITIVE_KEYS = [
  'password', 'confirmpassword', 'token', 'accesstoken', 'refreshtoken',
  'authorization', 'bearer', 'cookie', 'otp', 'secret', 'apikey',
  'privatekey', 'vapid', 'cloudinary', 'databaseurl', 'directurl', 'jwt',
  'creditcard', 'upi', 'utr', 'referenceno', 'contactdetails', 'session',
  'email', 'phone', 'phoneno', 'mobile', 'address', 'name', 'studentname', 'parentname',
  'father', 'mother', 'dob', 'dateofbirth', 'aadhaar', 'aadhar', 'pan',
  'cvv', 'pin', 'bank', 'ifsc', 'credential', 'salt', 'hash', 'endpoint',
  'authtoken', 'authcode', 'authkey', 'authsecret', 'basicauth', 'oauth'
];

const MAX_SANITIZE_DEPTH = 6;

const sanitizeText = (value) => {
  if (typeof value !== 'string') return value;
  return value
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/eyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+/g, '[REDACTED_JWT]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]')
    .replace(/\b\d{10,16}\b/g, '[REDACTED_NUMBER]');
};

const sanitizeRoute = (originalUrl) => {
  if (!originalUrl || typeof originalUrl !== 'string') return originalUrl;
  const qIndex = originalUrl.indexOf('?');
  if (qIndex === -1) return originalUrl;
  const pathPart = originalUrl.slice(0, qIndex);
  try {
    const params = new URLSearchParams(originalUrl.slice(qIndex + 1));
    const keys = [...new Set([...params.keys()])];
    if (keys.length === 0) return pathPart;
    return `${pathPart}?${keys.map((k) => `${encodeURIComponent(k)}=[REDACTED]`).join('&')}`;
  } catch {
    return pathPart;
  }
};

const maskIp = (ip) => {
  if (!ip || typeof ip !== 'string') return null;
  if (ip.includes('.')) {
    const parts = ip.split('.');
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.${parts[2]}.0`;
  }
  if (ip.includes(':')) {
    return `${ip.split(':').slice(0, 3).join(':')}::`;
  }
  return '[REDACTED]';
};

/**
 * Recursively sanitize sensitive fields in an object with cycle and depth guards.
 */
export const sanitizeData = (data, depth = 0, seen = new WeakSet()) => {
  if (data === null || data === undefined) return data;
  if (typeof data === 'string') return sanitizeText(data);
  if (typeof data !== 'object') return data;
  if (data instanceof Date) return isNaN(data.getTime()) ? null : data.toISOString();
  if (depth >= MAX_SANITIZE_DEPTH) return '[TRUNCATED]';
  if (seen.has(data)) return '[CIRCULAR]';
  seen.add(data);

  if (Array.isArray(data)) {
    return data.slice(0, 50).map(item => sanitizeData(item, depth + 1, seen));
  }

  const sanitized = {};
  for (const [key, value] of Object.entries(data)) {
    const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');

    if (SENSITIVE_KEYS.some(k => normalizedKey.includes(k))) {
      sanitized[key] = '[REDACTED]';
    } else if (typeof value === 'object' && value !== null) {
      sanitized[key] = sanitizeData(value, depth + 1, seen);
    } else {
      sanitized[key] = sanitizeText(value);
    }
  }
  return sanitized;
};

/**
 * Generate a deterministic fingerprint for an error
 */
const generateFingerprint = (errorName, errorMessage, stackTrace) => {
  // Try to extract the first meaningful stack frame
  const stackLines = stackTrace ? stackTrace.split('\n') : [];
  const firstFrame = stackLines.find(line => line.includes('at ') && !line.includes('node:internal')) || '';
  
  const rawFingerprint = `${errorName}|${errorMessage}|${firstFrame}`;
  return crypto.createHash('sha256').update(rawFingerprint).digest('hex');
};

export const signWebhookPayload = (payloadJson, secret, timestamp) => {
  const signedContent = `${timestamp}.${payloadJson}`;
  return `sha256=${crypto.createHmac('sha256', secret).update(signedContent).digest('hex')}`;
};

/**
 * Main function to handle production error reporting asynchronously
 */
export const reportError = async (err, contextStore) => {
  try {
    if (config.nodeEnv !== 'production') return;

    // Build Request Context
    const req = contextStore?.get('req');
    const requestId = contextStore?.get('requestId');
    
    const requestBody = req?.body ? sanitizeData(req.body) : null;
    const queryParams = req?.query ? sanitizeData(req.query) : null;
    const routeParams = req?.params ? sanitizeData(req.params) : null;
    const clientIp = maskIp(contextStore?.get('ip') || req?.ip);
    const rawUserAgent = contextStore?.get('userAgent') || req?.get('User-Agent');
    const userAgent = typeof rawUserAgent === 'string' ? rawUserAgent.slice(0, 256) : null;
    const httpMethod = req?.method;
    const apiRoute = sanitizeRoute(req?.originalUrl);

    const schoolId = contextStore?.get('schoolId');
    const schoolName = contextStore?.get('schoolName');
    const userId = contextStore?.get('userId');
    const userRole = contextStore?.get('userRole');

    // Error details
    const errorName = err.name || 'Error';
    const rawErrorMessage = err.message || 'Unknown error';
    const rawStackTrace = err.stack || '';
    const errorMessage = sanitizeText(rawErrorMessage);
    const stackTrace = sanitizeText(rawStackTrace);
    
    const stackLines = stackTrace.split('\n');
    const rootStackFrame = stackLines.find(line => line.includes('at ') && !line.includes('node:internal')) || null;

    const fingerprint = generateFingerprint(errorName, rawErrorMessage, rawStackTrace);

    const environment = config.nodeEnv;
    const appVersion = config.appVersion || null;
    const gitCommit = config.gitCommit || null;
    const hostname = os.hostname();
    const serverUptime = process.uptime();

    // 1. Database Persistence & Deduplication
    let dbRecord;
    let isFirstOccurrence = false;
    
    // Find unresolved error with same fingerprint
    dbRecord = await prisma.productionError.findFirst({
      where: {
        fingerprint,
        resolutionStatus: 'UNRESOLVED'
      }
    });

    if (dbRecord) {
      dbRecord = await prisma.productionError.update({
        where: { id: dbRecord.id },
        data: {
          occurrenceCount: { increment: 1 },
          lastSeenAt: new Date(),
        }
      });
    } else {
      try {
        isFirstOccurrence = true;
        dbRecord = await prisma.productionError.create({
          data: {
            fingerprint,
            errorName,
            errorMessage,
            stackTrace,
            rootStackFrame,
            httpStatusCode: 500,
            httpMethod,
            apiRoute,
            requestId,
            schoolId,
            schoolName,
            userId,
            userRole,
            requestBody,
            queryParams,
            routeParams,
            clientIp,
            userAgent,
            environment,
            appVersion,
            gitCommit,
            hostname,
            serverUptime,
            reportingStatus: 'PENDING',
            occurrenceCount: 1
          }
        });
      } catch (createErr) {
        if (createErr?.code === 'P2002') {
          isFirstOccurrence = false;
          const existing = await prisma.productionError.findFirst({
            where: { fingerprint, resolutionStatus: 'UNRESOLVED' }
          });
          if (!existing) throw createErr;
          dbRecord = await prisma.productionError.update({
            where: { id: existing.id },
            data: {
              occurrenceCount: { increment: 1 },
              lastSeenAt: new Date(),
            }
          });
        } else {
          throw createErr;
        }
      }
    }

    // 2. Transmit to n8n Webhook
    if (config.errorReportingWebhookUrl) {
      console.log(`[Error Reporter] Sending error ${fingerprint} to webhook...`);
      
      const payload = {
        environment,
        timestamp: new Date().toISOString(),
        requestId,
        httpMethod,
        route: apiRoute,
        statusCode: 500,
        school: { id: schoolId, name: schoolName },
        user: { id: userId, role: userRole },
        requestMetadata: {
          query: queryParams,
          params: routeParams,
          body: requestBody,
          ip: clientIp,
          userAgent
        },
        serverMetadata: {
          appVersion,
          gitCommit,
          hostname,
          uptime: serverUptime,
          nodeVersion: process.version,
          processId: process.pid
        },
        error: {
          name: errorName,
          message: errorMessage,
          stackTrace
        },
        fingerprint,
        occurrenceCount: dbRecord.occurrenceCount,
        errorId: dbRecord.id,
        isFirstOccurrence,
        reportingStatus: 'PENDING'
      };

      // Ensure undefined fields are removed if they are empty
      if (!payload.serverMetadata.appVersion) delete payload.serverMetadata.appVersion;
      if (!payload.serverMetadata.gitCommit) delete payload.serverMetadata.gitCommit;

      try {
        if (!config.errorReportingWebhookSecret) {
          throw new Error('ERROR_REPORTING_WEBHOOK_SECRET is not configured; refusing to send unsigned webhook');
        }
        const payloadJson = JSON.stringify(payload);
        const timestamp = String(Math.floor(Date.now() / 1000));
        const headers = {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.errorReportingWebhookSecret}`,
          'X-Webhook-Timestamp': timestamp,
          'X-Webhook-Signature': signWebhookPayload(payloadJson, config.errorReportingWebhookSecret, timestamp),
        };

        const response = await fetch(config.errorReportingWebhookUrl, {
          method: 'POST',
          headers,
          body: payloadJson,
          signal: AbortSignal.timeout(5000),
        });

        if (response.ok) {
          await prisma.productionError.update({
            where: { id: dbRecord.id },
            data: { reportingStatus: 'SENT' }
          });
          console.log(`[Error Reporter] Successfully sent error to webhook.`);
        } else {
          throw new Error(`Webhook returned status ${response.status}`);
        }
      } catch (webhookErr) {
        await prisma.productionError.update({
          where: { id: dbRecord.id },
          data: { reportingStatus: 'FAILED' }
        });
        console.error(`[Error Reporter] Failed to send webhook:`, webhookErr.message);
      }
    }

  } catch (reporterError) {
    // Fail silently so we don't break the response lifecycle
    console.error(`[Error Reporter] Internal failure during error reporting:`, reporterError);
  }
};
