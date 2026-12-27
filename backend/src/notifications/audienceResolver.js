// Audience resolver - centralized recipient resolution
// Supports: individual, role-based, section-based, entity-associated, configurable group, all school users
// Enforces: multi-tenancy, RBAC, active/disabled status, archived users, school membership

import prisma from '../utils/db.js';
import { resolveRecipientEmail } from './formatters.js';

// Valid roles from the existing UserRole enum in Prisma schema
export const VALID_ROLES = ['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'STUDENT', 'ACCOUNTS'];

// Fields every recipient needs downstream (name/email for templates).
const RECIPIENT_SELECT = {
  id: true, schoolId: true, role: true, name: true, phoneNo: true, email: true,
  isActive: true, isArchived: true,
};

function toRecipient(user) {
  return {
    userId: user.id,
    schoolId: user.schoolId ?? null,
    role: user.role,
    name: user.name || '',
    phoneNo: user.phoneNo || null,
    email: resolveRecipientEmail(user),
  };
}

/**
 * Base eligibility filter applied to every resolved candidate.
 * Ensures multi-tenancy, active status, non-archived, valid role.
 *
 * @param {string} schoolId - the event's schoolId (null for platform events)
 * @returns {Object} Prisma where clause for User
 */
function userEligibilityWhere(schoolId) {
  const where = {
    isActive: true,
    isArchived: false,
    role: { in: VALID_ROLES },
  };
  if (schoolId) {
    where.schoolId = schoolId;
  } else {
    // Platform event: target SUPER_ADMINs who have schoolId = null
    where.schoolId = null;
  }
  return where;
}

/**
 * Resolve a single user as recipient.
 * @param {string} userId
 * @param {string|null} schoolId
 * @returns {Promise<Array<{userId, schoolId, role}>>}
 */
export async function resolveSingleUser(userId, schoolId, { allowInactive = false } = {}) {
  if (!userId) return [];
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: RECIPIENT_SELECT,
  });

  if (!user) return [];
  // allowInactive: lifecycle notices (USER_DISABLED/USER_ARCHIVED) must still
  // reach the (now inactive) account holder by email.
  if (!allowInactive && (!user.isActive || user.isArchived)) return [];
  if (!VALID_ROLES.includes(user.role)) return [];

  // Tenant isolation: schoolId must match (or both null for platform)
  if (schoolId && user.schoolId !== schoolId) return [];
  if (!schoolId && user.schoolId !== null) return [];

  return [toRecipient(user)];
}

/**
 * Resolve users by role within a school.
 * @param {string} schoolId
 * @param {string[]} roles
 * @returns {Promise<Array<{userId, schoolId, role}>>}
 */
export async function resolveSchoolByRoles(schoolId, roles = []) {
  if (!schoolId) return [];
  const validRoles = roles.filter((r) => VALID_ROLES.includes(r));
  if (validRoles.length === 0) return [];

  const users = await prisma.user.findMany({
    where: { ...userEligibilityWhere(schoolId), role: { in: validRoles } },
    select: RECIPIENT_SELECT,
  });

  return users.map(toRecipient);
}

/**
 * Resolve platform SUPER_ADMINs (schoolId = null) — for platform events
 * such as SCHOOL_CREATED, BUG_REPORTED, SCHOOL_DISABLED lifecycle.
 */
export async function resolvePlatformAdmins() {
  const users = await prisma.user.findMany({
    where: { schoolId: null, role: 'SUPER_ADMIN', isActive: true, isArchived: false },
    select: RECIPIENT_SELECT,
  });
  return users.map(toRecipient);
}

/**
 * Resolve all students in a section.
 * @param {string} sectionId
 * @param {string|null} schoolId
 * @returns {Promise<Array<{userId, schoolId, role}>>}
 */
export async function resolveSectionStudents(sectionId, schoolId) {
  if (!sectionId) return [];
  const profiles = await prisma.studentProfile.findMany({
    where: { sectionId },
    select: {
      user: {
        select: RECIPIENT_SELECT,
      },
    },
  });

  const results = [];
  for (const p of profiles) {
    const u = p.user;
    if (!u) continue;
    if (!u.isActive || u.isArchived) continue;
    if (!VALID_ROLES.includes(u.role)) continue;
    if (schoolId && u.schoolId !== schoolId) continue;

    results.push(toRecipient(u));
  }
  return results;
}

/**
 * Resolve users associated with a particular entity.
 * Supports: invoice->student, notice->author, bug->reporter, payment->student (via invoice)
 *
 * @param {string} entityType - 'invoice' | 'user' | 'notice' | 'bug' | 'payment' | 'section' | 'class'
 * @param {string} entityId
 * @param {string|null} schoolId
 * @returns {Promise<Array<{userId, schoolId, role}>>}
 */
export async function resolveEntityAssociated(entityType, entityId, schoolId) {
  if (!entityType || !entityId) return [];
  switch (entityType) {
    case 'invoice': {
      const invoice = await prisma.feeInvoice.findUnique({
        where: { id: entityId },
        select: { studentId: true, schoolId: true },
      });
      if (!invoice) return [];
      if (schoolId && invoice.schoolId !== schoolId) return [];
      return resolveSingleUser(invoice.studentId, invoice.schoolId);
    }

    case 'payment': {
      const payment = await prisma.payment.findUnique({
        where: { id: entityId },
        select: { invoice: { select: { studentId: true, schoolId: true } } },
      });
      if (!payment || !payment.invoice) return [];
      if (schoolId && payment.invoice.schoolId !== schoolId) return [];
      return resolveSingleUser(payment.invoice.studentId, payment.invoice.schoolId);
    }

    case 'user': {
      return resolveSingleUser(entityId, schoolId);
    }

    case 'notice': {
      const notice = await prisma.notice.findUnique({
        where: { id: entityId },
        select: { createdBy: true, schoolId: true },
      });
      if (!notice) return [];
      if (schoolId && notice.schoolId !== schoolId) return [];
      return notice.createdBy ? resolveSingleUser(notice.createdBy, notice.schoolId) : [];
    }

    case 'bug': {
      const bug = await prisma.bugReport.findUnique({
        where: { id: entityId },
        select: { reportedById: true },
      });
      if (!bug) return [];
      return resolveSingleUser(bug.reportedById, schoolId);
    }

    default:
      return [];
  }
}

/**
 * Resolve all active, non-archived users in a school.
 * @param {string} schoolId
 * @returns {Promise<Array<{userId, schoolId, role}>>}
 */
export async function resolveAllSchoolUsers(schoolId) {
  if (!schoolId) return [];
  const users = await prisma.user.findMany({
    where: userEligibilityWhere(schoolId),
    select: RECIPIENT_SELECT,
  });
  return users.map(toRecipient);
}

/**
 * Resolve a configurable recipient group from school config.
 * Group keys are defined in school configuration (e.g., "billing_team" = ADMIN + ACCOUNTS).
 * Falls back to a default mapping if the group is not configured.
 *
 * @param {string} schoolId
 * @param {string} groupKey
 * @returns {Promise<Array<{userId, schoolId, role}>>}
 */
export async function resolveConfigurableGroup(schoolId, groupKey) {
  if (groupKey === 'platform_admins') return resolvePlatformAdmins();
  if (!schoolId) return [];

  // Default group mappings
  const defaultGroups = {
    billing_team: ['ADMIN', 'ACCOUNTS'],
    school_admins: ['ADMIN'],
    teachers: ['TEACHER'],
    all_staff: ['ADMIN', 'TEACHER', 'ACCOUNTS'],
  };

  const roles = defaultGroups[groupKey];
  if (!roles) return [];

  return resolveSchoolByRoles(schoolId, roles);
}

/**
 * Main audience resolver entry point.
 * Dispatches to the appropriate strategy based on resolver type.
 *
 * @param {Object} params
 * @param {string} params.strategy - 'singleUser' | 'schoolByRoles' | 'sectionStudents' | 'entityAssociated' | 'configurableGroup' | 'allSchoolUsers'
 * @param {Object} params.params - strategy-specific parameters
 * @param {string|null} params.schoolId - event's schoolId for tenant isolation
 * @returns {Promise<Array<{userId, schoolId, role}>>} deduplicated recipients
 */
export async function resolveAudience({ strategy, params = {}, schoolId }) {
  let results = [];

  switch (strategy) {
    case 'singleUser':
      results = await resolveSingleUser(params.userId, schoolId, { allowInactive: Boolean(params.allowInactive) });
      break;
    case 'platformAdmins':
      results = await resolvePlatformAdmins();
      break;
    case 'schoolAdminsOrPlatform':
      // Deleted-target events: school admins when the event has a school,
      // platform SUPER_ADMINs when it doesn't (e.g. deleted SUPER_ADMIN).
      results = schoolId
        ? await resolveConfigurableGroup(schoolId, 'school_admins')
        : await resolvePlatformAdmins();
      break;
    case 'schoolByRoles':
      results = await resolveSchoolByRoles(schoolId, params.roles);
      break;
    case 'sectionStudents':
      results = await resolveSectionStudents(params.sectionId, schoolId);
      break;
    case 'entityAssociated':
      results = await resolveEntityAssociated(params.entityType, params.entityId, schoolId);
      break;
    case 'configurableGroup':
      results = await resolveConfigurableGroup(schoolId, params.groupKey);
      break;
    case 'allSchoolUsers':
      results = await resolveAllSchoolUsers(schoolId);
      break;
    default:
      console.warn(`[AudienceResolver] Unknown strategy: ${strategy}`);
      return [];
  }

  // Deduplicate by userId
  const seen = new Set();
  return results.filter((r) => {
    if (seen.has(r.userId)) return false;
    seen.add(r.userId);
    return true;
  });
}
