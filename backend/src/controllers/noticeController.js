import prisma from '../utils/db.js';
import { emitNotificationEvent, generateIdempotencyKey } from '../notifications/outbox/repository.js';

const createNotice = async (req, res, next) => {
  try {
    const { title, content, targetRoles } = req.body;
    const schoolId = req.user.schoolId;

    const roles = targetRoles.length > 0 ? targetRoles : ['STUDENT', 'TEACHER', 'ADMIN', 'ACCOUNTS'];

    const result = await prisma.$transaction(async (tx) => {
      const notice = await tx.notice.create({
        data: {
          title,
          content,
          targetRoles,
          schoolId,
          createdBy: req.user.userId,
        },
      });

      // Key uses the real notice id (computed pre-insert with 'pending' every
      // notice collided on the same idempotencyKey and was dropped as DUPLICATE)
      const idempotencyKey = generateIdempotencyKey('NOTICE_CREATED', 'notice', notice.id, 0);

      // Emit notification event into outbox (same transaction as business mutation)
      await emitNotificationEvent({
        eventType: 'NOTICE_CREATED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'notices',
        schoolId,
        payload: {
          eventId: idempotencyKey,
          eventType: 'NOTICE_CREATED',
          gate: 'FEATURE_GATE',
          preferenceCategory: 'notices',
          schoolId,
          entity: { type: 'notice', id: notice.id },
          actor: { userId: req.user.userId, role: req.user.role, schoolId },
          metadata: { title, targetRoles: roles },
          occurredAt: new Date().toISOString(),
        },
        idempotencyKey,
        tx,
      });

      return { notice, idempotencyKey };
    });

    res.status(201).json(result.notice);
  } catch (error) {
    next(error);
  }
};

const getNotices = async (req, res, next) => {
  try {
    const query = req.validatedQuery || req.query;
    const schoolId = req.user.schoolId;
    const role = req.user.role;
    const q = String(query.q ?? query.search ?? '').trim();

    const whereClause = {
      schoolId,
      isArchived: false,
      ...(q && { title: { contains: q, mode: 'insensitive' } })
    };

    if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') {
      whereClause.OR = [
        { targetRoles: { has: role } },
        { targetRoles: { isEmpty: true } }
      ];
      // Preserve search when OR added: move title filter into AND
      if (q) {
        const titleFilter = { title: { contains: q, mode: 'insensitive' } };
        // whereClause currently has title and OR — combine correctly: AND of title + (role OR empty)
        // Rebuild: { schoolId, isArchived, title, OR: [...] } is effectively AND, Prisma handles
      }
    }

    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined || Boolean(q);
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
    const orderBy = [{ createdAt: 'desc' }, { id: 'asc' }];

    if (hasPagination) {
      const [notices, total] = await Promise.all([
        prisma.notice.findMany({ where: whereClause, orderBy, skip: (page - 1) * limit, take: limit, include: { author: { select: { name: true, role: true } } } }),
        prisma.notice.count({ where: whereClause }),
      ]);
      res.setHeader('X-Total-Count', String(total));
      res.setHeader('X-Total-Pages', String(Math.ceil(total / limit)));
      res.setHeader('X-Current-Page', String(page));
      res.setHeader('X-Limit', String(limit));
      return res.json({ data: notices, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
    }

    const notices = await prisma.notice.findMany({ where: whereClause, orderBy, include: { author: { select: { name: true, role: true } } } });
    res.json(notices);
  } catch (error) {
    next(error);
  }
};

const updateNotice = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { title, content, targetRoles } = req.body;
    const schoolId = req.user.schoolId;
    const role = req.user.role;
    const userId = req.user.userId;

    const notice = await prisma.notice.findUnique({ where: { id } });

    if (!notice) {
      return res.status(404).json({ error: 'Notice not found' });
    }

    if (notice.schoolId !== schoolId) {
      return res.status(403).json({ error: 'Forbidden: Notice belongs to another school' });
    }

    if (role !== 'ADMIN' && notice.createdBy !== userId) {
      return res.status(403).json({ error: 'Forbidden: You can only edit your own notices' });
    }

    const updatedNotice = await prisma.notice.update({
      where: { id },
      data: {
        ...(title && { title }),
        ...(content && { content }),
        ...(targetRoles && { targetRoles })
      }
    });

    const updateIdempotencyKey = generateIdempotencyKey('NOTICE_UPDATED', 'notice', id, Date.now());
    emitNotificationEvent({
      eventType: 'NOTICE_UPDATED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'notices',
      schoolId,
      payload: {
        eventId: updateIdempotencyKey,
        eventType: 'NOTICE_UPDATED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'notices',
        schoolId,
        entity: { type: 'notice', id },
        actor: { userId, role, schoolId },
        metadata: { title: updatedNotice.title, targetRoles: updatedNotice.targetRoles },
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: updateIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit NOTICE_UPDATED:', err.message));

    res.json(updatedNotice);
  } catch (error) {
    next(error);
  }
};

const deleteNotice = async (req, res, next) => {
  try {
    const { id } = req.params;
    const schoolId = req.user.schoolId;
    const role = req.user.role;
    const userId = req.user.userId;

    const notice = await prisma.notice.findUnique({ where: { id } });

    if (!notice) {
      return res.status(404).json({ error: 'Notice not found' });
    }

    if (notice.schoolId !== schoolId) {
      return res.status(403).json({ error: 'Forbidden: Notice belongs to another school' });
    }

    if (role !== 'ADMIN' && notice.createdBy !== userId) {
      return res.status(403).json({ error: 'Forbidden: You can only delete your own notices' });
    }

    await prisma.notice.delete({ where: { id } });

    const deleteIdempotencyKey = generateIdempotencyKey('NOTICE_DELETED', 'notice', id, Date.now());
    emitNotificationEvent({
      eventType: 'NOTICE_DELETED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'notices',
      schoolId,
      payload: {
        eventId: deleteIdempotencyKey,
        eventType: 'NOTICE_DELETED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'notices',
        schoolId,
        entity: { type: 'notice', id },
        actor: { userId, role, schoolId },
        metadata: { title: notice.title },
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: deleteIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit NOTICE_DELETED:', err.message));

    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export { createNotice, getNotices, updateNotice, deleteNotice };
