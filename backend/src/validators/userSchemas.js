import { z } from 'zod';
import { reqMsg } from './zodHelpers.js';

const VALID_ROLES = ['TEACHER', 'STUDENT', 'ACCOUNTS', 'ADMIN', 'SUPER_ADMIN'];

const profileDataSchema = z.object({
  sectionId: z.string().uuid().optional(),
  admissionDate: z.string().optional(),
  designation: z.string().optional(),
  assignedSectionIds: z.array(z.string().uuid()).optional()
}).optional();

const createUserSchema = z.object({
  name: z.string(reqMsg('Name is required')).min(1, 'Name cannot be empty'),
  role: z.enum(VALID_ROLES, reqMsg('Role is required', `Role must be one of: ${VALID_ROLES.join(', ')}`)),
  password: z.string().min(6, 'Password must be at least 6 characters').optional(),
  schoolId: z.string().uuid('Invalid school ID format').optional(),
  phoneNo: z.string().trim().min(1).max(20).regex(/^\+?[\d\s\-\(\)]{7,20}$/, 'Invalid phone number').optional().nullable(),
  email: z.string().email('Invalid email address').optional().nullable(),
  profileData: profileDataSchema
}).superRefine((data, ctx) => {
  if (data.role === 'STUDENT' && !data.profileData?.sectionId) {
    ctx.addIssue({
      code: 'custom',
      path: ['profileData', 'sectionId'],
      message: 'Section ID is required when creating a student',
    });
  }
});

const updateUserSchema = z.object({
  name: z.string().min(1, 'Name cannot be empty').optional(),
  erpId: z.string().optional(),
  password: z.string().min(6, 'Password must be at least 6 characters').optional(),
  role: z.enum(VALID_ROLES).optional(),
  phoneNo: z.string().trim().min(1).max(20).regex(/^\+?[\d\s\-\(\)]{7,20}$/, 'Invalid phone number').optional().nullable(),
  email: z.string().email('Invalid email address').optional().nullable(),
  isPrimary: z.boolean().optional(),
  profileData: z.union([z.string(), profileDataSchema]).optional()
});

export { createUserSchema, updateUserSchema, profileDataSchema };
