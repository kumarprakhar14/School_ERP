import { z } from 'zod';
import { reqMsg } from './zodHelpers.js';

const VALID_BUG_STATUSES = ['OPEN', 'IN_PROGRESS', 'CLOSED'];

const submitBugSchema = z.object({
  title: z.string(reqMsg('Title is required')).min(1, 'Title cannot be empty'),
  description: z.string(reqMsg('Description is required')).min(1, 'Description cannot be empty')
});

const updateBugStatusSchema = z.object({
  status: z.enum(VALID_BUG_STATUSES, reqMsg('Status is required', `Status must be one of: ${VALID_BUG_STATUSES.join(', ')}`))
});

export { submitBugSchema, updateBugStatusSchema  };
