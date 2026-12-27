// Notification consumer - central orchestration component
// Validates events → resolves registry → resolves audience → evaluates policy
// → generates delivery instructions → dispatches channel workflows → records state

import { inngest } from './inngest.js';
import { getEventDefinition } from './eventRegistry.js';
import { resolveAudience } from './audienceResolver.js';
import { evaluatePolicyBatch } from './policyEvaluator.js';
import { createNotificationDelivery, getSchoolConfig, getUserPreferences } from './deliveryRepository.js';

// Inngest event function: processes incoming notification events
export const processNotificationEvent = inngest.createFunction(
  { id: 'process-notification-event', name: 'Process Notification Event', triggers: { event: 'app/notification.event.?**' } },
  async ({ event, step }) => {
    // Step 1: Validate incoming event
    const { eventType, gate, preferenceCategory, schoolId, payload, actor, metadata, occurredAt } = event.data || event;

    const eventDef = await step.run('resolve-event-definition', async () => {
      const definition = getEventDefinition(eventType);
      if (!definition) {
        throw new Error(`Unregistered event type: ${eventType}`);
      }
      return definition;
    });

    // Validate payload against schema
    const validation = eventDef.validate(payload);
    if (!validation.success) {
      throw new Error(`Payload validation failed for ${eventType}: ${validation.error}`);
    }

    // Step 2: Resolve audience
    const recipients = await step.run('resolve-audience', async () => {
      return resolveAudience({
        strategy: eventDef.audienceResolver.strategy,
        params: eventDef.audienceResolver.params,
        schoolId,
      });
    });

    if (recipients.length === 0) {
      return { status: 'no_recipients', eventType, recipientCount: 0 };
    }

    // Step 3: Load school config + user preferences (for policy)
    const schoolConfigs = await step.run('load-school-config', async () => {
      const configs = {};
      if (schoolId) {
        const config = await getSchoolConfig(schoolId);
        configs[schoolId] = config;
      }
      return configs;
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
          eventId: event.data?.outboxId || event.id,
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
            eventId: event.data?.outboxId || event.id,
            eventType,
            gate,
            preferenceCategory,
            schoolId,
            actor,
            metadata,
            occurredAt,
          },
          school: schoolId ? { id: schoolId } : null,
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
  async ({ event, step }) => {
    const rawData = event.data || {};
    const deliveryId = rawData.deliveryId || rawData.id || `unknown_${Date.now()}`;
    const recipient = rawData.recipient || { userId: 'unknown', schoolId: null, role: 'UNKNOWN' };
    const channel = rawData.channel || 'in_app';
    const notificationEvent = rawData.event || { eventType: 'UNKNOWN', gate: 'FEATURE_GATE', preferenceCategory: 'general', schoolId: null, actor: {}, metadata: {}, occurredAt: new Date().toISOString() };
    const school = rawData.school || { id: recipient.schoolId || null, name: 'Unknown School' };
    const attemptNumber = typeof rawData.attemptNumber === 'number' ? rawData.attemptNumber : 0;

    console.log(`[Deliver] Processing deliveryId=${deliveryId} channel=${channel} attempt=${attemptNumber}`);

    // Step 1: Render message (template + variables)
    const { renderEmailMessage } = await step.run('render-message', async () => {
      // Lazy import to avoid circular deps
      const { renderEmailMessage } = await import('./channels/emailAdapter.js');
      return { renderEmailMessage };
    });

    // For email channel, render the message
    let renderedMessage = null;
    if (channel === 'email') {
      renderedMessage = await step.run('render-email', async () => {
        return renderEmailMessage(notificationEvent.eventType, {
          recipientName: recipient.name || 'User',
          recipientRole: recipient.role || '',
          actorName: notificationEvent.actor?.name || '',
          actorRole: notificationEvent.actor?.role || '',
          schoolName: school?.name || 'SchoolChakra',
          brandColor: school?.themeColor || '#3b82f6',
          appName: 'SchoolChakra',
          occurredAt: notificationEvent.occurredAt || new Date().toISOString(),
          actionUrl: `/notifications`,
          ...(notificationEvent.metadata || {}),
        });
      });
    }

    // Step 2: Call provider (channel adapter)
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
          },
        ],
      });
      return results[0]?.result;
    });

    // Step 3: Record delivery state
    await step.run('record-delivery-state', async () => {
      const { updateNotificationDelivery, createNotificationDeliveryAttempt, createNotificationDelivery, getDeliveryByEventRecipientChannel } = await import('./deliveryRepository.js');

      const attempts = attemptNumber + 1;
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

      if (deliveryResult.status === 'SENT') {
        await updateNotificationDelivery(delivery.id, {
          status: 'SENT',
          providerMessageId: deliveryResult.providerMessageId,
          providerStatus: deliveryResult.providerStatus || 'accepted',
          sentAt: new Date(),
          attempts,
        });
      } else if (deliveryResult.status === 'FAILED') {
        if (attempts < maxAttempts && deliveryResult.error?.retryable) {
          // Schedule retry via Inngest step.sleep + re-send
          await updateNotificationDelivery(delivery.id, {
            status: 'SENDING',
            attempts,
            lastError: deliveryResult.error?.message,
          });
          // Inngest will retry the function automatically based on retry config
        } else {
          await updateNotificationDelivery(delivery.id, {
            status: 'FAILED',
            attempts,
            lastError: deliveryResult.error?.message,
          });
        }
      }

      // Record attempt history
      await createNotificationDeliveryAttempt({
        deliveryId: delivery.id,
        attemptNumber: attempts,
        providerMessageId: deliveryResult.providerMessageId,
        providerStatus: deliveryResult.providerStatus,
        error: deliveryResult.error,
      });
    });

    return {
      deliveryId,
      channel,
      status: deliveryResult.status,
      providerMessageId: deliveryResult.providerMessageId,
    };
  }
);
