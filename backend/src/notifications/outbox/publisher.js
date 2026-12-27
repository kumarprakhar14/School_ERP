// Outbox publisher - independent polling loop for publishing outbox events to Inngest
// Runs in the backend process; NOT dependent on Inngest for recovery.
import crypto from 'crypto';
import { inngest } from '../inngest.js';
import {
  claimPendingOutboxRows,
  markOutboxPublished,
  markOutboxFailed,
  recoverAbandonedClaims,
  processFailedOutboxBackoff,
  scheduleOutboxRetry,
} from './repository.js';

let publisherInterval = null;
let isRunning = false;
let instanceId = '';
let batchInProgress = false;

/**
 * Initialize the outbox publisher.
 * @param {Object} options
 * @param {string} options.instanceId - unique id for this publisher instance
 * @param {number} options.pollIntervalMs - poll interval in ms (default 5000)
 * @param {number} options.batchSize - max rows per poll (default 10)
 * @param {number} options.leaseTtlMs - lease TTL in ms (default 300000)
 */
export function startOutboxPublisher({
  instanceId: id = `publisher-${crypto.randomUUID().slice(0, 8)}`,
  pollIntervalMs = 5000,
  batchSize = 10,
  leaseTtlMs = 300000,
} = {}) {
  if (isRunning) {
    console.warn('[Outbox] Publisher already running');
    return;
  }

  instanceId = id;
  isRunning = true;

  console.log(`[Outbox] Publisher started (instance=${instanceId}, pollInterval=${pollIntervalMs}ms)`);

  // Run immediately on start, then on interval
  batchInProgress = true;
  processBatch({ batchSize, instanceId, leaseTtlMs })
    .catch((err) => {
      console.error('[Outbox] Initial batch failed:', err.message);
    })
    .finally(() => {
      batchInProgress = false;
    });

  publisherInterval = setInterval(() => {
    if (batchInProgress) return; // overlap guard: never run two batches concurrently
    batchInProgress = true;
    processBatch({ batchSize, instanceId, leaseTtlMs })
      .catch((err) => {
        console.error('[Outbox] Batch failed:', err.message);
      })
      .finally(() => {
        batchInProgress = false;
      });
  }, pollIntervalMs);
  publisherInterval.unref?.();
}

/**
 * Stop the outbox publisher.
 */
export function stopOutboxPublisher() {
  if (!isRunning) return;
  if (publisherInterval) {
    clearInterval(publisherInterval);
    publisherInterval = null;
  }
  isRunning = false;
  console.log(`[Outbox] Publisher stopped (instance=${instanceId})`);
}

export function isOutboxPublisherRunning() {
  return isRunning;
}

/**
 * Process one batch: claim, publish, mark, recover.
 */
async function processBatch({ batchSize, instanceId, leaseTtlMs }) {
  // Step 1: Recover abandoned claims first
  const recovered = await recoverAbandonedClaims();
  if (recovered > 0) {
    console.log(`[Outbox] Recovered ${recovered} abandoned claim(s)`);
  }

  // Step 2: Process failed backoff (move eligible FAILED rows back to PENDING)
  const { pending, permanentlyFailed } = await processFailedOutboxBackoff();
  if (pending > 0) {
    console.log(`[Outbox] Moved ${pending} failed row(s) back to PENDING`);
  }
  if (permanentlyFailed > 0) {
    console.log(`[Outbox] Marked ${permanentlyFailed} row(s) as PERMANENTLY_FAILED`);
  }

  // Step 3: Claim pending rows
  const rows = await claimPendingOutboxRows(batchSize, instanceId, leaseTtlMs);
  if (rows.length === 0) return;

  console.log(`[Outbox] Claimed ${rows.length} row(s)`);

  // Step 4: Publish each to Inngest
  for (const row of rows) {
    try {
      await publishToInngest(row);
      await markOutboxPublished(row.id);
      console.log(`[Outbox] Published event ${row.eventType} (id=${row.id})`);
    } catch (err) {
      console.error(`[Outbox] Failed to publish ${row.eventType} (id=${row.id}):`, err.message);
      await markOutboxFailed(row.id, err.message);

      // Schedule retry with backoff
      const currentAttempt = row.backoffAttempts || 0;
      if (currentAttempt < (row.maxBackoffAttempts || 5)) {
        await scheduleOutboxRetry(row.id, currentAttempt);
      }
    }
  }
}

/**
 * Publish an outbox row to Inngest with deterministic event ID.
 * The Inngest event ID = outbox row id, ensuring idempotent consumption.
 */
async function publishToInngest(row) {
  const eventName = `app/notification.event.${row.eventType}`;

  await inngest.send({
    name: eventName,
    id: row.id, // deterministic: same as outbox row id
    data: {
      outboxId: row.id,
      idempotencyKey: row.idempotencyKey,
      eventType: row.eventType,
      gate: row.gate,
      preferenceCategory: row.preferenceCategory,
      schoolId: row.schoolId,
      payload: row.payload,
      occurredAt: row.payload?.occurredAt || row.createdAt,
    },
  });
}

// Export crypto for instanceId generation
