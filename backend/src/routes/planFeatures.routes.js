import { Router } from 'express';
import {
  getPlanFeatures,
  createPlanFeature,
  updatePlanFeature,
  deletePlanFeature
} from '../controllers/planFeatures.controller.js';
import { authMiddleware, roleMiddleware } from '../middlewares/authMiddleware.js';
import { validate } from '../validators/validate.js';
import { createPlanFeatureSchema, updatePlanFeatureSchema } from '../validators/subscriptionSchemas.js';

const router = Router();

router.use(authMiddleware, roleMiddleware(['SUPER_ADMIN']));

router.get('/:planId', getPlanFeatures);
router.post('/', validate({ body: createPlanFeatureSchema }), createPlanFeature);
router.put('/:id', validate({ body: updatePlanFeatureSchema }), updatePlanFeature);
router.delete('/:id', deletePlanFeature);

export default router;
