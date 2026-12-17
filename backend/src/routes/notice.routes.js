import express from 'express';
const router = express.Router();
import { createNotice, getNotices, updateNotice, deleteNotice } from '../controllers/noticeController.js';
import { authMiddleware, roleMiddleware } from '../middlewares/authMiddleware.js';
import { schoolValidityMiddleware, requireSchoolContext } from '../middlewares/schoolMiddleware.js';
import { requireFeature } from '../middlewares/feature.middleware.js';
import { FEATURES } from '../config/features.js';
import { validate } from '../validators/validate.js';
import { createNoticeSchema, updateNoticeSchema } from '../validators/noticeSchemas.js';
import { paginatedSearchQuerySchema } from '../validators/paginationSchemas.js';

router.use(authMiddleware);
router.use(schoolValidityMiddleware);
router.use(requireSchoolContext);
router.use(requireFeature(FEATURES.NOTICES));

router.get('/', validate({ query: paginatedSearchQuerySchema }), getNotices);
router.post('/', roleMiddleware(['ADMIN', 'TEACHER']), validate({ body: createNoticeSchema }), createNotice);
router.put('/:id', roleMiddleware(['ADMIN', 'TEACHER']), validate({ body: updateNoticeSchema }), updateNotice);
router.delete('/:id', roleMiddleware(['ADMIN', 'TEACHER']), deleteNotice);

export default router;
