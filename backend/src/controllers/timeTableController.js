import prisma from '../utils/db.js';
import { ForbiddenError } from '../errors/index.js';
import { emitNotificationEvent, generateIdempotencyKey } from '../notifications/outbox/repository.js';

// --- SUBJECTS ---
const getSubjects = async (req, res, next) => {
  try {
    const subjects = await prisma.subject.findMany({
      where: { schoolId: req.user.schoolId, isArchived: false },
      orderBy: { name: 'asc' }
    });
    res.json(subjects);
  } catch (error) {
    next(error);
  }
};

const createSubject = async (req, res, next) => {
  try {
    const { name, code } = req.body;
    const subject = await prisma.subject.create({
      data: { name, code, schoolId: req.user.schoolId }
    });

    // Emit SUBJECT_CREATED into outbox - fire and forget
    const subjectIdempotencyKey = generateIdempotencyKey('SUBJECT_CREATED', 'subject', subject.id, 0);
    emitNotificationEvent({
      eventType: 'SUBJECT_CREATED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'academics',
      schoolId: req.user.schoolId,
      payload: {
        eventId: subjectIdempotencyKey,
        eventType: 'SUBJECT_CREATED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'academics',
        schoolId: req.user.schoolId,
        entity: { type: 'subject', id: subject.id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId: req.user.schoolId },
        metadata: { subjectName: name, subjectCode: code },
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: subjectIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit SUBJECT_CREATED:', err.message));

    res.status(201).json(subject);
  } catch (error) {
    next(error);
  }
};

// Fix 5: Enforce schoolId on deleteSubject
const deleteSubject = async (req, res, next) => {
  try {
    const { id } = req.params;
    const schoolId = req.user.schoolId;

    // Fix 5: Verify subject belongs to user's school
    const subject = await prisma.subject.findFirst({ where: { id, schoolId } });
    if (!subject) {
      throw new ForbiddenError('The specified subject does not belong to your school');
    }

    await prisma.subject.update({
      where: { id },
      data: { isArchived: true }
    });

    // Emit SUBJECT_ARCHIVED into outbox - fire and forget
    const subjectArchiveIdempotencyKey = generateIdempotencyKey('SUBJECT_ARCHIVED', 'subject', id, Date.now());
    emitNotificationEvent({
      eventType: 'SUBJECT_ARCHIVED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'academics',
      schoolId,
      payload: {
        eventId: subjectArchiveIdempotencyKey,
        eventType: 'SUBJECT_ARCHIVED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'academics',
        schoolId,
        entity: { type: 'subject', id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId },
        metadata: {},
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: subjectArchiveIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit SUBJECT_ARCHIVED:', err.message));

    res.json({ message: 'Subject deleted' });
  } catch (error) {
    next(error);
  }
};

// --- PERIODS ---
const getPeriods = async (req, res, next) => {
  try {
    const periods = await prisma.period.findMany({
      where: { schoolId: req.user.schoolId },
      orderBy: { startTime: 'asc' }
    });
    res.json(periods);
  } catch (error) {
    next(error);
  }
};

const createPeriod = async (req, res, next) => {
  try {
    const { name, startTime, endTime } = req.body;
    const period = await prisma.period.create({
      data: { name, startTime, endTime, schoolId: req.user.schoolId }
    });
    res.status(201).json(period);
  } catch (error) {
    next(error);
  }
};

// Fix 5: Enforce schoolId on updatePeriod
const updatePeriod = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, startTime, endTime } = req.body;
    const schoolId = req.user.schoolId;

    // Fix 5: Verify period belongs to user's school
    const existing = await prisma.period.findFirst({ where: { id, schoolId } });
    if (!existing) {
      throw new ForbiddenError('The specified period does not belong to your school');
    }

    const period = await prisma.period.update({
      where: { id },
      data: { name, startTime, endTime }
    });
    res.json(period);
  } catch (error) {
    next(error);
  }
};

// Fix 5: Enforce schoolId on deletePeriod
const deletePeriod = async (req, res, next) => {
  try {
    const { id } = req.params;
    const schoolId = req.user.schoolId;

    // Fix 5: Verify period belongs to user's school
    const existing = await prisma.period.findFirst({ where: { id, schoolId } });
    if (!existing) {
      throw new ForbiddenError('The specified period does not belong to your school');
    }

    await prisma.period.delete({ where: { id } });
    res.json({ message: 'Period deleted' });
  } catch (error) {
    next(error);
  }
};

// --- TIMETABLE ENTRIES ---
const getTimeTable = async (req, res, next) => {
  try {
    const { classId, sectionId, teacherId } = req.query;
    const schoolId = req.user.schoolId;
    const where = {};
    if (classId) where.classId = classId;
    if (sectionId) where.sectionId = sectionId;
    if (teacherId) where.teacherId = teacherId;
    // For students, restrict to their own section
    if (req.user.role === 'STUDENT') {
      const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user.userId } });
      if (!profile || !profile.sectionId) return res.json([]);
      where.sectionId = profile.sectionId;
    }
    // For teachers, always restrict to their own profile regardless of query teacherId
    if (req.user.role === 'TEACHER') {
      const profile = await prisma.teacherProfile.findUnique({ where: { userId: req.user.userId } });
      if (!profile) return res.json([]);
      where.teacherId = profile.id;
    }

    const entries = await prisma.timeTableEntry.findMany({
      where: {
        ...where,
        class: { schoolId } // Fix 5: already had this — good
      },
      include: {
        subject: true,
        period: true,
        teacher: { include: { user: { select: { name: true } } } },
        class: true,
        section: true
      }
    });
    res.json(entries);
  } catch (error) {
    next(error);
  }
};

const verifyTimeTableReferences = async (db, schoolId, { classId, sectionId, subjectId, teacherId, periodId }) => {
  const [section, subject, period, teacher] = await Promise.all([
    db.section.findFirst({ where: { id: sectionId, classId, class: { schoolId } } }),
    db.subject.findFirst({ where: { id: subjectId, schoolId } }),
    db.period.findFirst({ where: { id: periodId, schoolId } }),
    db.teacherProfile.findFirst({ where: { id: teacherId, user: { schoolId } } }),
  ]);

  if (!section) throw new ForbiddenError('The specified class or section does not belong to your school');
  if (!subject) throw new ForbiddenError('The specified subject does not belong to your school');
  if (!period) throw new ForbiddenError('The specified period does not belong to your school');
  if (!teacher) throw new ForbiddenError('The specified teacher does not belong to your school');
};

const createTimeTableEntry = async (req, res, next) => {
  try {
    const { classId, sectionId, subjectId, teacherId, periodId, dayOfWeek } = req.body;
    const schoolId = req.user.schoolId;

    await verifyTimeTableReferences(prisma, schoolId, { classId, sectionId, subjectId, teacherId, periodId });

    const entry = await prisma.timeTableEntry.create({
      data: { classId, sectionId, subjectId, teacherId, periodId, dayOfWeek },
      include: {
        subject: true,
        period: true,
        teacher: { include: { user: { select: { name: true } } } },
        class: true,
        section: true
      }
    });

    // Emit TIMETABLE_ENTRY_CREATED into outbox - fire and forget
    const ttcIdempotencyKey = generateIdempotencyKey('TIMETABLE_ENTRY_CREATED', 'timeTableEntry', entry.id, 0);
    emitNotificationEvent({
      eventType: 'TIMETABLE_ENTRY_CREATED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'academics',
      schoolId,
      payload: {
        eventId: ttcIdempotencyKey,
        eventType: 'TIMETABLE_ENTRY_CREATED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'academics',
        schoolId,
        entity: { type: 'timeTableEntry', id: entry.id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId },
        metadata: { classId, sectionId, dayOfWeek, subjectId },
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: ttcIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit TIMETABLE_ENTRY_CREATED:', err.message));

    res.status(201).json(entry);
  } catch (error) {
    next(error);
  }
};

// Atomic update inside transaction so a 409 Conflict never loses the existing slot
const updateTimeTableEntry = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { classId, sectionId, subjectId, teacherId, periodId, dayOfWeek } = req.body;
    const schoolId = req.user.schoolId;

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.timeTableEntry.findFirst({
        where: { id, class: { schoolId } },
      });
      if (!existing) {
        throw new ForbiddenError('The specified timetable entry does not belong to your school');
      }

      await verifyTimeTableReferences(tx, schoolId, { classId, sectionId, subjectId, teacherId, periodId });

      return tx.timeTableEntry.update({
        where: { id },
        data: { classId, sectionId, subjectId, teacherId, periodId, dayOfWeek },
        include: {
          subject: true,
          period: true,
          teacher: { include: { user: { select: { name: true } } } },
          class: true,
          section: true,
        },
      });
    });

    res.json(updated);

    // Emit TIMETABLE_ENTRY_UPDATED into outbox - fire and forget
    const ttuIdempotencyKey = generateIdempotencyKey('TIMETABLE_ENTRY_UPDATED', 'timeTableEntry', id, Date.now());
    emitNotificationEvent({
      eventType: 'TIMETABLE_ENTRY_UPDATED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'academics',
      schoolId,
      payload: {
        eventId: ttuIdempotencyKey,
        eventType: 'TIMETABLE_ENTRY_UPDATED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'academics',
        schoolId,
        entity: { type: 'timeTableEntry', id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId },
        metadata: { classId, sectionId, dayOfWeek, subjectId },
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: ttuIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit TIMETABLE_ENTRY_UPDATED:', err.message));
  } catch (error) {
    next(error);
  }
};

// Fix 5: Enforce schoolId on deleteTimeTableEntry
const deleteTimeTableEntry = async (req, res, next) => {
  try {
    const { id } = req.params;
    const schoolId = req.user.schoolId;

    // Fix 5: Verify entry belongs to user's school
    const entry = await prisma.timeTableEntry.findFirst({
      where: { id, class: { schoolId } }
    });
    if (!entry) {
      throw new ForbiddenError('The specified timetable entry does not belong to your school');
    }

    await prisma.timeTableEntry.delete({ where: { id } });

    // Emit TIMETABLE_ENTRY_DELETED into outbox - fire and forget
    const ttdIdempotencyKey = generateIdempotencyKey('TIMETABLE_ENTRY_DELETED', 'timeTableEntry', id, Date.now());
    emitNotificationEvent({
      eventType: 'TIMETABLE_ENTRY_DELETED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'academics',
      schoolId,
      payload: {
        eventId: ttdIdempotencyKey,
        eventType: 'TIMETABLE_ENTRY_DELETED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'academics',
        schoolId,
        entity: { type: 'timeTableEntry', id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId },
        metadata: {},
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: ttdIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit TIMETABLE_ENTRY_DELETED:', err.message));

    res.json({ message: 'Entry deleted' });
  } catch (error) {
    next(error);
  }
};

export { getSubjects, createSubject, deleteSubject,
  getPeriods, createPeriod, updatePeriod, deletePeriod,
  getTimeTable, createTimeTableEntry, updateTimeTableEntry, deleteTimeTableEntry
 };
