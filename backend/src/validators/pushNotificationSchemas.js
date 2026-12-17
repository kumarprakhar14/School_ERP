import { z } from 'zod';
import { reqMsg } from './zodHelpers.js';

const subscribeSchema = z.object({
  endpoint: z.string(reqMsg('Subscription endpoint is required')).url('Invalid subscription endpoint'),
  keys: z.object({
    p256dh: z.string(reqMsg('p256dh key is required')).min(1, 'p256dh key is required'),
    auth: z.string(reqMsg('auth key is required')).min(1, 'auth key is required'),
  }),
});

export { subscribeSchema };
