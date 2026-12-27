// Notification consumer - central orchestration component
// Validates events → resolves registry → resolves audience → evaluates policy
// → generates delivery instructions → dispatches channel workflows → records state

import prisma from '../utils/db.js';
import { inngest } from './inngest.js';
import { getEventDefinition, resolveAudienceParams } from './eventRegistry.js';
import { resolveAudience } from './audienceResolver.js';
import { evaluatePolicyBatch } from './policyEvaluator.js';
import { createNotificationDelivery, getSchoolConfig, getUserPreferences, getDeliveryByEventRecipientChannel } from './deliveryRepository.js';
import { renderEmailMessage } from './channels/emailAdapter.js';
import { mapTemplateVariables } from './templates/index.js';

// Inngest event function: processes incoming notification events
export const processNotificationEvent = inngest.createFunction(
  { id: 'process-notification-event', name: 'Process Notification Event', triggers: { event: 'app/notification.event.*' } },
  async ({ event, step }) => {
    // Step 1: Validate incoming event.
    // Publisher sends { outboxId, eventType, gate, preferenceCategory, schoolId, payload }
    // where the full NotificationEvent contract lives INSIDE payload
    // (payload.actor/metadata/entity/eventId...). Read actor/metadata from there.
    const data = event.data || {};
    const payload = data.payload || {};
    const eventType = data.eventType || payload.eventType;
    const gate = data.gate || payload.gate;
    const preferenceCategory = data.preferenceCategory || payload.preferenceCategory;
    const schoolId = data.schoolId ?? payload.schoolId ?? null;
    const actor = payload.actor;
    const metadata = payload.metadata || {};
    const entity = payload.entity;
    const occurredAt = payload.occurredAt || data.occurredAt;
    const eventId = data.outboxId || payload.eventId || event.id;

    const eventDef = getEventDefinition(eventType);
    if (!eventDef) {
      // Terminal (poison) — retrying can never register the type.
      console.error(`[Notification] Unregistered event type: ${eventType}`);
      return { status: 'unregistered_event', eventType };
    }

    // Validate payload against schema (terminal on failure — do not retry poison)
    const validation = eventDef.validate(payload);
    if (!validation.success) {
      console.error(`[Notification] Payload validation failed for ${eventType}: ${validation.error}`);
      return { status: 'invalid_payload', eventType, error: validation.error };
    }

    // Step 2: Resolve audience ('${entity.id}' placeholders -> payload values;
    // NOTICE_CREATED roles come from metadata.targetRoles when present)
    const audienceParams = resolveAudienceParams(eventDef.audienceResolver.params, payload);
    if ((eventType === 'NOTICE_CREATED' || eventType === 'NOTICE_UPDATED') && Array.isArray(metadata.targetRoles) && metadata.targetRoles.length > 0) {
      audienceParams.roles = metadata.targetRoles;
    }
    const recipients = await step.run('resolve-audience', async () => {
      return resolveAudience({
        strategy: eventDef.audienceResolver.strategy,
        params: audienceParams,
        schoolId,
      });
    });

    if (recipients.length === 0) {
      return { status: 'no_recipients', eventType, recipientCount: 0 };
    }

    // Step 3: Load school config + branding + user preferences (for policy/templates)
    const schoolConfigs = await step.run('load-school-config', async () => {
      const configs = {};
      if (schoolId) {
        const config = await getSchoolConfig(schoolId);
        configs[schoolId] = config;
      }
      return configs;
    });

    const schoolBranding = await step.run('load-school-branding', async () => {
      if (!schoolId) return null;
      const school = await prisma.school.findUnique({
        where: { id: schoolId },
        select: { id: true, name: true, settings: { select: { themeColor: true } } },
      });
      if (!school) return { id: schoolId, name: 'SchoolChakra', themeColor: '#3b82f6' };
      return { id: school.id, name: school.name, themeColor: school.settings?.themeColor || '#3b82f6' };
    });

    const userPreferences = await step.run('load-user-preferences', async () => {
      const prefs = {};
      for (const r of recipients) {
        prefs[r.userId] = await getUserPreferences(r.userId);
      }
      return prefs;
    });

    // Step 4: Evaluate policy for all (recipient, channel) combinations
    const channels = eventDef.supportedChannels;
    const schoolConfig = schoolId ? schoolConfigs[schoolId] : null;

    const policyResults = await step.run('evaluate-policy', async () => {
      return evaluatePolicyBatch({
        event: { gate, preferenceCategory, schoolId, eventType },
        recipients,
        channels,
        eventDefinition: eventDef,
        schoolConfig,
        userPreferencesByUserId: userPreferences,
      });
    });

    // Step 5: Generate approved delivery instructions
    const approved = policyResults.filter((r) => r.decision.allowed);

    if (approved.length === 0) {
      return { status: 'no_approved_deliveries', eventType, evaluatedCount: policyResults.length };
    }

    // Step 6: Create delivery records (QUEUED) + fan out to channel workflows
    const deliveryInstructions = await step.run('create-delivery-records', async () => {
      const instructions = [];
      for (const { recipient, channel } of approved) {
        const delivery = await createNotificationDelivery({
          eventId,
          eventType,
          gate,
          preferenceCategory,
          recipientUserId: recipient.userId,
          recipientSchoolId: recipient.schoolId,
          channel,
        });
        instructions.push({
          deliveryId: delivery.id,
          recipient,
          channel,
          event: {
            eventId,
            eventType,
            gate,
            preferenceCategory,
            schoolId,
            actor,
            metadata,
            entity,
            occurredAt,
          },
          school: schoolBranding || (schoolId ? { id: schoolId } : null),
          attemptNumber: 0,
        });
      }
      return instructions;
    });

    // Step 7: Fan out to per-channel delivery workflows (independent)
    // Each delivery is independently executable and retryable
    await step.run('fan-out-channel-deliveries', async () => {
      // In a real implementation, this would trigger inngest.send for each
      // deliver-channel-notification function. Here we invoke directly
      // within the step boundary for durability.
      for (const instruction of deliveryInstructions) {
        await inngest.send({
          name: 'app/notification.deliver.channel',
          id: `${instruction.deliveryId}-${instruction.channel}`, // deterministic
          data: instruction,
        });
      }
    });

    return {
      status: 'processed',
      eventType,
      recipientCount: recipients.length,
      approvedDeliveryCount: deliveryInstructions.length,
    };
  }
);

// Inngest event function: delivers a single notification through a single channel
export const deliverChannelNotification = inngest.createFunction(
  { id: 'deliver-channel-notification', name: 'Deliver Channel Notification', triggers: { event: 'app/notification.deliver.channel' } },
  async ({ event, step, attempt }) => {
    const rawData = event.data || {};
    const deliveryId = rawData.deliveryId || rawData.id || `unknown_${Date.now()}`;
    const recipient = rawData.recipient || { userId: 'unknown', schoolId: null, role: 'UNKNOWN' };
    const channel = rawData.channel || 'in_app';
    const notificationEvent = rawData.event || { eventType: 'UNKNOWN', gate: 'FEATURE_GATE', preferenceCategory: 'general', schoolId: null, actor: {}, metadata: {}, occurredAt: new Date().toISOString() };
    const school = rawData.school || { id: recipient.schoolId || null, name: 'Unknown School' };
    const inboundAttemptNumber = typeof rawData.attemptNumber === 'number' ? rawData.attemptNumber : 0;

    // Effective attempt index MUST advance across Inngest retries: the
    // inbound event payload always carries attemptNumber=0. Derive it from
    // the max of (a) Inngest's zero-indexed `attempt`, (b) the persisted
    // NotificationDelivery.attempts count. The DB read is intentionally NOT
    // wrapped in step.run — a memoized step would freeze the stale value
    // across retries of this run.
    let persistedAttempts = 0;
    try {
      const existing = await getDeliveryByEventRecipientChannel({
        eventId: notificationEvent.eventId || deliveryId,
        recipientUserId: recipient.userId,
        channel,
      });
      persistedAttempts = existing?.attempts || 0;
    } catch (err) {
      console.warn('[Deliver] Could not load persisted attempts, falling back to Inngest attempt:', err.message);
    }
    const attemptNumber = Math.max(inboundAttemptNumber, attempt || 0, persistedAttempts);

    console.log(`[Deliver] Processing deliveryId=${deliveryId} channel=${channel} attempt=${attemptNumber} (inngestAttempt=${attempt || 0}, persistedAttempts=${persistedAttempts})`);

    // Step 1: Render message inside the step; the returned value must be
    // JSON-serializable (html/text/subject strings) — never functions.
    let renderedMessage = null;
    if (channel === 'email') {
      renderedMessage = await step.run('render-email', async () => {
        const templateVars = mapTemplateVariables(notificationEvent, recipient, school);
        return renderEmailMessage(notificationEvent.eventType, templateVars);
      });
    }

    // Step 2: Call provider (channel adapter), passing the rendered message
    const deliveryResult = await step.run('call-provider', async () => {
      const { dispatchDeliveries } = await import('./dispatcher.js');
      const results = await dispatchDeliveries({
        deliveries: [
          {
            recipient,
            channel,
            event: notificationEvent,
            school,
            attemptNumber,
            message: renderedMessage,
          },
        ],
      });
      return results[0]?.result || {
        status: 'FAILED',
        error: { code: 'NO_RESULT', message: 'Dispatcher returned no result', retryable: true },
      };
    });

    // Step 3: Record delivery state
    const recorded = await step.run('record-delivery-state', async () => {
      const { updateNotificationDelivery, createNotificationDeliveryAttempt, createNotificationDelivery, getDeliveryByEventRecipientChannel } = await import('./deliveryRepository.js');

      const maxAttempts = 3;

      // Ensure delivery record exists (may have been created by process-notification-event,
      // or may need to be created for direct invocations). Look up by the unique constraint
      // combination since deliveryId may not match the record's primary key.
      let delivery = await getDeliveryByEventRecipientChannel({
        eventId: notificationEvent.eventId || deliveryId,
        recipientUserId: recipient.userId,
        channel,
      });
      if (!delivery) {
        delivery = await createNotificationDelivery({
          eventId: notificationEvent.eventId || deliveryId,
          eventType: notificationEvent.eventType,
          gate: notificationEvent.gate,
          preferenceCategory: notificationEvent.preferenceCategory,
          recipientUserId: recipient.userId,
          recipientSchoolId: recipient.schoolId,
          channel,
        });
      }

      const dbAttempts = (delivery.attempts || 0) + 1;
      if (deliveryResult.status === 'SENT') {
        await updateNotificationDelivery(delivery.id, {
          status: 'SENT',
          providerMessageId: deliveryResult.providerMessageId,
          providerStatus: deliveryResult.providerStatus || 'accepted',
          sentAt: new Date(),
          attempts: dbAttempts,
        });
      } else if (deliveryResult.status === 'SKIPPED') {
        // Terminal skip (e.g. recipient has no email address) — must not
        // leave the delivery stuck in QUEUED.
        await updateNotificationDelivery(delivery.id, {
          status: 'SKIPPED',
          attempts: dbAttempts,
          lastError: deliveryResult.error?.message || deliveryResult.reason || 'skipped',
        });
      } else if (deliveryResult.status === 'FAILED') {
        if (dbAttempts < maxAttempts && deliveryResult.error?.retryable) {
          await updateNotificationDelivery(delivery.id, {
            status: 'SENDING',
            attempts: dbAttempts,
            lastError: deliveryResult.error?.message,
          });
        } else {
          await updateNotificationDelivery(delivery.id, {
            status: 'FAILED',
            attempts: dbAttempts,
            lastError: deliveryResult.error?.message,
          });
        }
      }

      // Record attempt history
      await createNotificationDeliveryAttempt({
        deliveryId: delivery.id,
        attemptNumber: dbAttempts,
        providerMessageId: deliveryResult.providerMessageId,
        providerStatus: deliveryResult.providerStatus,
        error: deliveryResult.error,
      });

      const shouldRetry =
        deliveryResult.status === 'FAILED' &&
        Boolean(deliveryResult.error?.retryable) &&
        dbAttempts < maxAttempts;
      return { dbAttempts, shouldRetry };
    });

    // Retryable failure with attempts remaining: throw OUTSIDE step.run so
    // Inngest retries this function (returning cleanly would mark it success).
    // Terminal failures (dbAttempts >= maxAttempts, already recorded FAILED)
    // must NOT throw — that would retry an exhausted delivery forever.
    if (recorded?.shouldRetry) {
      throw new Error(
        `Retryable delivery failure (${deliveryResult.error.code || 'FAILED'}): ${deliveryResult.error.message || 'provider error'}`
      );
    }

    return {
      deliveryId,
      channel,
      status: deliveryResult.status,
      providerMessageId: deliveryResult.providerMessageId,
    };
  }
);
