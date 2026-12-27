// Channel dispatcher - routes approved delivery instructions to channel adapters
// Each channel executes independently; one channel's failure never blocks another.

import { deliverEmail } from './channels/emailAdapter.js';
// In-app adapter wraps existing notificationService.js (Web Push + UserNotification + NotificationLog)
// import { deliverInApp } from './channels/inAppAdapter.js';
// WhatsApp adapter (placeholder - provider TBD)
// import { deliverWhatsApp } from './channels/whatsappAdapter.js';

/**
 * Channel adapter interface contract:
 * deliver({ recipient, event, school, attemptNumber }) => Promise<{
 *   status: 'SENT' | 'FAILED' | 'SKIPPED',
 *   providerMessageId?: string,
 *   providerStatus?: string,
 *   error?: { code, message, retryable },
 *   templateVars?: Object,
 *   message?: Object
 * }>
 */

// Adapter registry - maps channel name to deliver function
const ADAPTER_REGISTRY = {
  email: deliverEmail,
  // in_app: deliverInApp,   // wire up when inAppAdapter is created
  // whatsapp: deliverWhatsApp, // wire up when whatsappAdapter is created
};

/**
 * Dispatch approved delivery instructions to channel adapters.
 * Executes channels in parallel (Promise.allSettled semantics) so one
 * channel's failure never prevents another channel from executing.
 *
 * @param {Object} params
 * @param {Array} params.deliveries - array of { recipient, channel, event, school, attemptNumber }
 * @returns {Promise<Array<{recipient, channel, result}>>}
 */
export async function dispatchDeliveries({ deliveries }) {
  const results = await Promise.allSettled(
    deliveries.map(async ({ recipient, channel, event, school, attemptNumber = 0 }) => {
      const adapter = ADAPTER_REGISTRY[channel];
      if (!adapter) {
        return {
          recipient,
          channel,
          result: {
            status: 'FAILED',
            reason: `no_adapter_for_channel:${channel}`,
            error: { code: 'NO_ADAPTER', message: `No adapter registered for channel: ${channel}`, retryable: false },
          },
        };
      }

      try {
        const result = await adapter({ recipient, event, school, attemptNumber });
        return { recipient, channel, result };
      } catch (err) {
        return {
          recipient,
          channel,
          result: {
            status: 'FAILED',
            reason: 'adapter_error',
            error: {
              code: 'ADAPTER_ERROR',
              message: err.message,
              retryable: true,
            },
          },
        };
      }
    })
  );

  // Normalize settled results (convert rejected promises to failures)
  return results.map((r, idx) => {
    if (r.status === 'rejected') {
      return {
        recipient: deliveries[idx].recipient,
        channel: deliveries[idx].channel,
        result: {
          status: 'FAILED',
          reason: 'unhandled_error',
          error: { code: 'UNHANDLED', message: r.reason?.message || String(r.reason), retryable: true },
        },
      };
    }
    return r.value;
  });
}

/**
 * Register a channel adapter (allows adding new channels without modifying dispatcher).
 *
 * @param {string} channel
 * @param {Function} deliverFn
 */
export function registerChannelAdapter(channel, deliverFn) {
  ADAPTER_REGISTRY[channel] = deliverFn;
}

export { ADAPTER_REGISTRY };
