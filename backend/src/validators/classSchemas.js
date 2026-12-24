import { z } from 'zod';
import { reqMsg } from './zodHelpers.js';

const createClassSchema = z.object({
  name: z.string(reqMsg('Class name is required')).min(1, 'Class name cannot be empty')
});

const createSectionSchema = z.object({
  name: z.string(reqMsg('Section name is required')).min(1, 'Section name cannot be empty')
});

const updateClassSchema = z.object({
  name: z.string(reqMsg('Class name is required')).min(1, 'Class name cannot be empty')
});

const updateSectionSchema = z.object({
  name: z.string(reqMsg('Section name is required')).min(1, 'Section name cannot be empty')
});

export { createClassSchema, createSectionSchema, updateClassSchema, updateSectionSchema  };
