import prisma from '../utils/db.js';
import bcrypt from 'bcryptjs';
import { acquireErpLock, generateNextErpId } from '../services/erpService.js';
import { assertUserQuotaInTx } from '../services/userQuotaService.js';
import { profileDataSchema } from '../validators/userSchemas.js';
import { NotFoundError, ForbiddenError, AppError } from '../errors/index.js';
import { emitNotificationEvent, generateIdempotencyKey } from '../notifications/outbox/repository.js';
import { requestEmailUpdateOtp, verifyEmailUpdateOtp } from '../services/emailOtpService.js';
import {
  startEmailChange,
  verifyOldEmailOtp,
  resendEmailChangeOtp,
  verifyNewEmailOtp,
  issueEmailVerificationLink,
} from '../services/emailChangeService.js';
import { requestUserPasswordReset, requestSelfPasswordReset } from '../services/passwordResetService.js';

const validateSectionOwnership = async (db, schoolId, { sectionId, assignedSectionIds } = {}) => {
  if (sectionId) {
    const section = await db.section.findFirst({
      where: { id: sectionId, isArchived: false, class: { schoolId, isArchived: false } },
      select: { id: true },
    });
    if (!section) {
      throw new ForbiddenError('The specified section does not belong to this school');
    }
  }

  if (Array.isArray(assignedSectionIds) && assignedSectionIds.length > 0) {
    const uniqueIds = [...new Set(assignedSectionIds)];
    const validSections = await db.section.findMany({
      where: { id: { in: uniqueIds }, isArchived: false, class: { schoolId, isArchived: false } },
      select: { id: true },
    });
    if (validSections.length !== uniqueIds.length) {
      throw new ForbiddenError('One or more assigned sections do not belong to this school');
    }
  }
};

const assertActorIsPrimary = async (db, userId, message) => {
  const actor = await db.user.findUnique({
    where: { id: userId },
    select: { isPrimary: true },
  });
  if (!actor?.isPrimary) {
    throw new ForbiddenError(message);
  }
};

const assertCanManageTargetUser = async (db, reqUser, targetUser, actionLabel = 'modify') => {
  if (reqUser.role !== 'SUPER_ADMIN' && targetUser.role === 'SUPER_ADMIN') {
    throw new ForbiddenError('Insufficient permissions');
  }
  const isSelf = targetUser.id === reqUser.userId;
  if (!isSelf && targetUser.role === 'ADMIN' && reqUser.role !== 'SUPER_ADMIN') {
    await assertActorIsPrimary(
      db,
      reqUser.userId,
      `Only the primary Admin can ${actionLabel} other Admin accounts`
    );
  }
  if (!isSelf && targetUser.role === 'SUPER_ADMIN' && targetUser.isPrimary) {
    await assertActorIsPrimary(
      db,
      reqUser.userId,
      `Only the primary Super Admin can ${actionLabel} the primary Super Admin account`
    );
  }
};

const createUser = async (req, res, next) => {
  try {
    const { password, role, name, profileData, schoolId: bodySchoolId, email, phoneNo } = req.body;
    let schoolId = req.user.schoolId;

    if (req.user.role === 'SUPER_ADMIN') {
      if (role !== 'SUPER_ADMIN' && !bodySchoolId) {
        throw new AppError('schoolId is required when SUPER_ADMIN creates a non-super-admin user', 400);
      }
      schoolId = role === 'SUPER_ADMIN' ? null : bodySchoolId;
    } else {
      if (role === 'SUPER_ADMIN') {
        throw new ForbiddenError('Only Super Admins can create Super Admin accounts');
      }
      if (bodySchoolId && bodySchoolId !== req.user.schoolId) {
        throw new ForbiddenError('Cannot create users for another school');
      }
      if (role === 'ADMIN') {
        await assertActorIsPrimary(prisma, req.user.userId, 'Only the primary Admin can create Admin accounts');
      }
    }

    if (role !== 'SUPER_ADMIN' && profileData) {
      await validateSectionOwnership(prisma, schoolId, profileData);
    }

    const passwordHash = await bcrypt.hash(password || 'password123', 10);

    let currentYearId = null;
    if (role === 'TEACHER' && profileData?.assignedSectionIds?.length > 0) {
      const year = await prisma.academicYear.findFirst({ where: { schoolId, isCurrent: true } });
      if (year) currentYearId = year.id;
    }

    let schoolCode = null;
    if (role !== 'SUPER_ADMIN') {
      const school = await prisma.school.findUnique({ where: { id: schoolId } });
      if (!school) {
        throw new NotFoundError('School');
      }
      schoolCode = school.code;
    }

    const user = await prisma.$transaction(async (tx) => {
      if (req.user.role !== 'SUPER_ADMIN' && role === 'ADMIN') {
        await assertActorIsPrimary(tx, req.user.userId, 'Only the primary Admin can create Admin accounts');
      }
      if (role !== 'SUPER_ADMIN' && (role === 'STUDENT' || role === 'TEACHER')) {
        await assertUserQuotaInTx(tx, schoolId, role, 1);
      }
      if (role !== 'SUPER_ADMIN' && profileData) {
        await validateSectionOwnership(tx, schoolId, profileData);
      }

      const erpId = role === 'SUPER_ADMIN'
        ? await generateNextErpId(tx, null, null)
        : await generateNextErpId(tx, schoolId, schoolCode);

      const normalizedEmail = email?.trim() ? String(email).trim().toLowerCase() : null;
      const userData = {
        erpId,
        passwordHash,
        role,
        name,
        ...(normalizedEmail ? { email: normalizedEmail, emailVerifiedAt: null } : {}),
        ...(phoneNo?.trim() ? { phoneNo: String(phoneNo).trim() } : {}),
        schoolId: role === 'SUPER_ADMIN' ? null : schoolId
      };

      return tx.user.create({
        data: {
          ...userData,
          ...(role === 'STUDENT' && profileData && {
            studentProfile: {
              create: {
                sectionId: profileData.sectionId,
                admissionDate: profileData.admissionDate ? new Date(profileData.admissionDate) : new Date()
              }
            }
          }),
          ...(role === 'TEACHER' && {
            teacherProfile: {
              create: {
                designation: profileData?.designation || 'Teacher',
                ...(currentYearId && profileData.assignedSectionIds ? {
                  teacherAssignments: {
                    create: [...new Set(profileData.assignedSectionIds)].map(id => ({
                      sectionId: id,
                      academicYearId: currentYearId
                    }))
                  }
                } : {})
              }
            }
          })
        },
        select: { id: true, erpId: true, name: true, role: true }
      });
    });

    // Emit USER_CREATED into outbox (same transaction context already committed)
    const createIdempotencyKey = generateIdempotencyKey('USER_CREATED', 'user', user.id, 0);
    emitNotificationEvent({
      eventType: 'USER_CREATED',
      gate: 'SERVICE_GATE',
      preferenceCategory: 'account',
      schoolId,
      payload: {
        eventId: createIdempotencyKey,
        eventType: 'USER_CREATED',
        gate: 'SERVICE_GATE',
        preferenceCategory: 'account',
        schoolId,
        entity: { type: 'user', id: user.id },
        actor: { userId: req.user.userId, role: req.user.role, schoolId: req.user.schoolId },
        metadata: { role, erpId: user.erpId },
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: createIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit USER_CREATED:', err.message));

    const createdEmail = email?.trim() ? String(email).trim().toLowerCase() : null;
    if (createdEmail) {
      issueEmailVerificationLink({
        userId: user.id,
        email: createdEmail,
        updatedByAdmin: true,
        enforceCooldown: false,
      }).catch((err) => console.error('[EmailVerify] Failed to send initial verification link:', err.message));
    }

    res.status(201).json({ message: 'User created successfully', user });
  } catch (error) {
    next(error);
  }
};

const getUsers = async (req, res, next) => {
  try {
    const query = req.validatedQuery || req.query;
    const { role, schoolId: querySchoolId } = req.query;
    const q = String(query.q ?? query.search ?? '').trim();
    let schoolId = req.user.schoolId;
    
    if (req.user.role === 'SUPER_ADMIN' && querySchoolId) {
      schoolId = querySchoolId;
    }

    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined || Boolean(q);
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
    const includeArchived = req.query.includeArchived === 'true';

    const whereClause = {
      ...(schoolId !== undefined && { schoolId }),
      ...(role && { role }),
      ...(!includeArchived && { isArchived: false }),
      ...(q && { OR: [{ name: { contains: q, mode: 'insensitive' } }, { erpId: { contains: q, mode: 'insensitive' } }] })
    };

    const orderBy = [{ createdAt: 'desc' }, { id: 'asc' }];

    if (hasPagination) {
      const [users, total] = await Promise.all([
        prisma.user.findMany({
          where: whereClause,
          select: {
            id: true,
            erpId: true,
            name: true,
            role: true,
            isActive: true,
            isArchived: true,
            isPrimary: true,
            profilePicUrl: true,
            email: true, emailVerifiedAt: true, phoneNo: true,
            studentProfile: { include: { section: { include: { class: true } } } },
            teacherProfile: { include: { teacherAssignments: { include: { section: { include: { class: true } } } } } }
          },
          orderBy,
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.user.count({ where: whereClause }),
      ]);
      res.setHeader('X-Total-Count', String(total));
      res.setHeader('X-Total-Pages', String(Math.ceil(total / limit)));
      res.setHeader('X-Current-Page', String(page));
      res.setHeader('X-Limit', String(limit));
      return res.json({ data: users, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
    }

    const users = await prisma.user.findMany({
      where: whereClause,
      select: {
        id: true,
        erpId: true,
        name: true,
        role: true,
        isActive: true,
        isArchived: true,
        isPrimary: true,
        profilePicUrl: true,
        email: true, emailVerifiedAt: true, phoneNo: true,
        studentProfile: { include: { section: { include: { class: true } } } },
        teacherProfile: { include: { teacherAssignments: { include: { section: { include: { class: true } } } } } }
      },
      orderBy,
    });
    res.json(users);
  } catch (error) {
    next(error);
  }
};

const evaluateUpdatePermissions = async (db, reqUser, userId, targetUser, { role, isPrimary, profileData }) => {
  await assertCanManageTargetUser(db, reqUser, targetUser, 'modify');

  const roleChanged = role !== undefined && role !== targetUser.role;
  if (roleChanged) {
    if (userId === reqUser.userId) {
      throw new ForbiddenError('You cannot change your own role');
    }
    if (targetUser.isPrimary) {
      throw new ForbiddenError('Transfer primary status before changing the primary account role');
    }
    if (reqUser.role !== 'SUPER_ADMIN') {
      if (role === 'SUPER_ADMIN') {
        throw new ForbiddenError('Only Super Admins can assign the Super Admin role');
      }
      if (role === 'ADMIN' || targetUser.role === 'ADMIN') {
        await assertActorIsPrimary(db, reqUser.userId, 'Only the primary Admin can promote or demote Admin accounts');
      }
    } else if (role === 'SUPER_ADMIN' || targetUser.role === 'SUPER_ADMIN') {
      throw new ForbiddenError('Cannot change between Super Admin and school-scoped roles');
    }
  }

  const effectiveRole = role ?? targetUser.role;
  const targetSchoolId = targetUser.schoolId;

  if (targetSchoolId && profileData) {
    await validateSectionOwnership(db, targetSchoolId, profileData);
  }

  const transferPrimary = isPrimary === true && userId !== reqUser.userId;
  if (transferPrimary) {
    if (reqUser.role === 'SUPER_ADMIN') {
      await assertActorIsPrimary(db, reqUser.userId, 'Only the current primary Super Admin can transfer primary status');
      if (effectiveRole !== 'SUPER_ADMIN' || targetSchoolId !== null) {
        throw new ForbiddenError('Primary Super Admin status can only be transferred to another Super Admin');
      }
    } else if (reqUser.role === 'ADMIN') {
      await assertActorIsPrimary(db, reqUser.userId, 'Only the current primary Admin can transfer primary status');
      if (effectiveRole !== 'ADMIN' || targetSchoolId !== reqUser.schoolId) {
        throw new ForbiddenError('Primary Admin status can only be transferred to an Admin in the same school');
      }
    } else {
      throw new ForbiddenError('Insufficient permissions to transfer primary status');
    }
    if (!targetUser.isActive || targetUser.isArchived) {
      throw new AppError('Primary status can only be transferred to an active, non-archived account', 400);
    }
  }

  return { roleChanged, effectiveRole, targetSchoolId, transferPrimary };
};

const updateUser = async (req, res, next) => {
  try {
    const { userId } = req.params;
    let { name, erpId, password, role, profileData, email, phoneNo, isPrimary } = req.body;

    if (typeof profileData === 'string') {
      let parsedProfile;
      try {
        parsedProfile = JSON.parse(profileData);
      } catch {
        throw new AppError('Invalid profileData JSON payload', 400);
      }
      const validation = profileDataSchema.safeParse(parsedProfile);
      if (!validation.success) {
        const msg = validation.error.issues?.[0]?.message || 'Invalid profileData payload';
        throw new AppError(msg, 400);
      }
      profileData = validation.data;
    }

    const userScopeWhere = {
      id: userId,
      ...(req.user.role !== 'SUPER_ADMIN' && { schoolId: req.user.schoolId }),
    };

    const preTargetUser = await prisma.user.findFirst({
      where: userScopeWhere,
      include: { teacherProfile: true, studentProfile: true },
    });
    if (!preTargetUser) {
      throw new NotFoundError('User');
    }

    await evaluateUpdatePermissions(prisma, req.user, userId, preTargetUser, { role, isPrimary, profileData });

    const profilePicUrl = req.file ? req.file.path : undefined;
    const trimmedErpId = erpId !== undefined ? String(erpId).trim() : undefined;
    if (trimmedErpId !== undefined && !trimmedErpId) {
      throw new AppError('ERP ID cannot be empty', 400);
    }

    let parsedAdmissionDate = null;
    if (profileData?.admissionDate) {
      parsedAdmissionDate = new Date(profileData.admissionDate);
      if (isNaN(parsedAdmissionDate.getTime())) {
        throw new AppError('Invalid admissionDate', 400);
      }
    }

    const passwordHash = password ? await bcrypt.hash(password, 10) : undefined;

    const user = await prisma.$transaction(async (tx) => {
      const targetUser = await tx.user.findFirst({
        where: userScopeWhere,
        include: { teacherProfile: true, studentProfile: true },
      });
      if (!targetUser) {
        throw new NotFoundError('User');
      }

      const { roleChanged, effectiveRole, targetSchoolId, transferPrimary } =
        await evaluateUpdatePermissions(tx, req.user, userId, targetUser, { role, isPrimary, profileData });

      if (roleChanged && (effectiveRole === 'STUDENT' || effectiveRole === 'TEACHER')) {
        await assertUserQuotaInTx(tx, targetSchoolId, effectiveRole, 1);
      }

      if (trimmedErpId !== undefined && targetSchoolId === null && trimmedErpId !== targetUser.erpId) {
        await acquireErpLock(tx, null);
        const dup = await tx.user.findFirst({
          where: { schoolId: null, erpId: trimmedErpId, id: { not: userId } },
          select: { id: true },
        });
        if (dup) {
          throw new AppError('A Super Admin with this ERP ID already exists', 409);
        }
      }

      const data = {};
      if (name !== undefined) data.name = name;
      if (trimmedErpId !== undefined) data.erpId = trimmedErpId;
      if (role !== undefined) data.role = role;
      let emailChanged = false;
      let nextNormalizedEmail = null;
      if (email !== undefined) {
        nextNormalizedEmail = email?.trim() ? String(email).trim().toLowerCase() : null;
        const prevNormalizedEmail = targetUser.email ? String(targetUser.email).trim().toLowerCase() : null;
        data.email = nextNormalizedEmail;
        if (nextNormalizedEmail !== prevNormalizedEmail) {
          emailChanged = true;
          // Any email set/updated by an admin stays unverified until the user confirms it
          data.emailVerifiedAt = null;
        }
      }
      if (phoneNo !== undefined) data.phoneNo = phoneNo?.trim() ? String(phoneNo).trim() : null;
      if (profilePicUrl !== undefined) data.profilePicUrl = profilePicUrl;
      if (passwordHash) data.passwordHash = passwordHash;
      if (transferPrimary) data.isPrimary = true;

      if (transferPrimary) {
        if (req.user.role === 'SUPER_ADMIN') {
          await tx.user.updateMany({
            where: { role: 'SUPER_ADMIN', schoolId: null },
            data: { isPrimary: false },
          });
        } else {
          await tx.user.updateMany({
            where: { role: 'ADMIN', schoolId: targetSchoolId },
            data: { isPrimary: false },
          });
        }
      }

      const updatedUser = await tx.user.update({
        where: { id: userId },
        data,
        select: { id: true, erpId: true, name: true, role: true, isPrimary: true },
      });

      if (effectiveRole === 'TEACHER' && (profileData || (roleChanged && !targetUser.teacherProfile))) {
        const tp = await tx.teacherProfile.upsert({
          where: { userId },
          update: {
            designation: profileData?.designation || undefined,
          },
          create: {
            userId,
            designation: profileData?.designation || 'Teacher',
          },
        });

        if (profileData?.assignedSectionIds !== undefined) {
          const uniqueAssigned = [...new Set(profileData.assignedSectionIds)];
          const year = await tx.academicYear.findFirst({ where: { schoolId: targetSchoolId, isCurrent: true } });
          if (!year) {
            if (uniqueAssigned.length > 0) {
              throw new AppError('No active academic year found for assigning sections', 400);
            }
          } else {
            await tx.teacherAssignment.deleteMany({
              where: { teacherId: tp.id, academicYearId: year.id },
            });
            if (uniqueAssigned.length > 0) {
              await tx.teacherAssignment.createMany({
                data: uniqueAssigned.map((secId) => ({
                  teacherId: tp.id,
                  sectionId: secId,
                  academicYearId: year.id,
                })),
              });
            }
          }
        }
      } else if (effectiveRole === 'STUDENT' && (profileData || (roleChanged && !targetUser.studentProfile))) {
        if (targetUser.studentProfile) {
          const studentUpdate = {};
          if (profileData?.sectionId) studentUpdate.sectionId = profileData.sectionId;
          if (parsedAdmissionDate) studentUpdate.admissionDate = parsedAdmissionDate;
          if (Object.keys(studentUpdate).length > 0) {
            await tx.studentProfile.update({
              where: { userId },
              data: studentUpdate,
            });
          }
        } else {
          if (!profileData?.sectionId) {
            throw new AppError('Section ID is required when assigning the Student role', 400);
          }
          await tx.studentProfile.create({
            data: {
              userId,
              sectionId: profileData.sectionId,
              ...(parsedAdmissionDate ? { admissionDate: parsedAdmissionDate } : {}),
            },
          });
        }
      }

      return { user: updatedUser, roleChanged, effectiveRole, targetSchoolId, transferPrimary, emailChanged, nextNormalizedEmail };
    });

    // Emit user lifecycle events into outbox (after transaction commits) - fire and forget
    const { user: updatedUserResult, roleChanged, effectiveRole, targetSchoolId, transferPrimary, emailChanged, nextNormalizedEmail } = user;
    const actor = { userId: req.user.userId, role: req.user.role, schoolId: req.user.schoolId };

    if (emailChanged && nextNormalizedEmail) {
      issueEmailVerificationLink({
        userId,
        email: nextNormalizedEmail,
        updatedByAdmin: true,
        enforceCooldown: false,
      }).catch((err) => console.error('[EmailVerify] Failed to send verification link after admin update:', err.message));
    }

    if (roleChanged) {
      const roleChangeIdempotencyKey = generateIdempotencyKey('ROLE_CHANGED', 'user', userId, Date.now());
      emitNotificationEvent({
        eventType: 'ROLE_CHANGED',
        gate: 'SERVICE_GATE',
        preferenceCategory: 'account',
        schoolId: preTargetUser.schoolId,
        payload: {
          eventId: roleChangeIdempotencyKey,
          eventType: 'ROLE_CHANGED',
          gate: 'SERVICE_GATE',
          preferenceCategory: 'account',
          schoolId: preTargetUser.schoolId,
          entity: { type: 'user', id: userId },
          actor,
          metadata: { previousRole: preTargetUser.role, newRole: effectiveRole },
          occurredAt: new Date().toISOString(),
        },
        idempotencyKey: roleChangeIdempotencyKey,
      }).catch(err => console.error('[Outbox] Failed to emit ROLE_CHANGED:', err.message));
    }

    if (passwordHash) {
      const passwordChangeIdempotencyKey = generateIdempotencyKey('PASSWORD_CHANGED', 'user', userId, Date.now());
      emitNotificationEvent({
        eventType: 'PASSWORD_CHANGED',
        gate: 'SERVICE_GATE',
        preferenceCategory: 'security',
        schoolId: preTargetUser.schoolId,
        payload: {
          eventId: passwordChangeIdempotencyKey,
          eventType: 'PASSWORD_CHANGED',
          gate: 'SERVICE_GATE',
          preferenceCategory: 'security',
          schoolId: preTargetUser.schoolId,
          entity: { type: 'user', id: userId },
          actor,
          metadata: {},
          occurredAt: new Date().toISOString(),
        },
        idempotencyKey: passwordChangeIdempotencyKey,
      }).catch(err => console.error('[Outbox] Failed to emit PASSWORD_CHANGED:', err.message));
    }

    if (transferPrimary) {
      const primaryTransferIdempotencyKey = generateIdempotencyKey('PRIMARY_TRANSFERRED', 'user', userId, Date.now());
      emitNotificationEvent({
        eventType: 'PRIMARY_TRANSFERRED',
        gate: 'SERVICE_GATE',
        preferenceCategory: 'account',
        schoolId: preTargetUser.schoolId,
        payload: {
          eventId: primaryTransferIdempotencyKey,
          eventType: 'PRIMARY_TRANSFERRED',
          gate: 'SERVICE_GATE',
          preferenceCategory: 'account',
          schoolId: preTargetUser.schoolId,
          entity: { type: 'user', id: userId },
          actor,
          metadata: { previousPrimary: false, newPrimary: true },
          occurredAt: new Date().toISOString(),
        },
        idempotencyKey: primaryTransferIdempotencyKey,
      }).catch(err => console.error('[Outbox] Failed to emit PRIMARY_TRANSFERRED:', err.message));
    }

    res.json(updatedUserResult);
  } catch (error) {
    next(error);
  }
};

const disableUser = async (req, res, next) => {
  try {
    const { userId } = req.params;
    let targetSchoolId = req.user.schoolId;
    await prisma.$transaction(async (tx) => {
      const targetUser = await tx.user.findFirst({
        where: { id: userId, ...(req.user.role !== 'SUPER_ADMIN' && { schoolId: req.user.schoolId }) }
      });
      if (!targetUser) throw new NotFoundError('User');
      targetSchoolId = targetUser.schoolId;
      if (targetUser.isPrimary) throw new ForbiddenError('Cannot disable primary account');
      await assertCanManageTargetUser(tx, req.user, targetUser, 'disable');

      await tx.user.update({
        where: { id: userId },
        data: { isActive: false }
      });
    });

    // Emit USER_DISABLED into outbox - fire and forget
    const disableIdempotencyKey = generateIdempotencyKey('USER_DISABLED', 'user', userId, Date.now());
    emitNotificationEvent({
      eventType: 'USER_DISABLED',
      gate: 'SERVICE_GATE',
      preferenceCategory: 'account',
      schoolId: targetSchoolId,
      payload: {
        eventId: disableIdempotencyKey,
        eventType: 'USER_DISABLED',
        gate: 'SERVICE_GATE',
        preferenceCategory: 'account',
        schoolId: targetSchoolId,
        entity: { type: 'user', id: userId },
        actor: { userId: req.user.userId, role: req.user.role, schoolId: req.user.schoolId },
        metadata: {},
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: disableIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit USER_DISABLED:', err.message));

    res.json({ message: 'User disabled successfully' });
  } catch (error) {
    next(error);
  }
};

const enableUser = async (req, res, next) => {
  try {
    const { userId } = req.params;
    let targetSchoolId = req.user.schoolId;
    await prisma.$transaction(async (tx) => {
      const targetUser = await tx.user.findFirst({
        where: { id: userId, ...(req.user.role !== 'SUPER_ADMIN' && { schoolId: req.user.schoolId }) }
      });
      if (!targetUser) throw new NotFoundError('User');
      targetSchoolId = targetUser.schoolId;
      await assertCanManageTargetUser(tx, req.user, targetUser, 'enable');

      await tx.user.update({
        where: { id: userId },
        data: { isActive: true }
      });
    });

    // Emit USER_ENABLED into outbox - fire and forget
    const enableIdempotencyKey = generateIdempotencyKey('USER_ENABLED', 'user', userId, Date.now());
    emitNotificationEvent({
      eventType: 'USER_ENABLED',
      gate: 'SERVICE_GATE',
      preferenceCategory: 'account',
      schoolId: targetSchoolId,
      payload: {
        eventId: enableIdempotencyKey,
        eventType: 'USER_ENABLED',
        gate: 'SERVICE_GATE',
        preferenceCategory: 'account',
        schoolId: targetSchoolId,
        entity: { type: 'user', id: userId },
        actor: { userId: req.user.userId, role: req.user.role, schoolId: req.user.schoolId },
        metadata: {},
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: enableIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit USER_ENABLED:', err.message));

    res.json({ message: 'User enabled successfully' });
  } catch (error) {
    next(error);
  }
};

const archiveUser = async (req, res, next) => {
  try {
    const { userId } = req.params;
    let targetSchoolId = req.user.schoolId;
    await prisma.$transaction(async (tx) => {
      const targetUser = await tx.user.findFirst({
        where: { id: userId, ...(req.user.role !== 'SUPER_ADMIN' && { schoolId: req.user.schoolId }) }
      });
      if (!targetUser) throw new NotFoundError('User');
      targetSchoolId = targetUser.schoolId;
      if (targetUser.isPrimary) throw new ForbiddenError('Cannot archive primary account');
      await assertCanManageTargetUser(tx, req.user, targetUser, 'archive');

      await tx.user.update({
        where: { id: userId },
        data: { isArchived: true, isActive: false }
      });
    });

    // Emit USER_ARCHIVED into outbox - fire and forget
    const archiveIdempotencyKey = generateIdempotencyKey('USER_ARCHIVED', 'user', userId, Date.now());
    emitNotificationEvent({
      eventType: 'USER_ARCHIVED',
      gate: 'SERVICE_GATE',
      preferenceCategory: 'account',
      schoolId: targetSchoolId,
      payload: {
        eventId: archiveIdempotencyKey,
        eventType: 'USER_ARCHIVED',
        gate: 'SERVICE_GATE',
        preferenceCategory: 'account',
        schoolId: targetSchoolId,
        entity: { type: 'user', id: userId },
        actor: { userId: req.user.userId, role: req.user.role, schoolId: req.user.schoolId },
        metadata: {},
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: archiveIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit USER_ARCHIVED:', err.message));

    res.json({ message: 'User archived successfully' });
  } catch (error) {
    next(error);
  }
};

const restoreUser = async (req, res, next) => {
  try {
    const { userId } = req.params;
    let targetSchoolId = req.user.schoolId;
    await prisma.$transaction(async (tx) => {
      const targetUser = await tx.user.findFirst({
        where: { id: userId, ...(req.user.role !== 'SUPER_ADMIN' && { schoolId: req.user.schoolId }) }
      });
      if (!targetUser) throw new NotFoundError('User');
      targetSchoolId = targetUser.schoolId;
      await assertCanManageTargetUser(tx, req.user, targetUser, 'restore');

      if (targetUser.isArchived && (targetUser.role === 'STUDENT' || targetUser.role === 'TEACHER')) {
        await assertUserQuotaInTx(tx, targetUser.schoolId, targetUser.role, 1);
      }

      await tx.user.update({
        where: { id: userId },
        data: { isArchived: false, isActive: true }
      });
    });

    // Emit USER_RESTORED into outbox - fire and forget
    const restoreIdempotencyKey = generateIdempotencyKey('USER_RESTORED', 'user', userId, Date.now());
    emitNotificationEvent({
      eventType: 'USER_RESTORED',
      gate: 'SERVICE_GATE',
      preferenceCategory: 'account',
      schoolId: targetSchoolId,
      payload: {
        eventId: restoreIdempotencyKey,
        eventType: 'USER_RESTORED',
        gate: 'SERVICE_GATE',
        preferenceCategory: 'account',
        schoolId: targetSchoolId,
        entity: { type: 'user', id: userId },
        actor: { userId: req.user.userId, role: req.user.role, schoolId: req.user.schoolId },
        metadata: {},
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: restoreIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit USER_RESTORED:', err.message));

    res.json({ message: 'User restored successfully' });
  } catch (error) {
    next(error);
  }
};

const deleteUser = async (req, res, next) => {
  try {
    const { userId } = req.params;
    let targetSchoolId = req.user.schoolId;
    let targetMeta = {};

    await prisma.$transaction(async (tx) => {
      const targetUser = await tx.user.findFirst({
        where: {
          id: userId,
          ...(req.user.role !== 'SUPER_ADMIN' && { schoolId: req.user.schoolId }),
        },
        include: { teacherProfile: true }
      });
      if (!targetUser) throw new NotFoundError('User');
      targetSchoolId = targetUser.schoolId;
      targetMeta = { targetRole: targetUser.role, targetName: targetUser.name };
      if (targetUser.isPrimary) throw new ForbiddenError('Cannot delete primary account');
      await assertCanManageTargetUser(tx, req.user, targetUser, 'delete');

      await tx.assignmentSubmission.deleteMany({ where: { studentId: userId } });
      await tx.attendance.deleteMany({ where: { studentId: userId } });
      await tx.payment.deleteMany({ where: { invoice: { studentId: userId } } });
      await tx.feeInvoice.deleteMany({ where: { studentId: userId } });
      await tx.bugReport.deleteMany({ where: { reportedById: userId } });
      await tx.emailVerificationOtp.deleteMany({ where: { userId } });
      await tx.emailChangeRequest.deleteMany({ where: { userId } });
      await tx.emailChangeRevokeToken.deleteMany({ where: { userId } });
      await tx.emailVerificationToken.deleteMany({ where: { userId } });
      await tx.passwordResetToken.deleteMany({ where: { userId } });
      await tx.studentProfile.deleteMany({ where: { userId } });

      if (targetUser.teacherProfile) {
        await tx.timeTableEntry.deleteMany({ where: { teacherId: targetUser.teacherProfile.id } });
        await tx.teacherAssignment.deleteMany({ where: { teacherId: targetUser.teacherProfile.id } });
        await tx.teacherProfile.deleteMany({ where: { userId } });
      }

      await tx.notice.updateMany({ where: { createdBy: userId }, data: { createdBy: null } });
      await tx.feeInvoice.updateMany({ where: { createdBy: userId }, data: { createdBy: null } });
      await tx.payment.updateMany({ where: { receivedBy: userId }, data: { receivedBy: null } });
      await tx.schoolSubscription.updateMany({ where: { activatedById: userId }, data: { activatedById: null } });
      await tx.schoolFeatureOverride.updateMany({ where: { updatedById: userId }, data: { updatedById: null } });
      await tx.globalFeatureFlag.updateMany({ where: { updatedById: userId }, data: { updatedById: null } });
      await tx.academicCalendarOverride.updateMany({ where: { createdBy: userId }, data: { createdBy: null } });

      await tx.user.delete({ where: { id: userId } });
    });

    // Emit USER_DELETED into outbox - fire and forget (SUPER_ADMIN only)
    // Audience is the target school's admins (target user no longer exists).
    const deleteIdempotencyKey = generateIdempotencyKey('USER_DELETED', 'user', userId, Date.now());
    emitNotificationEvent({
      eventType: 'USER_DELETED',
      gate: 'SERVICE_GATE',
      preferenceCategory: 'account',
      schoolId: targetSchoolId,
      payload: {
        eventId: deleteIdempotencyKey,
        eventType: 'USER_DELETED',
        gate: 'SERVICE_GATE',
        preferenceCategory: 'account',
        schoolId: targetSchoolId,
        entity: { type: 'user', id: userId },
        actor: { userId: req.user.userId, role: req.user.role, schoolId: req.user.schoolId },
        metadata: { ...targetMeta },
        occurredAt: new Date().toISOString(),
      },
      idempotencyKey: deleteIdempotencyKey,
    }).catch(err => console.error('[Outbox] Failed to emit USER_DELETED:', err.message));

    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    next(error);
  }
};

const getUser = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const user = await prisma.user.findUnique({
      where: { 
        id: userId,
        ...(req.user.role !== 'SUPER_ADMIN' && { schoolId: req.user.schoolId })
      },
      select: {
        id: true, erpId: true, name: true, role: true, profilePicUrl: true, email: true, emailVerifiedAt: true, phoneNo: true,
        isActive: true, isArchived: true, isPrimary: true, createdAt: true, updatedAt: true,
        school: { select: { name: true, code: true } },
        studentProfile: { include: { section: { include: { class: true } } } },
        teacherProfile: { include: { teacherAssignments: { include: { section: { include: { class: true } } } } } }
      }
    });

    if (!user) {
      throw new NotFoundError('User');
    }

    res.json(user);
  } catch (error) {
    next(error);
  }
};

const requestSelfEmailOtp = async (req, res, next) => {
  try {
    const result = await requestEmailUpdateOtp({
      userId: req.user.userId,
      newEmail: req.body.email,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const verifySelfEmailOtp = async (req, res, next) => {
  try {
    const result = await verifyEmailUpdateOtp({
      userId: req.user.userId,
      otp: req.body.otp,
      email: req.body.email,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const triggerPasswordReset = async (req, res, next) => {
  try {
    const result = await requestUserPasswordReset({
      actorUser: req.user,
      targetUserId: req.params.userId,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const triggerSelfPasswordReset = async (req, res, next) => {
  try {
    const result = await requestSelfPasswordReset({
      actorUser: req.user,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const startSelfEmailChange = async (req, res, next) => {
  try {
    const result = await startEmailChange({
      userId: req.user.userId,
      currentPassword: req.body.currentPassword,
      newEmail: req.body.newEmail,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const verifySelfOldEmailOtp = async (req, res, next) => {
  try {
    const result = await verifyOldEmailOtp({
      userId: req.user.userId,
      requestId: req.body.requestId,
      otp: req.body.otp,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const resendSelfEmailChangeOtp = async (req, res, next) => {
  try {
    const result = await resendEmailChangeOtp({
      userId: req.user.userId,
      requestId: req.body.requestId,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const verifySelfNewEmailOtp = async (req, res, next) => {
  try {
    const result = await verifyNewEmailOtp({
      userId: req.user.userId,
      requestId: req.body.requestId,
      otp: req.body.otp,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const sendSelfEmailVerification = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { email: true },
    });
    const result = await issueEmailVerificationLink({
      userId: req.user.userId,
      email: user?.email,
      updatedByAdmin: false,
      enforceCooldown: true,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export {
  createUser,
  getUsers,
  getUser,
  updateUser,
  disableUser,
  enableUser,
  archiveUser,
  restoreUser,
  deleteUser,
  requestSelfEmailOtp,
  verifySelfEmailOtp,
  startSelfEmailChange,
  verifySelfOldEmailOtp,
  resendSelfEmailChangeOtp,
  verifySelfNewEmailOtp,
  sendSelfEmailVerification,
  triggerPasswordReset,
  triggerSelfPasswordReset,
};
