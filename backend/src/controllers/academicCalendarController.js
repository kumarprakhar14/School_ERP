import academicCalendarService from '../services/academicCalendarService.js';
import { emitNotificationEvent, generateIdempotencyKey } from '../notifications/outbox/repository.js';

class AcademicCalendarController {
  
  async getTodayStatus(req, res, next) {
    try {
      const { schoolId } = req.user; // Assumes authMiddleware sets req.user.schoolId
      // Determine today's date in local time or use UTC based on requirement.
      // Using UTC for consistency:
      const today = new Date().toISOString().split('T')[0];
      
      const status = await academicCalendarService.getEffectiveStatus(schoolId, today);
      res.status(200).json({ success: true, data: status });
    } catch (error) {
      next(error);
    }
  }

  async getStatusForDate(req, res, next) {
    try {
      const { schoolId } = req.user;
      const { date } = req.query; // Expecting YYYY-MM-DD
      
      if (!date) {
        return res.status(400).json({ success: false, message: 'Date query parameter is required.' });
      }

      const status = await academicCalendarService.getEffectiveStatus(schoolId, date);
      res.status(200).json({ success: true, data: status });
    } catch (error) {
      next(error);
    }
  }

  async createOverride(req, res, next) {
    try {
      const { schoolId, userId } = req.user;
      const data = req.body;
      
      const override = await academicCalendarService.createOverride(schoolId, data, userId);

      // Emit ACADEMIC_CALENDAR_OVERRIDE_CREATED into outbox - fire and forget
      const calCreateIdempotencyKey = generateIdempotencyKey('ACADEMIC_CALENDAR_OVERRIDE_CREATED', 'academicCalendarOverride', override.id, 0);
      emitNotificationEvent({
        eventType: 'ACADEMIC_CALENDAR_OVERRIDE_CREATED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'academics',
        schoolId,
        payload: {
          eventId: calCreateIdempotencyKey,
          eventType: 'ACADEMIC_CALENDAR_OVERRIDE_CREATED',
          gate: 'FEATURE_GATE',
          preferenceCategory: 'academics',
          schoolId,
          entity: { type: 'academicCalendarOverride', id: override.id },
          actor: { userId: userId, role: req.user.role, schoolId },
          metadata: { startDate: data.startDate, endDate: data.endDate, status: data.status },
          occurredAt: new Date().toISOString(),
        },
        idempotencyKey: calCreateIdempotencyKey,
      }).catch(err => console.error('[Outbox] Failed to emit ACADEMIC_CALENDAR_OVERRIDE_CREATED:', err.message));

      res.status(201).json({ success: true, data: override });
    } catch (error) {
      if (error.message.includes('overlapping')) {
        return res.status(409).json({ success: false, message: error.message });
      }
      next(error);
    }
  }

  async updateOverride(req, res, next) {
    try {
      const { schoolId, userId } = req.user;
      const { id } = req.params;
      const data = req.body;

      const override = await academicCalendarService.updateOverride(id, schoolId, data, userId);

      // Emit ACADEMIC_CALENDAR_OVERRIDE_UPDATED into outbox - fire and forget
      const calUpdateIdempotencyKey = generateIdempotencyKey('ACADEMIC_CALENDAR_OVERRIDE_UPDATED', 'academicCalendarOverride', id, Date.now());
      emitNotificationEvent({
        eventType: 'ACADEMIC_CALENDAR_OVERRIDE_UPDATED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'academics',
        schoolId,
        payload: {
          eventId: calUpdateIdempotencyKey,
          eventType: 'ACADEMIC_CALENDAR_OVERRIDE_UPDATED',
          gate: 'FEATURE_GATE',
          preferenceCategory: 'academics',
          schoolId,
          entity: { type: 'academicCalendarOverride', id },
          actor: { userId: userId, role: req.user.role, schoolId },
          metadata: { startDate: data.startDate, endDate: data.endDate, status: data.status },
          occurredAt: new Date().toISOString(),
        },
        idempotencyKey: calUpdateIdempotencyKey,
      }).catch(err => console.error('[Outbox] Failed to emit ACADEMIC_CALENDAR_OVERRIDE_UPDATED:', err.message));

      res.status(200).json({ success: true, data: override });
    } catch (error) {
      if (error.message.includes('not found')) {
        return res.status(404).json({ success: false, message: error.message });
      }
      if (error.message.includes('overlapping')) {
        return res.status(409).json({ success: false, message: error.message });
      }
      next(error);
    }
  }

  async deleteOverride(req, res, next) {
    try {
      const { schoolId } = req.user;
      const { id } = req.params;

      await academicCalendarService.deleteOverride(id, schoolId);

      // Emit ACADEMIC_CALENDAR_OVERRIDE_DELETED into outbox - fire and forget
      const calDeleteIdempotencyKey = generateIdempotencyKey('ACADEMIC_CALENDAR_OVERRIDE_DELETED', 'academicCalendarOverride', id, Date.now());
      emitNotificationEvent({
        eventType: 'ACADEMIC_CALENDAR_OVERRIDE_DELETED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'academics',
        schoolId,
        payload: {
          eventId: calDeleteIdempotencyKey,
          eventType: 'ACADEMIC_CALENDAR_OVERRIDE_DELETED',
          gate: 'FEATURE_GATE',
          preferenceCategory: 'academics',
          schoolId,
          entity: { type: 'academicCalendarOverride', id },
          actor: { userId: req.user.userId, role: req.user.role, schoolId },
          metadata: {},
          occurredAt: new Date().toISOString(),
        },
        idempotencyKey: calDeleteIdempotencyKey,
      }).catch(err => console.error('[Outbox] Failed to emit ACADEMIC_CALENDAR_OVERRIDE_DELETED:', err.message));

      res.status(200).json({ success: true, message: 'Override deleted successfully.' });
    } catch (error) {
      if (error.message.includes('not found')) {
        return res.status(404).json({ success: false, message: error.message });
      }
      next(error);
    }
  }

  async listOverrides(req, res, next) {
    try {
      const { schoolId } = req.user;
      const filters = req.query; // Can include startDate, endDate

      const overrides = await academicCalendarService.listOverrides(schoolId, filters);
      res.status(200).json({ success: true, data: overrides });
    } catch (error) {
      next(error);
    }
  }
}

export default new AcademicCalendarController();
