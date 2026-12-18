import express from 'express';
const router = express.Router();
import { subscribe, getSubscriptionStatus, unsubscribe } from '../controllers/pushNotificationController.js';
import { authMiddleware } from '../middlewares/authMiddleware.js';
import { schoolValidityMiddleware } from '../middlewares/schoolMiddleware.js';
import { validate } from '../validators/validate.js';
import { subscribeSchema, unsubscribeSchema } from '../validators/pushNotificationSchemas.js';

router.use(authMiddleware);
router.use(schoolValidityMiddleware);

router.post('/subscribe', validate({ body: subscribeSchema }), subscribe);
router.post('/status', validate({ body: unsubscribeSchema }), getSubscriptionStatus);
router.post('/unsubscribe', validate({ body: unsubscribeSchema }), unsubscribe);

export default router;