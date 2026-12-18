import express from 'express';
const router = express.Router();
import { getNotifications, markAsRead } from '../controllers/notificationController.js';
import { authMiddleware } from '../middlewares/authMiddleware.js';
import { schoolValidityMiddleware } from '../middlewares/schoolMiddleware.js';

router.use(authMiddleware);
router.use(schoolValidityMiddleware);

router.get('/', getNotifications);
router.put('/read', markAsRead);

export default router;
