import prisma from '../utils/db.js';
import { AppError, ForbiddenError } from '../errors/index.js';
import { emitNotificationEvent, generateIdempotencyKey } from '../notifications/outbox/repository.js';
import { isSafeHttpUrl } from '../validators/assignmentSchemas.js';

const createAssignment = async (req, res, next) => {
  try {
    const { title, description, dueDate, sectionId } = req.body;
    const fileUrl = req.file ? req.file.path : null;
    const schoolId = req.user.schoolId;

    // Verify sectionId belongs to user's school
    const section = await prisma.section.findFirst({ where: { id: sectionId, class: { schoolId } } });
    if (!section) {
      throw new ForbiddenError('The specified section does not belong to your school');
    }

    const result = await prisma.$transaction(async (tx) => {
      const assignment = await tx.assignment.create({
        data: {
          title,
          description,
          dueDate: new Date(dueDate),
          fileUrl,
          sectionId,
          schoolId,
          createdBy: req.user.userId,
        },
      });

      const idempotencyKey = generateIdempotencyKey('ASSIGNMENT_CREATED', 'assignment', assignment.id, 0);

      // Emit notification event into outbox (same transaction as business mutation)
      await emitNotificationEvent({
        eventType: 'ASSIGNMENT_CREATED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'assignments',
        schoolId,
        payload: {
          eventId: idempotencyKey,
          eventType: 'ASSIGNMENT_CREATED',
          gate: 'FEATURE_GATE',
          preferenceCategory: 'assignments',
          schoolId,
          entity: { type: 'assignment', id: assignment.id },
          actor: { userId: req.user.userId, role: req.user.role, schoolId },
          metadata: { title, sectionId, dueDate },
          occurredAt: new Date().toISOString(),
        },
        idempotencyKey,
        tx,
      });

      return { assignment, idempotencyKey };
    });

    res.status(201).json(result.assignment);
  } catch (error) {
    next(error);
  }
};

const getAssignments = async (req, res, next) => {
  try {
    const query = req.validatedQuery || req.query;
    const { sectionId } = req.query;
    const q = String(query.q ?? query.search ?? '').trim();
    const schoolId = req.user.schoolId;
    
    const whereClause = { schoolId, isArchived: false };
    if (sectionId) whereClause.sectionId = sectionId;
    if (q) whereClause.title = { contains: q, mode: 'insensitive' };

    if (req.user.role === 'STUDENT') {
      const profile = await prisma.studentProfile.findUnique({ where: { userId: req.user.userId } });
      if (profile && profile.sectionId) {
        whereClause.sectionId = profile.sectionId;
      } else {
        // Student without profile or section => no assignments
        if (req.query.page !== undefined || req.query.limit !== undefined || q) {
          return res.json({ data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });
        }
        return res.json([]);
      }
    }

    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined || Boolean(q);
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
    const orderBy = [{ createdAt: 'desc' }, { id: 'asc' }];

    if (hasPagination) {
      const [assignments, total] = await Promise.all([
        prisma.assignment.findMany({
          where: whereClause,
          include: {
            section: { select: { name: true, class: { select: { name: true } } } },
            ...(req.user.role === 'STUDENT'
              ? { submissions: { where: { studentId: req.user.userId } } }
              : { _count: { select: { submissions: true } } })
          },
          orderBy, skip: (page - 1) * limit, take: limit,
        }),
        prisma.assignment.count({ where: whereClause }),
      ]);
      res.setHeader('X-Total-Count', String(total));
      res.setHeader('X-Total-Pages', String(Math.ceil(total / limit)));
      res.setHeader('X-Current-Page', String(page));
      res.setHeader('X-Limit', String(limit));
      return res.json({ data: assignments, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
    }

    const assignments = await prisma.assignment.findMany({
      where: whereClause,
      include: {
        section: { select: { name: true, class: { select: { name: true } } } },
        ...(req.user.role === 'STUDENT'
          ? { submissions: { where: { studentId: req.user.userId } } }
          : { _count: { select: { submissions: true } } })
      },
      orderBy,
    });
    res.json(assignments);
  } catch (error) {
    next(error);
  }
};

// Fix 5: Verify assignment belongs to student's school before submission
const submitAssignment = async (req, res, next) => {
  try {
    const { assignmentId } = req.params;
    const schoolId = req.user.schoolId;
    let fileUrl = typeof req.body?.fileUrl === 'string' ? req.body.fileUrl.trim() : '';

    if (req.file) {
      fileUrl = req.file.path;
    } else if (fileUrl && !isSafeHttpUrl(fileUrl)) {
      throw new AppError('Submission URL must use http:// or https://', 400);
    }

    if (!fileUrl) {
      throw new AppError('A file or URL is required for submission.', 400);
    }

    // Verify assignment belongs to the student's school, is active, and matches student's enrolled section
    const [assignment, profile] = await Promise.all([
      prisma.assignment.findFirst({
        where: { id: assignmentId, schoolId, isArchived: false },
      }),
      prisma.studentProfile.findUnique({
        where: { userId: req.user.userId },
        select: { sectionId: true },
      }),
    ]);

    if (!assignment) {
      throw new ForbiddenError('The specified assignment does not belong to your school');
    }
    if (!profile?.sectionId || profile.sectionId !== assignment.sectionId) {
      throw new ForbiddenError('You are not enrolled in the section for this assignment');
    }

    const submission = await prisma.assignmentSubmission.create({
      data: {
        assignmentId,
        studentId: req.user.userId,
        fileUrl
      }
    });

    const submitIdempotencyKey = generateIdempotencyKey('ASSIGNMENT_SUBMITTED', 'assignmentSubmission', submission.id, 0);
    emitNotificationEvent({
      eventType: 'ASSIGNMENT_SUBMITTED',
      gate: 'FEATURE_GATE',
      preferenceCategory: 'assignments',
      schoolId,
      payload: {
        eventId: submitIdempotencyKey,
        eventType: 'ASSIGNMENT_SUBMITTED',
        gate: 'FEATURE_GATE',
        preferenceCategory: 'assignments',
        schoolId,
        entity: { type: 'assignment', id: assignmentId },
        actor: { userId: req.user.userId, role: req.user.role, schoolId },
        metadata: { assignmentTitle: assignment.title, submissionId: submission.id },
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: submitIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit ASSIGNMENT_SUBMITTED:', err.message));

    res.status(201).json(submission);
  } catch (error) {
    next(error);
  }
};

const getAssignmentSubmissions = async (req, res, next) => {
  try {
    const { assignmentId } = req.params;
    const schoolId = req.user.schoolId;

    // Verify assignment belongs to the user's school
    const assignment = await prisma.assignment.findFirst({
      where: { id: assignmentId, schoolId }
    });
    if (!assignment) {
      throw new ForbiddenError('The specified assignment does not belong to your school');
    }

    // Only non-students can fetch all submissions for an assignment
    if (req.user.role === 'STUDENT') {
      throw new ForbiddenError('Students are not authorized to view all submissions');
    }

    const query = req.validatedQuery || req.query;
    const q = String(query.q ?? query.search ?? '').trim();
    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined || Boolean(q);
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
    const where = { assignmentId, ...(q && { student: { OR: [{ name: { contains: q, mode: 'insensitive' } }, { erpId: { contains: q, mode: 'insensitive' } }] } }) };
    const orderBy = [{ submittedAt: 'desc' }, { id: 'asc' }];

    if (hasPagination) {
      const [submissions, total] = await Promise.all([
        prisma.assignmentSubmission.findMany({ where, include: { student: { select: { name: true, erpId: true } } }, orderBy, skip: (page - 1) * limit, take: limit }),
        prisma.assignmentSubmission.count({ where }),
      ]);
      res.setHeader('X-Total-Count', String(total));
      res.setHeader('X-Total-Pages', String(Math.ceil(total / limit)));
      res.setHeader('X-Current-Page', String(page));
      res.setHeader('X-Limit', String(limit));
      return res.json({ data: submissions, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
    }

    const submissions = await prisma.assignmentSubmission.findMany({
      where: { assignmentId },
      include: {
        student: {
          select: { name: true, erpId: true }
        }
      },
      orderBy: [{ submittedAt: 'desc' }, { id: 'asc' }]
    });

    res.json(submissions);
  } catch (error) {
    next(error);
  }
};

export { createAssignment, 
  getAssignments, 
  submitAssignment,
  getAssignmentSubmissions
 };
