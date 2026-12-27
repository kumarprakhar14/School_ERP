// Outbox repository - atomic claiming, idempotency, and recovery
import prisma from '../../utils/db.js';
import crypto from 'crypto';

/**
 * Generate a deterministic idempotency key for a business event.
 * Includes a sequence index so the same entity can legitimately produce
 * multiple events of the same type.
 *
 * @param {string} eventType
 * @param {string} entityType
 * @param {string} entityId
 * @param {number} sequenceIndex - 0-based index to distinguish multiple events
 * @returns {string} SHA-256 hex digest
 */
export function generateIdempotencyKey(eventType, entityType, entityId, sequenceIndex = 0) {
  const input = `${eventType}|${entityType}|${entityId}|${sequenceIndex}`;
  return crypto.createHash('sha256').update(input).digest('hex');
}

/**
 * Create a PENDING outbox record inside a business transaction.
 * Must be called within an existing Prisma $transaction (pass `tx`).
 *
 * @param {import('@prisma/client').Prisma.TransactionClient} tx
 * @param {Object} data
 * @param {string} data.eventType
 * @param {'SERVICE_GATE'|'FEATURE_GATE'} data.gate
 * @param {string} data.preferenceCategory
 * @param {string|null} data.schoolId
 * @param {Object} data.payload - lightweight event contract
 * @param {string} data.idempotencyKey
 * @returns {Promise<Object>} created outbox row
 */
export async function createOutboxRow(tx, { eventType, gate, preferenceCategory, schoolId, payload, idempotencyKey }) {
  const db = tx || prisma;
  return db.notificationOutbox.create({
    data: {
      idempotencyKey,
      eventType,
      gate,
      preferenceCategory,
      schoolId,
      payload,
      status: 'PENDING',
    },
  });
}

/**
 * Emit a notification event from a business module.
 * Writes a PENDING outbox row. The caller is responsible for including this
 * inside the same Prisma $transaction as the business mutation.
 *
 * @param {Object} params
 * @param {string} params.eventType
 * @param {'SERVICE_GATE'|'FEATURE_GATE'} params.gate
 * @param {string} params.preferenceCategory
 * @param {string|null} params.schoolId
 * @param {Object} params.payload
 * @param {string} params.idempotencyKey
 * @param {import('@prisma/client').Prisma.TransactionClient} [params.tx] - optional transaction client
 * @returns {Promise<Object>}
 */
export async function emitNotificationEvent({ eventType, gate, preferenceCategory, schoolId, payload, idempotencyKey, tx }) {
  const db = tx || prisma;
  try {
    return await db.notificationOutbox.create({
      data: {
        idempotencyKey,
        eventType,
        gate,
        preferenceCategory,
        schoolId,
        payload,
        status: 'PENDING',
      },
    });
  } catch (err) {
    // Unique constraint on idempotencyKey means this event was already emitted
    // (e.g., retry after partial failure). Treat as idempotent success.
    if (err.code === 'P2002') {
      return { idempotencyKey, status: 'DUPLICATE' };
    }
    throw err;
  }
}

/**
 * Atomically claim a batch of PENDING outbox rows using FOR UPDATE SKIP LOCKED.
 * Multiple publisher instances can run concurrently without blocking each other.
 *
 * @param {number} limit - max rows to claim
 * @param {string} claimedBy - publisher instance id
 * @param {number} leaseTtlMs - lease TTL in milliseconds
 * @returns {Promise<Array>} claimed outbox rows
 */
export async function claimPendingOutboxRows(limit = 10, claimedBy, leaseTtlMs = 300000) {
  const now = new Date();
  const leaseExpiresAt = new Date(now.getTime() + leaseTtlMs);

  // Raw SQL for FOR UPDATE SKIP LOCKED (Prisma doesn't expose it directly)
  const rows = await prisma.$queryRawUnsafe(`
    WITH claimed AS (
      UPDATE "NotificationOutbox"
      SET status = 'CLAIMED',
          "claimedAt" = now(),
          "claimedBy" = $2,
          "leaseExpiresAt" = $3,
          "updatedAt" = now()
      WHERE id IN (
        SELECT id FROM "NotificationOutbox"
        WHERE status = 'PENDING'
        ORDER BY "createdAt" ASC
        LIMIT $1
        FOR UPDATE SKIP LOCKED
      )
      RETURNING *
    )
    SELECT * FROM claimed;
  `, limit, claimedBy, leaseExpiresAt);

  return rows;
}

/**
 * Mark an outbox row as PUBLISHED.
 *
 * @param {string} id - outbox row id
 * @returns {Promise<void>}
 */
export async function markOutboxPublished(id) {
  await prisma.notificationOutbox.update({
    where: { id },
    data: {
      status: 'PUBLISHED',
      publishedAt: new Date(),
      updatedAt: new Date(),
    },
  });
}

/**
 * Mark an outbox row as FAILED with an error message.
 *
 * @param {string} id - outbox row id
 * @param {string} error
 * @returns {Promise<void>}
 */
export async function markOutboxFailed(id, error) {
  await prisma.notificationOutbox.update({
    where: { id },
    data: {
      status: 'FAILED',
      lastError: error,
      attempts: { increment: 1 },
      updatedAt: new Date(),
    },
  });
}

/**
 * Recover abandoned CLAIMED rows whose lease has expired.
 * Resets them back to PENDING so they can be reclaimed.
 *
 * @returns {Promise<number>} number of recovered rows
 */
export async function recoverAbandonedClaims() {
  const result = await prisma.notificationOutbox.updateMany({
    where: {
      status: 'CLAIMED',
      leaseExpiresAt: { lt: new Date() },
    },
    data: {
      status: 'PENDING',
      claimedAt: null,
      claimedBy: null,
      leaseExpiresAt: null,
      updatedAt: new Date(),
    },
  });
  return result.count;
}

/**
 * Transition FAILED rows back to PENDING when their backoff has elapsed.
 * Rows that exceed maxBackoffAttempts become PERMANENTLY_FAILED.
 *
 * @returns {Promise<{pending: number, permanentlyFailed: number}>}
 */
export async function processFailedOutboxBackoff() {
  const now = new Date();

  // Move FAILED rows back to PENDING if backoff has elapsed and attempts remain
  const pendingResult = await prisma.notificationOutbox.updateMany({
    where: {
      status: 'FAILED',
      nextAttemptAt: { lte: now },
      backoffAttempts: { lt: prisma.notificationOutbox.fields.maxBackoffAttempts },
    },
    data: {
      status: 'PENDING',
      backoffAttempts: { increment: 1 },
      updatedAt: new Date(),
    },
  });

  // Permanently fail rows that exhausted backoff attempts
  const permanentResult = await prisma.notificationOutbox.updateMany({
    where: {
      status: 'FAILED',
      backoffAttempts: { gte: prisma.notificationOutbox.fields.maxBackoffAttempts },
    },
    data: {
      status: 'PERMANENTLY_FAILED',
      updatedAt: new Date(),
    },
  });

  return { pending: pendingResult.count, permanentlyFailed: permanentResult.count };
}

/**
 * Schedule a retry backoff for a failed outbox row.
 * Exponential backoff: 1m, 5m, 30m, 2h, 8h
 *
 * @param {string} id - outbox row id
 * @param {number} currentAttempt - current backoff attempt index (0-based)
 * @returns {Promise<void>}
 */
export async function scheduleOutboxRetry(id, currentAttempt) {
  const backoffMinutes = [1, 5, 30, 120, 480];
  const minutes = backoffMinutes[Math.min(currentAttempt, backoffMinutes.length - 1)];
  const nextAttemptAt = new Date(Date.now() + minutes * 60 * 1000);

  await prisma.notificationOutbox.update({
    where: { id },
    data: {
      status: 'FAILED',
      nextAttemptAt,
      updatedAt: new Date(),
    },
  });
}
