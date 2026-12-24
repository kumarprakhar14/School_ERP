import express from 'express';
const router = express.Router();
import { getDashboardStats, getAccountsDashboardStats } from '../controllers/dashboardController.js';
import { authMiddleware, roleMiddleware } from '../middlewares/authMiddleware.js';
import { schoolValidityMiddleware, requireSchoolContext } from '../middlewares/schoolMiddleware.js';
import { requireFeature } from '../middlewares/feature.middleware.js';
import { FEATURES } from '../config/features.js';

router.use(authMiddleware);
router.use(schoolValidityMiddleware);
router.use(requireSchoolContext);

router.get('/stats', getDashboardStats);
router.get('/accounts', roleMiddleware(['ACCOUNTS']), requireFeature(FEATURES.FEES), getAccountsDashboardStats);

export default router;
