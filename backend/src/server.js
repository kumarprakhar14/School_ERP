import { config } from './config/env.js';
import cronJob from './utils/cron.js';
import { initializeWebPush } from './services/notificationService.js';
import { startOutboxPublisher } from './notifications/outbox/publisher.js';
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

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
