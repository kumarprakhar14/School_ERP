import { Router } from 'express';
import {
  getPlans,
  createPlan,
  updatePlan,
  deletePlan,
  addPricing,
  updatePricing,
  deletePricing
} from '../controllers/plans.controller.js';
import { authMiddleware, roleMiddleware } from '../middlewares/authMiddleware.js';
import { validate } from '../validators/validate.js';
import { createPlanSchema, updatePlanSchema, addPricingSchema, updatePricingSchema } from '../validators/subscriptionSchemas.js';

const router = Router();

// Only SUPER_ADMIN can manage plans in Phase I
router.use(authMiddleware, roleMiddleware(['SUPER_ADMIN']));

router.get('/', getPlans);
router.post('/', validate({ body: createPlanSchema }), createPlan);
router.put('/:id', validate({ body: updatePlanSchema }), updatePlan);
router.delete('/:id', deletePlan);

// Pricing routes for a plan
router.post('/:id/pricing', validate({ body: addPricingSchema }), addPricing);
router.put('/:id/pricing/:pricingId', validate({ body: updatePricingSchema }), updatePricing);
router.delete('/:id/pricing/:pricingId', deletePricing);

export default router;
