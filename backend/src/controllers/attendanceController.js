import prisma from '../utils/db.js';
import { AppError, BadRequestError, ForbiddenError } from '../errors/index.js';
import academicCalendarService from '../services/academicCalendarService.js';
import { emitNotificationEvent, generateIdempotencyKey } from '../notifications/outbox/repository.js';

const parseUtcDayRange = (dateInput) => {
  let start;
  if (typeof dateInput === 'string') {
    const trimmed = dateInput.trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (match) {
      const y = Number(match[1]);
      const m = Number(match[2]);
      const d = Number(match[3]);
      start = new Date(Date.UTC(y, m - 1, d));
      if (start.getUTCFullYear() !== y || start.getUTCMonth() !== m - 1 || start.getUTCDate() !== d) {
        throw new BadRequestError('Invalid date format');
      }
      return { start, next: new Date(Date.UTC(y, m - 1, d + 1)) };
    }
  }
  const parsed = new Date(dateInput);
  if (isNaN(parsed.getTime())) {
    throw new BadRequestError('Invalid date format');
  }
  start = new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
  const next = new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate() + 1));
  return { start, next };
};

// Helper to verify a sectionId belongs to the user's school (and teacher is assigned to it if role === 'TEACHER')
const verifySectionBelongsToSchool = async (sectionId, schoolId) => {
  const section = await prisma.section.findFirst({
    where: { id: sectionId, isArchived: false, class: { schoolId, isArchived: false } }
  });
  if (!section) {
    throw new ForbiddenError('The specified section does not belong to your school');
  }
  return section;
};

const verifyTeacherSectionAccess = async (req, sectionId) => {
  if (req.user.role !== 'TEACHER') return;
  const teacherProfile = await prisma.teacherProfile.findUnique({
    where: { userId: req.user.userId },
    select: { id: true },
  });
  if (!teacherProfile) {
    throw new ForbiddenError('You are not assigned to this section');
  }
  const [assignment, timetableSlot] = await Promise.all([
    prisma.teacherAssignment.findFirst({
      where: { teacherId: teacherProfile.id, sectionId },
      select: { id: true },
    }),
    prisma.timeTableEntry.findFirst({
      where: { teacherId: teacherProfile.id, sectionId },
      select: { id: true },
    }),
  ]);
  if (!assignment && !timetableSlot) {
    throw new ForbiddenError('You are not assigned to mark or modify attendance for this section');
  }
};

const ensureWorkingDay = async (schoolId, targetDate, action = 'mark') => {
  const calendarStatus = await academicCalendarService.getEffectiveStatus(schoolId, targetDate);
  if (calendarStatus.status !== 'WORKING') {
    const label = calendarStatus.status === 'VACATION' ? 'during vacation' : 'on a holiday';
    const reasonSuffix = calendarStatus.reason ? ` (${calendarStatus.reason})` : '';
    throw new BadRequestError(`Cannot ${action} attendance ${label}${reasonSuffix}.`);
  }
};

// TEACHER/ADMIN: Mark attendance
const markAttendance = async (req, res, next) => {
  try {
    const { sectionId, date, records } = req.body; 
    const schoolId = req.user.schoolId;

    await verifySectionBelongsToSchool(sectionId, schoolId);
    await verifyTeacherSectionAccess(req, sectionId);

    const uniqueStudentIds = [...new Set(records.map((r) => r.studentId))];
    const validStudents = await prisma.user.findMany({
      where: {
        id: { in: uniqueStudentIds },
        schoolId,
        role: 'STUDENT',
        isActive: true,
        isArchived: false,
        studentProfile: { sectionId },
      },
      select: { id: true },
    });
    if (validStudents.length !== uniqueStudentIds.length) {
      throw new ForbiddenError('One or more students do not belong to the specified section or school');
    }

    const { start: existingDate, next: nextDate } = parseUtcDayRange(date);

    await ensureWorkingDay(schoolId, existingDate, 'mark');

    const whereClause = {
      sectionId,
      date: { gte: existingDate, lt: nextDate }
    };

    // Fix 4: Wrap check-delete-create in a transaction to prevent race conditions
    await prisma.$transaction(async (tx) => {
      const existingRecords = await tx.attendance.findMany({
        where: whereClause
      });

      const isLockedOrSaved = existingRecords.some(r => r.isLocked || r.isSaved);
      if (isLockedOrSaved) {
        throw new AppError('Cannot modify attendance as it is locked or saved.', 400);
      }

      await tx.attendance.deleteMany({
        where: whereClause
      });

      const newRecords = records.map(r => ({
        studentId: r.studentId,
        sectionId,
        date: existingDate,
        status: r.status,
        createdBy: req.user.userId
      }));

      await tx.attendance.createMany({
        data: newRecords
      });
    });

    res.status(201).json({ message: 'Attendance marked successfully' });

    // Emit ATTENDANCE_MARKED into outbox - fire and forget
    const markIdempotencyKey = generateIdempotencyKey('ATTENDANCE_MARKED', 'section', sectionId, String(date));
    emitNotificationEvent({
      eventType: 'ATTENDANCE_MARKED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'attendance',
      schoolId,
      payload: {
        eventId: markIdempotencyKey,
        eventType: 'ATTENDANCE_MARKED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'attendance',
        schoolId,
        entity: { type: 'section', id: sectionId },
        actor: { userId: req.user.userId, role: req.user.role, schoolId },
        metadata: { date, sectionId },
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: markIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit ATTENDANCE_MARKED:', err.message));
  } catch (error) {
    next(error);
  }
};

// ANY ROLE: Get attendance
const getAttendance = async (req, res, next) => {
  try {
    const query = req.validatedQuery || req.query;
    const { sectionId, date, studentId } = req.query;
    const schoolId = req.user.schoolId;

    const whereClause = {
      section: { class: { schoolId } } // Enforce school boundary via class relation
    };

    if (sectionId) whereClause.sectionId = sectionId;

    if (date) {
      const { start: targetDate, next: nextDate } = parseUtcDayRange(date);
      whereClause.date = { gte: targetDate, lt: nextDate };
    }

    if (req.user.role === 'STUDENT') {
      whereClause.studentId = req.user.userId;
    } else if (studentId) {
      whereClause.studentId = studentId;
    }

    const q = String(query.q ?? query.search ?? '').trim();
    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined || Boolean(q);
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
    const orderBy = [{ date: 'desc' }, { id: 'asc' }];
    let where = whereClause;
    if (q) {
      where = { ...whereClause, student: { OR: [{ name: { contains: q, mode: 'insensitive' } }, { erpId: { contains: q, mode: 'insensitive' } }] } };
    }

    if (hasPagination) {
      const [records, total] = await Promise.all([
        prisma.attendance.findMany({ where, include: { student: { select: { name: true, erpId: true } } }, orderBy, skip: (page - 1) * limit, take: limit }),
        prisma.attendance.count({ where }),
      ]);
      res.setHeader('X-Total-Count', String(total));
      res.setHeader('X-Total-Pages', String(Math.ceil(total / limit)));
      res.setHeader('X-Current-Page', String(page));
      res.setHeader('X-Limit', String(limit));
      return res.json({ data: records, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
    }

    const records = await prisma.attendance.findMany({ where: whereClause, include: { student: { select: { name: true, erpId: true } } }, orderBy });
    res.json(records);
  } catch (error) {
    next(error);
  }
};

const updateAttendanceState = async (req, res, next, stateUpdate, { workingDayAction = null } = {}) => {
  try {
    const { sectionId, date } = req.body;
    const schoolId = req.user.schoolId;

    await verifySectionBelongsToSchool(sectionId, schoolId);
    await verifyTeacherSectionAccess(req, sectionId);

    const { start: targetDate, next: nextDate } = parseUtcDayRange(date);

    if (workingDayAction) {
      await ensureWorkingDay(schoolId, targetDate, workingDayAction);
    }

    const whereClause = {
      sectionId,
      date: { gte: targetDate, lt: nextDate }
    };

    const result = await prisma.attendance.updateMany({
      where: whereClause,
      data: stateUpdate
    });

    if (result.count === 0) {
      throw new AppError('No attendance records found to update. Please save attendance first.', 400);
    }

    // Emit attendance state change into outbox - fire and forget
    const eventTypeMap = {
      'isLocked': 'ATTENDANCE_LOCKED',
      'isUnlocked': 'ATTENDANCE_UNLOCKED',
      'isSaved': 'ATTENDANCE_SAVED',
    };
    const stateKey = Object.keys(stateUpdate).find(k => eventTypeMap[k]);
    const eventType = stateKey ? eventTypeMap[stateKey] : null;

    if (eventType) {
      const preferenceCategoryMap = {
        'ATTENDANCE_LOCKED': 'attendance',
        'ATTENDANCE_UNLOCKED': 'attendance',
        'ATTENDANCE_SAVED': 'attendance',
      };
      const stateIdempotencyKey = generateIdempotencyKey(eventType, 'section', sectionId, String(date));
      emitNotificationEvent({
        eventType,
        gate: 'FEATURE_GATE',
        preferenceCategory: preferenceCategoryMap[eventType],
        schoolId,
        payload: {
          eventId: stateIdempotencyKey,
          eventType,
          gate: 'FEATURE_GATE',
          preferenceCategory: preferenceCategoryMap[eventType],
          schoolId,
          entity: { type: 'section', id: sectionId },
          actor: { userId: req.user.userId, role: req.user.role, schoolId },
          metadata: { date, sectionId },
          occurredAt: new Date().toISOString(),
        },
        idempotencyKey: stateIdempotencyKey,
      }).catch(err => console.error(`[Outbox] Failed to emit ${eventType}:`, err.message));
    }

    res.json({ message: 'Attendance state updated successfully' });
  } catch (error) {
    next(error);
  }
};

const lockAttendance = (req, res, next) => updateAttendanceState(req, res, next, { isLocked: true, lockedAt: new Date() }, { workingDayAction: 'lock' });
const unlockAttendance = (req, res, next) => updateAttendanceState(req, res, next, { isLocked: false, lockedAt: null });
const saveAttendance = (req, res, next) => updateAttendanceState(req, res, next, { isSaved: true }, { workingDayAction: 'finalize' });

export { markAttendance, getAttendance, lockAttendance, unlockAttendance, saveAttendance  };
