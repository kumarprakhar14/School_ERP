import { Router } from 'express';
import {
  getSchoolOverrides,
  createSchoolOverride,
  archiveSchoolOverride
} from '../controllers/schoolOverride.controller.js';
import { authMiddleware, roleMiddleware } from '../middlewares/authMiddleware.js';
import { validate } from '../validators/validate.js';
import { createSchoolOverrideSchema } from '../validators/subscriptionSchemas.js';

const router = Router();

router.use(authMiddleware, roleMiddleware(['SUPER_ADMIN']));

router.get('/:schoolId', getSchoolOverrides);
router.post('/:schoolId', validate({ body: createSchoolOverrideSchema }), createSchoolOverride);
router.put('/:id/archive', archiveSchoolOverride);

export default router;
