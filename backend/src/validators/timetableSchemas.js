import { z } from 'zod';
import { reqMsg } from './zodHelpers.js';

const VALID_DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

const createSubjectSchema = z.object({
  name: z.string(reqMsg('Subject name is required')).min(1, 'Subject name cannot be empty'),
  code: z.string().optional()
});

const createPeriodSchema = z.object({
  name: z.string(reqMsg('Period name is required')).min(1, 'Period name cannot be empty'),
  startTime: z.string(reqMsg('Start time is required')),
  endTime: z.string(reqMsg('End time is required'))
});

const updatePeriodSchema = z.object({
  name: z.string().min(1, 'Period name cannot be empty').optional(),
  startTime: z.string().optional(),
  endTime: z.string().optional()
});

const createTimeTableEntrySchema = z.object({
  classId: z.string(reqMsg('Class ID is required')).uuid('Invalid class ID format'),
  sectionId: z.string(reqMsg('Section ID is required')).uuid('Invalid section ID format'),
  subjectId: z.string(reqMsg('Subject ID is required')).uuid('Invalid subject ID format'),
  teacherId: z.string(reqMsg('Teacher ID is required')).uuid('Invalid teacher ID format'),
  periodId: z.string(reqMsg('Period ID is required')).uuid('Invalid period ID format'),
  dayOfWeek: z.enum(VALID_DAYS, reqMsg('Day of week is required', `Day must be one of: ${VALID_DAYS.join(', ')}`))
});

export { createSubjectSchema, createPeriodSchema, updatePeriodSchema, createTimeTableEntrySchema  };
