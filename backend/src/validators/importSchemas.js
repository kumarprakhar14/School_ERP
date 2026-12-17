import { z } from 'zod';
import { reqMsg } from './zodHelpers.js';

export const resolveAmbiguitySchema = z.object({
  resolutions: z.array(
    z.object({
      rowNumber: z.number(reqMsg('Row number is required')).int('Row number must be an integer').min(2, 'Invalid row number'),
      resolvedStudentId: z.string(reqMsg('Resolved student ID is required')).uuid('Invalid student ID format'),
    }),
    reqMsg('resolutions must be an array')
  ).min(1, 'At least one resolution is required'),
});
