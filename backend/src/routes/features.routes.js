import { Router } from 'express';
import {
  getFeatures,
  createFeature,
  updateFeature,
  deleteFeature
} from '../controllers/features.controller.js';
import { authMiddleware, roleMiddleware } from '../middlewares/authMiddleware.js';
import { validate } from '../validators/validate.js';
import { createFeatureSchema, updateFeatureSchema } from '../validators/featureSchemas.js';

const router = Router();

router.use(authMiddleware, roleMiddleware(['SUPER_ADMIN']));

router.get('/', getFeatures);
router.post('/', validate({ body: createFeatureSchema }), createFeature);
router.put('/:id', validate({ body: updateFeatureSchema }), updateFeature);
router.delete('/:id', deleteFeature);

export default router;
