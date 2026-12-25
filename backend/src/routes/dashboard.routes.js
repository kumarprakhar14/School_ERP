import express from 'express';
const router = express.Router();
import { getDashboardStats, getAccountsDashboardStats, getDashboardActivities } from '../controllers/dashboardController.js';
import { authMiddleware, roleMiddleware } from '../middlewares/authMiddleware.js';
import { schoolValidityMiddleware, requireSchoolContext } from '../middlewares/schoolMiddleware.js';
import { requireFeature } from '../middlewares/feature.middleware.js';
import { FEATURES } from '../config/features.js';
import { validate } from '../validators/validate.js';
import { paginationQuerySchema } from '../validators/paginationSchemas.js';

router.use(authMiddleware);
router.use(schoolValidityMiddleware);
router.use(requireSchoolContext);

router.get('/stats', getDashboardStats);
router.get('/accounts', roleMiddleware(['ACCOUNTS']), requireFeature(FEATURES.FEES), getAccountsDashboardStats);
router.get('/activities', roleMiddleware(['ADMIN', 'ACCOUNTS']), validate({ query: paginationQuerySchema }), getDashboardActivities);

export default router;
