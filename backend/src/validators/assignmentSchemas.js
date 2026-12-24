import { z } from 'zod';
import { reqMsg } from './zodHelpers.js';

export const isSafeHttpUrl = (value) => {
  try {
    const parsed = new URL(String(value).trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const createAssignmentSchema = z.object({
  title: z.string(reqMsg('Title is required')).min(1, 'Title cannot be empty'),
  description: z.string(reqMsg('Description is required')).min(1, 'Description cannot be empty'),
  dueDate: z.string(reqMsg('Due date is required')),
  sectionId: z.string(reqMsg('Section ID is required')).uuid('Invalid section ID format')
});

const submitAssignmentSchema = z.object({
  fileUrl: z.union([
    z.literal(''),
    z.string().trim().refine(isSafeHttpUrl, 'Submission URL must use http:// or https://'),
  ]).optional().nullable(),
});

export { createAssignmentSchema, submitAssignmentSchema };
