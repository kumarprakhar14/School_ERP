import express from 'express';
const router = express.Router();
import { getNotifications, markAsRead } from '../controllers/notificationController.js';
import { authMiddleware } from '../middlewares/authMiddleware.js';
import { schoolValidityMiddleware } from '../middlewares/schoolMiddleware.js';
import { validate } from '../validators/validate.js';
import { paginationQuerySchema } from '../validators/paginationSchemas.js';

router.use(authMiddleware);
router.use(schoolValidityMiddleware);

router.get('/', validate({ query: paginationQuerySchema }), getNotifications);
router.put('/read', markAsRead);

export default router;
