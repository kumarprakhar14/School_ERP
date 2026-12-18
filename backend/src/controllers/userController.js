import prisma from '../utils/db.js';
import bcrypt from 'bcryptjs';
import { generateNextErpId } from '../services/erpService.js';
import { NotFoundError, ForbiddenError, AppError } from '../errors/index.js';

const validateSectionOwnership = async (db, schoolId, { sectionId, assignedSectionIds } = {}) => {
  if (sectionId) {
    const section = await db.section.findFirst({
      where: { id: sectionId, class: { schoolId } },
      select: { id: true },
    });
    if (!section) {
      throw new ForbiddenError('The specified section does not belong to this school');
    }
  }

  if (Array.isArray(assignedSectionIds) && assignedSectionIds.length > 0) {
    const uniqueIds = [...new Set(assignedSectionIds)];
    const validSections = await db.section.findMany({
      where: { id: { in: uniqueIds }, class: { schoolId } },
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

const createUser = async (req, res, next) => {
  try {
    const { password, role, name, profileData, schoolId: bodySchoolId, contactDetails } = req.body;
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
      const erpId = role === 'SUPER_ADMIN'
        ? await generateNextErpId(tx, null, null)
        : await generateNextErpId(tx, schoolId, schoolCode);

      const userData = {
        erpId,
        passwordHash,
        role,
        name,
        ...(contactDetails !== undefined && contactDetails !== null && String(contactDetails).trim() !== ''
          ? { contactDetails: String(contactDetails).trim() }
          : {}),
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
                    create: profileData.assignedSectionIds.map(id => ({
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

    res.status(201).json({ message: 'User created successfully', user });
  } catch (error) {
    next(error);
  }
};

const getUsers = async (req, res, next) => {
  try {
    const { role, schoolId: querySchoolId } = req.query;
    const q = (req.query.q || req.query.search || '').trim();
    let schoolId = req.user.schoolId;
    
    if (req.user.role === 'SUPER_ADMIN' && querySchoolId) {
      schoolId = querySchoolId;
    }

    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined || q;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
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
            contactDetails: true,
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
        contactDetails: true,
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

const updateUser = async (req, res, next) => {
  try {
    const { userId } = req.params;
    let { name, erpId, password, role, profileData, contactDetails, isPrimary } = req.body;

    if (typeof profileData === 'string') {
      try {
        profileData = JSON.parse(profileData);
      } catch (e) {
        throw new AppError('Invalid profileData JSON payload', 400);
      }
    }

    const targetUser = await prisma.user.findFirst({
      where: {
        id: userId,
        ...(req.user.role !== 'SUPER_ADMIN' && { schoolId: req.user.schoolId }),
      },
      include: { teacherProfile: true, studentProfile: true },
    });
    if (!targetUser) {
      throw new NotFoundError('User');
    }

    if (req.user.role !== 'SUPER_ADMIN' && targetUser.role === 'SUPER_ADMIN') {
      throw new ForbiddenError('Insufficient permissions');
    }

    if (role !== undefined && role !== targetUser.role) {
      if (userId === req.user.userId) {
        throw new ForbiddenError('You cannot change your own role');
      }
      if (req.user.role !== 'SUPER_ADMIN') {
        if (role === 'SUPER_ADMIN') {
          throw new ForbiddenError('Only Super Admins can assign the Super Admin role');
        }
        if (role === 'ADMIN' || targetUser.role === 'ADMIN') {
          await assertActorIsPrimary(prisma, req.user.userId, 'Only the primary Admin can promote or demote Admin accounts');
        }
      } else {
        if (role === 'SUPER_ADMIN' || targetUser.role === 'SUPER_ADMIN') {
          throw new ForbiddenError('Cannot change between Super Admin and school-scoped roles');
        }
      }
    }

    const effectiveRole = role ?? targetUser.role;
    const targetSchoolId = targetUser.schoolId;

    if (targetSchoolId && profileData) {
      await validateSectionOwnership(prisma, targetSchoolId, profileData);
    }

    const transferPrimary = isPrimary === true && userId !== req.user.userId;
    if (transferPrimary) {
      if (req.user.role === 'SUPER_ADMIN') {
        await assertActorIsPrimary(prisma, req.user.userId, 'Only the current primary Super Admin can transfer primary status');
        if (effectiveRole !== 'SUPER_ADMIN' || targetSchoolId !== null) {
          throw new ForbiddenError('Primary Super Admin status can only be transferred to another Super Admin');
        }
      } else if (req.user.role === 'ADMIN') {
        await assertActorIsPrimary(prisma, req.user.userId, 'Only the current primary Admin can transfer primary status');
        if (effectiveRole !== 'ADMIN' || targetSchoolId !== req.user.schoolId) {
          throw new ForbiddenError('Primary Admin status can only be transferred to an Admin in the same school');
        }
      } else {
        throw new ForbiddenError('Insufficient permissions to transfer primary status');
      }
    }

    const profilePicUrl = req.file ? req.file.path : undefined;

    const data = {};
    if (name !== undefined) data.name = name;
    if (erpId !== undefined) {
      const trimmedErpId = String(erpId).trim();
      if (!trimmedErpId) {
        throw new AppError('ERP ID cannot be empty', 400);
      }
      if (targetSchoolId === null && trimmedErpId !== targetUser.erpId) {
        const dup = await prisma.user.findFirst({
          where: { schoolId: null, erpId: trimmedErpId, id: { not: userId } },
          select: { id: true },
        });
        if (dup) {
          throw new AppError('A Super Admin with this ERP ID already exists', 409);
        }
      }
      data.erpId = trimmedErpId;
    }
    if (role !== undefined) data.role = role;
    if (contactDetails !== undefined) data.contactDetails = contactDetails;
    if (profilePicUrl !== undefined) data.profilePicUrl = profilePicUrl;
    if (password) {
      data.passwordHash = await bcrypt.hash(password, 10);
    }
    if (transferPrimary) {
      data.isPrimary = true;
    }

    const user = await prisma.$transaction(async (tx) => {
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

      if (profileData) {
        if (effectiveRole === 'TEACHER') {
          const tp = await tx.teacherProfile.upsert({
            where: { userId },
            update: {
              designation: profileData.designation || undefined,
            },
            create: {
              userId,
              designation: profileData.designation || 'Teacher',
            },
          });

          if (profileData.assignedSectionIds !== undefined) {
            const year = await tx.academicYear.findFirst({ where: { schoolId: targetSchoolId, isCurrent: true } });
            if (year) {
              await tx.teacherAssignment.deleteMany({
                where: { teacherId: tp.id, academicYearId: year.id },
              });
              if (profileData.assignedSectionIds.length > 0) {
                await tx.teacherAssignment.createMany({
                  data: [...new Set(profileData.assignedSectionIds)].map((secId) => ({
                    teacherId: tp.id,
                    sectionId: secId,
                    academicYearId: year.id,
                  })),
                });
              }
            }
          }
        } else if (effectiveRole === 'STUDENT') {
          if (targetUser.studentProfile) {
            await tx.studentProfile.update({
              where: { userId },
              data: {
                sectionId: profileData.sectionId || undefined,
              },
            });
          } else {
            if (!profileData.sectionId) {
              throw new AppError('Section ID is required when assigning the Student role', 400);
            }
            await tx.studentProfile.create({
              data: {
                userId,
                sectionId: profileData.sectionId,
              },
            });
          }
        }
      }

      return updatedUser;
    });

    res.json(user);
  } catch (error) {
    next(error);
  }
};

const disableUser = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const targetUser = await prisma.user.findFirst({
      where: { id: userId, ...(req.user.role !== 'SUPER_ADMIN' && { schoolId: req.user.schoolId }) }
    });
    if (!targetUser) throw new NotFoundError('User');
    if (targetUser.isPrimary) throw new ForbiddenError('Cannot disable primary account');

    await prisma.user.update({
      where: { id: userId },
      data: { isActive: false }
    });
    res.json({ message: 'User disabled successfully' });
  } catch (error) {
    next(error);
  }
};

const enableUser = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const targetUser = await prisma.user.findFirst({
      where: { id: userId, ...(req.user.role !== 'SUPER_ADMIN' && { schoolId: req.user.schoolId }) }
    });
    if (!targetUser) throw new NotFoundError('User');

    await prisma.user.update({
      where: { id: userId },
      data: { isActive: true }
    });
    res.json({ message: 'User enabled successfully' });
  } catch (error) {
    next(error);
  }
};

const archiveUser = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const targetUser = await prisma.user.findFirst({
      where: { id: userId, ...(req.user.role !== 'SUPER_ADMIN' && { schoolId: req.user.schoolId }) }
    });
    if (!targetUser) throw new NotFoundError('User');
    if (targetUser.isPrimary) throw new ForbiddenError('Cannot archive primary account');

    await prisma.user.update({
      where: { id: userId },
      data: { isArchived: true, isActive: false }
    });
    res.json({ message: 'User archived successfully' });
  } catch (error) {
    next(error);
  }
};

const restoreUser = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const targetUser = await prisma.user.findFirst({
      where: { id: userId, ...(req.user.role !== 'SUPER_ADMIN' && { schoolId: req.user.schoolId }) }
    });
    if (!targetUser) throw new NotFoundError('User');

    await prisma.user.update({
      where: { id: userId },
      data: { isArchived: false, isActive: true }
    });
    res.json({ message: 'User restored successfully' });
  } catch (error) {
    next(error);
  }
};

const deleteUser = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const targetUser = await prisma.user.findFirst({
      where: {
        id: userId,
        ...(req.user.role !== 'SUPER_ADMIN' && { schoolId: req.user.schoolId }),
      },
      include: { teacherProfile: true }
    });
    if (!targetUser) throw new NotFoundError('User');
    if (targetUser.isPrimary) throw new ForbiddenError('Cannot delete primary account');
    if (req.user.role !== 'SUPER_ADMIN' && targetUser.role === 'SUPER_ADMIN') {
      throw new ForbiddenError('Insufficient permissions');
    }

    await prisma.$transaction(async (tx) => {
      await tx.assignmentSubmission.deleteMany({ where: { studentId: userId } });
      await tx.attendance.deleteMany({ where: { studentId: userId } });
      await tx.payment.deleteMany({ where: { invoice: { studentId: userId } } });
      await tx.feeInvoice.deleteMany({ where: { studentId: userId } });
      await tx.bugReport.deleteMany({ where: { reportedById: userId } });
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
        id: true, erpId: true, name: true, role: true, profilePicUrl: true, contactDetails: true,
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

export { createUser, getUsers, getUser, updateUser, disableUser, enableUser, archiveUser, restoreUser, deleteUser };
