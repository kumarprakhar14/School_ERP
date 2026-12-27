import prisma from '../utils/db.js';
import { emitNotificationEvent, generateIdempotencyKey } from '../notifications/outbox/repository.js';

const submitBug = async (req, res, next) => {
  try {
    const { title, description } = req.body;

    const screenshots = [];
    if (req.files && req.files.length > 0) {
      req.files.forEach(file => {
        screenshots.push(file.path);
      });
    }

    const bug = await prisma.bugReport.create({
      data: {
        title,
        description,
        screenshots,
        reportedById: req.user.userId,
      }
    });

    // Emit BUG_REPORTED into outbox - fire and forget
    const bugIdempotencyKey = generateIdempotencyKey('BUG_REPORTED', 'bug', bug.id, 0);
    emitNotificationEvent({
      eventType: 'BUG_REPORTED',
      gate: 'SERVICE_GATE',
      preferenceCategory: 'system',
      schoolId: null, // Platform event - SUPER_ADMIN audience
      payload: {
        eventId: bugIdempotencyKey,
        eventType: 'BUG_REPORTED',
        gate: 'SERVICE_GATE',
        preferenceCategory: 'system',
        schoolId: null,
        entity: { type: 'bug', id: bug.id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId: req.user.schoolId },
        metadata: { title },
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: bugIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit BUG_REPORTED:', err.message));

    res.status(201).json({ message: 'Bug reported successfully', bug });
  } catch (error) {
    next(error);
  }
};

const getAllBugs = async (req, res, next) => {
  try {
    const query = req.validatedQuery || req.query;
    const q = String(query.q ?? query.search ?? '').trim();
    const status = query.status || null;
    const where = {
      ...(status && { status }),
      ...(q && { OR: [{ title: { contains: q, mode: 'insensitive' } }, { description: { contains: q, mode: 'insensitive' } }] }),
    };
    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined || Boolean(q) || Boolean(status);
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
    const orderBy = [{ createdAt: 'desc' }, { id: 'asc' }];

    if (hasPagination) {
      const [bugs, total] = await Promise.all([
        prisma.bugReport.findMany({ where, orderBy, skip: (page - 1) * limit, take: limit, include: { reportedBy: { select: { id: true, name: true, role: true, school: { select: { name: true } } } } } }),
        prisma.bugReport.count({ where }),
      ]);
      res.setHeader('X-Total-Count', String(total));
      res.setHeader('X-Total-Pages', String(Math.ceil(total / limit)));
      res.setHeader('X-Current-Page', String(page));
      res.setHeader('X-Limit', String(limit));
      // Preserve legacy {bugs} key + add pagination for compat
      return res.status(200).json({ bugs, data: bugs, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
    }

    const bugs = await prisma.bugReport.findMany({ where: Object.keys(where).length ? where : undefined, orderBy, include: { reportedBy: { select: { id: true, name: true, role: true, school: { select: { name: true } } } } } });
    res.status(200).json({ bugs });
  } catch (error) {
    next(error);
  }
};

// Note: Bug status updates are SUPER_ADMIN only — no schoolId scoping needed
const updateBugStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const existingBug = await prisma.bugReport.findUnique({
      where: { id },
      select: { status: true, reportedBy: { select: { schoolId: true } } },
    });

    const bug = await prisma.bugReport.update({
      where: { id },
      data: { status }
    });

    // Recipient is the reporter; event schoolId must be the reporter's
    // school (null only for platform reporters) or tenant policy drops it.
    const reporterSchoolId = existingBug?.reportedBy?.schoolId ?? null;
    const bugStatusIdempotencyKey = generateIdempotencyKey('BUG_STATUS_CHANGED', 'bug', id, Date.now());
    emitNotificationEvent({
      eventType: 'BUG_STATUS_CHANGED',
      gate: 'SERVICE_GATE',
      preferenceCategory: 'system',
      schoolId: reporterSchoolId,
      payload: {
        eventId: bugStatusIdempotencyKey,
        eventType: 'BUG_STATUS_CHANGED',
        gate: 'SERVICE_GATE',
        preferenceCategory: 'system',
        schoolId: reporterSchoolId,
        entity: { type: 'bug', id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId: req.user.schoolId },
        metadata: { previousStatus: existingBug?.status, newStatus: status },
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: bugStatusIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit BUG_STATUS_CHANGED:', err.message));

    res.status(200).json({ message: 'Status updated successfully', bug });
  } catch (error) {
    next(error);
  }
};

export { submitBug,
  getAllBugs,
  updateBugStatus
 };
