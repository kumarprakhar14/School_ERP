import prisma from '../utils/db.js';
import bcrypt from 'bcryptjs';
import { NotFoundError } from '../errors/index.js';
import { emitNotificationEvent, generateIdempotencyKey } from '../notifications/outbox/repository.js';

// SUPER ADMIN: Get all schools
const getSchools = async (req, res, next) => {
  try {
    const query = req.validatedQuery || req.query;
    const includeArchived = req.query.includeArchived === 'true';
    const q = String(query.q ?? query.search ?? '').trim();
    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined || Boolean(q);
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
    const where = {
      ...(!includeArchived && { isArchived: false }),
      ...(q && { OR: [{ name: { contains: q, mode: 'insensitive' } }, { code: { contains: q, mode: 'insensitive' } }] })
    };
    const orderBy = [{ createdAt: 'desc' }, { id: 'asc' }];

    if (hasPagination) {
      const [schools, total] = await Promise.all([
        prisma.school.findMany({ where, include: { settings: true, _count: { select: { users: true, classes: true } } }, orderBy, skip: (page - 1) * limit, take: limit }),
        prisma.school.count({ where }),
      ]);
      res.setHeader('X-Total-Count', String(total));
      res.setHeader('X-Total-Pages', String(Math.ceil(total / limit)));
      res.setHeader('X-Current-Page', String(page));
      res.setHeader('X-Limit', String(limit));
      return res.json({ data: schools, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
    }

    const schools = await prisma.school.findMany({
      where: {
        ...(!includeArchived && { isArchived: false })
      },
      include: {
        settings: true,
        _count: {
          select: { users: true, classes: true }
        }
      },
      orderBy,
    });
    res.json(schools);
  } catch (error) {
    next(error);
  }
};

// SUPER ADMIN: Get school by ID
const getSchoolById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const school = await prisma.school.findUnique({
      where: { id },
      include: {
        settings: true,
        _count: {
          select: { users: true, classes: true }
        }
      }
    });

    if (!school) {
      throw new NotFoundError('School');
    }

    res.json(school);
  } catch (error) {
    next(error);
  }
};

// SUPER ADMIN: Create school
const createSchool = async (req, res, next) => {
  try {
    const { name, code, validUntil, themeColor, description, adminName, adminEmail, adminPassword } = req.body;
    const parsedValidUntil = new Date(validUntil);

    const school = await prisma.$transaction(async (tx) => {
      const createdSchool = await tx.school.create({
        data: {
          name,
          code,
          validUntil: parsedValidUntil,
          settings: {
            create: {
              themeColor: themeColor || '#3b82f6',
              description: description || ''
            }
          }
        },
        include: {
          settings: true
        }
      });

      // Create admin user if details provided
      if (adminName && adminPassword) {
        const passwordHash = await bcrypt.hash(adminPassword, 10);
        const erpId = `${code}001`; // First admin gets {code}001

        await tx.user.create({
          data: {
            name: adminName,
            erpId,
            passwordHash,
            role: 'ADMIN',
            schoolId: createdSchool.id,
            isPrimary: true
          }
        });
      }

      // Assign default active subscription plan (e.g., Free) if configured
      const defaultPlan = await tx.subscriptionPlan.findFirst({
        where: { isDefault: true, isActive: true },
        orderBy: { displayOrder: 'asc' }
      });

      if (defaultPlan) {
        await tx.schoolSubscription.create({
          data: {
            schoolId: createdSchool.id,
            planId: defaultPlan.id,
            status: 'ACTIVE',
            startsAt: new Date(),
            expiresAt: parsedValidUntil,
            notes: 'Default plan assigned on school creation'
          }
        });
      }

      return createdSchool;
    });

    // Emit SCHOOL_CREATED into outbox - fire and forget
    const createSchoolIdempotencyKey = generateIdempotencyKey('SCHOOL_CREATED', 'school', school.id, 0);
    emitNotificationEvent({
      eventType: 'SCHOOL_CREATED',
      gate: 'SERVICE_GATE',
      preferenceCategory: 'system',
      schoolId: null, // Platform event
      payload: {
        eventId: createSchoolIdempotencyKey,
        eventType: 'SCHOOL_CREATED',
        gate: 'SERVICE_GATE',
        preferenceCategory: 'system',
        schoolId: null,
        entity: { type: 'school', id: school.id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId: null },
        metadata: { schoolName: school.name, schoolCode: school.code },
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: createSchoolIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit SCHOOL_CREATED:', err.message));

    res.status(201).json(school);
  } catch (error) {
    next(error);
  }
};

// SUPER ADMIN: Update school
const updateSchool = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, validUntil, themeColor, description } = req.body;
    
    const school = await prisma.school.update({
      where: { id },
      data: {
        name,
        validUntil: validUntil ? new Date(validUntil) : undefined,
        settings: {
          upsert: {
            create: { themeColor: themeColor || '#3b82f6', description: description || '' },
            update: { themeColor, description }
          }
        }
      },
      include: {
        settings: true
      }
    });
    res.json(school);
  } catch (error) {
    next(error);
  }
};

// ADMIN: Get current school settings
const getSchoolSettings = async (req, res, next) => {
  try {
    const school = await prisma.school.findUnique({
      where: { id: req.user.schoolId },
      include: { settings: true }
    });
    res.json(school);
  } catch (error) {
    next(error);
  }
};

// ADMIN: Update current school settings
const updateSchoolSettings = async (req, res, next) => {
  try {
    const { themeColor, description, merchantName, upiId } = req.body;
    let logoUrl = req.body.logoUrl;
    if (req.file) {
      logoUrl = req.file.path;
    }
    
    const updateData = { themeColor, description, merchantName, upiId };
    if (logoUrl !== undefined) {
      updateData.logoUrl = logoUrl;
    }

    const settings = await prisma.schoolSettings.upsert({
      where: { schoolId: req.user.schoolId },
      update: updateData,
      create: { schoolId: req.user.schoolId, ...updateData, logoUrl: updateData.logoUrl || '' }
    });
    res.json(settings);
  } catch (error) {
    next(error);
  }
};

// SUPER ADMIN: Delete a school
const deleteSchool = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    await prisma.$transaction([
      prisma.assignmentSubmission.deleteMany({ where: { assignment: { schoolId: id } } }),
      prisma.attendance.deleteMany({ where: { section: { class: { schoolId: id } } } }),
      prisma.payment.deleteMany({ where: { schoolId: id } }),
      prisma.feeInvoice.deleteMany({ where: { schoolId: id } }),
      prisma.feeStructureItems.deleteMany({ where: { feeStructure: { schoolId: id } } }),
      prisma.feeStructure.deleteMany({ where: { schoolId: id } }),
      prisma.bugReport.deleteMany({ where: { reportedBy: { schoolId: id } } }),
      prisma.timeTableEntry.deleteMany({ where: { class: { schoolId: id } } }),
      prisma.teacherAssignment.deleteMany({ where: { academicYear: { schoolId: id } } }),
      prisma.academicYear.deleteMany({ where: { schoolId: id } }),
      prisma.assignment.deleteMany({ where: { schoolId: id } }),
      prisma.notice.deleteMany({ where: { schoolId: id } }),
      prisma.studentProfile.deleteMany({ where: { user: { schoolId: id } } }),
      prisma.teacherProfile.deleteMany({ where: { user: { schoolId: id } } }),
      prisma.period.deleteMany({ where: { schoolId: id } }),
      prisma.subject.deleteMany({ where: { schoolId: id } }),
      prisma.section.deleteMany({ where: { class: { schoolId: id } } }),
      prisma.class.deleteMany({ where: { schoolId: id } }),
      prisma.userNotification.deleteMany({ where: { OR: [{ user: { schoolId: id } }, { notificationLog: { schoolId: id } }] } }),
      prisma.notificationLog.deleteMany({ where: { schoolId: id } }),
      prisma.pushSubscription.deleteMany({ where: { OR: [{ schoolId: id }, { user: { schoolId: id } }] } }),
      prisma.importJob.deleteMany({ where: { schoolId: id } }),
      prisma.searchLog.deleteMany({ where: { schoolId: id } }),
      prisma.paymentTransaction.deleteMany({ where: { paymentOrder: { schoolId: id } } }),
      prisma.paymentOrder.deleteMany({ where: { schoolId: id } }),
      prisma.schoolFeatureOverride.deleteMany({ where: { schoolId: id } }),
      prisma.schoolSubscription.deleteMany({ where: { schoolId: id } }),
      prisma.academicCalendarOverride.deleteMany({ where: { schoolId: id } }),
      prisma.emailVerificationOtp.deleteMany({ where: { user: { schoolId: id } } }),
      prisma.emailChangeRequest.deleteMany({ where: { user: { schoolId: id } } }),
      prisma.emailChangeRevokeToken.deleteMany({ where: { user: { schoolId: id } } }),
      prisma.emailVerificationToken.deleteMany({ where: { user: { schoolId: id } } }),
      prisma.passwordResetToken.deleteMany({ where: { user: { schoolId: id } } }),
      prisma.user.deleteMany({ where: { schoolId: id } }),
      prisma.schoolSettings.deleteMany({ where: { schoolId: id } }),
      prisma.school.delete({ where: { id } })
    ]);

    res.json({ message: 'School deleted successfully' });
  } catch (error) {
    next(error);
  }
};

const disableSchool = async (req, res, next) => {
  try {
    const { id } = req.params;
    await prisma.school.update({ where: { id }, data: { status: 'INACTIVE' } });

    // Emit SCHOOL_DISABLED into outbox - fire and forget
    const disableIdempotencyKey = generateIdempotencyKey('SCHOOL_DISABLED', 'school', id, Date.now());
    emitNotificationEvent({
      eventType: 'SCHOOL_DISABLED',
      gate: 'SERVICE_GATE',
      preferenceCategory: 'system',
      schoolId: id, // Affected school — notifies its ADMINs
      payload: {
        eventId: disableIdempotencyKey,
        eventType: 'SCHOOL_DISABLED',
        gate: 'SERVICE_GATE',
        preferenceCategory: 'system',
        schoolId: id,
        entity: { type: 'school', id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId: null },
        metadata: {},
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: disableIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit SCHOOL_DISABLED:', err.message));

    res.json({ message: 'School disabled successfully' });
  } catch (error) {
    next(error);
  }
};

const enableSchool = async (req, res, next) => {
  try {
    const { id } = req.params;
    await prisma.school.update({ where: { id }, data: { status: 'ACTIVE' } });

    // Emit SCHOOL_ENABLED into outbox - fire and forget
    const enableIdempotencyKey = generateIdempotencyKey('SCHOOL_ENABLED', 'school', id, Date.now());
    emitNotificationEvent({
      eventType: 'SCHOOL_ENABLED',
      gate: 'SERVICE_GATE',
      preferenceCategory: 'system',
      schoolId: id, // Affected school — notifies its ADMINs
      payload: {
        eventId: enableIdempotencyKey,
        eventType: 'SCHOOL_ENABLED',
        gate: 'SERVICE_GATE',
        preferenceCategory: 'system',
        schoolId: id,
        entity: { type: 'school', id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId: null },
        metadata: {},
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: enableIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit SCHOOL_ENABLED:', err.message));

    res.json({ message: 'School enabled successfully' });
  } catch (error) {
    next(error);
  }
};

const archiveSchool = async (req, res, next) => {
  try {
    const { id } = req.params;
    await prisma.school.update({ where: { id }, data: { isArchived: true } });

    // Emit SCHOOL_ARCHIVED into outbox - fire and forget
    const archiveIdempotencyKey = generateIdempotencyKey('SCHOOL_ARCHIVED', 'school', id, Date.now());
    emitNotificationEvent({
      eventType: 'SCHOOL_ARCHIVED',
      gate: 'SERVICE_GATE',
      preferenceCategory: 'system',
      schoolId: id, // Affected school — notifies its ADMINs
      payload: {
        eventId: archiveIdempotencyKey,
        eventType: 'SCHOOL_ARCHIVED',
        gate: 'SERVICE_GATE',
        preferenceCategory: 'system',
        schoolId: id,
        entity: { type: 'school', id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId: null },
        metadata: {},
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: archiveIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit SCHOOL_ARCHIVED:', err.message));

    res.json({ message: 'School archived successfully' });
  } catch (error) {
    next(error);
  }
};

const restoreSchool = async (req, res, next) => {
  try {
    const { id } = req.params;
    await prisma.school.update({ where: { id }, data: { isArchived: false } });

    // Emit SCHOOL_RESTORED into outbox - fire and forget
    const restoreIdempotencyKey = generateIdempotencyKey('SCHOOL_RESTORED', 'school', id, Date.now());
    emitNotificationEvent({
      eventType: 'SCHOOL_RESTORED',
      gate: 'SERVICE_GATE',
      preferenceCategory: 'system',
      schoolId: id, // Affected school — notifies its ADMINs
      payload: {
        eventId: restoreIdempotencyKey,
        eventType: 'SCHOOL_RESTORED',
        gate: 'SERVICE_GATE',
        preferenceCategory: 'system',
        schoolId: id,
        entity: { type: 'school', id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId: null },
        metadata: {},
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: restoreIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit SCHOOL_RESTORED:', err.message));

    res.json({ message: 'School restored successfully' });
  } catch (error) {
    next(error);
  }
};

export { getSchools,
  getSchoolById,
  createSchool,
  updateSchool,
  deleteSchool,
  disableSchool,
  enableSchool,
  archiveSchool,
  restoreSchool,
  getSchoolSettings,
  updateSchoolSettings
 };
