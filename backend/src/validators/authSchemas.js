import { z } from 'zod';
import { reqMsg } from './zodHelpers.js';

const loginSchema = z.object({
  erpId: z.string(reqMsg('ERP ID is required')).min(1, 'ERP ID cannot be empty'),
  password: z.string(reqMsg('Password is required')).min(1, 'Password cannot be empty'),
});

export { loginSchema  };
