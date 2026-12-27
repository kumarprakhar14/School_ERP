import { config } from './config/env.js';
import cronJob from './utils/cron.js';
import { initializeWebPush } from './services/notificationService.js';
import { startOutboxPublisher, stopOutboxPublisher } from './notifications/outbox/publisher.js';
import app from './app.js';

if (config.nodeEnv==="production") {
    cronJob.start();
}

// Initialize web-push VAPID credentials
initializeWebPush();

// Start outbox publisher (independent of Inngest for recovery)
startOutboxPublisher({
  instanceId: `publisher-${process.pid}`,
  pollIntervalMs: 5000,
  batchSize: 10,
  leaseTtlMs: 300000,
});

const PORT = config.port;

const server = app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

// Graceful shutdown: stop accepting requests and halt the outbox publisher.
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    console.log(`[Server] ${signal} received, shutting down...`);
    stopOutboxPublisher();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 10000).unref();
  });
}
