import { z } from 'zod';
import { reqMsg } from './zodHelpers.js';

const VALID_ROLES = ['STUDENT', 'TEACHER', 'ADMIN', 'ACCOUNTS', 'SUPER_ADMIN'];

const createNoticeSchema = z.object({
  title: z.string(reqMsg('Title is required')).min(1, 'Title cannot be empty'),
  content: z.string(reqMsg('Content is required')).min(1, 'Content cannot be empty'),
  targetRoles: z.array(z.enum(VALID_ROLES)).optional().default([])
});

const updateNoticeSchema = z.object({
  title: z.string().min(1, 'Title cannot be empty').optional(),
  content: z.string().min(1, 'Content cannot be empty').optional(),
  targetRoles: z.array(z.enum(VALID_ROLES)).optional()
});

export { createNoticeSchema, updateNoticeSchema };
