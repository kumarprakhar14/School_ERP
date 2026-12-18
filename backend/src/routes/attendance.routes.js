import express from 'express';
const router = express.Router();
import { markAttendance, getAttendance, lockAttendance, unlockAttendance, saveAttendance } from '../controllers/attendanceController.js';
import { authMiddleware, roleMiddleware } from '../middlewares/authMiddleware.js';
import { schoolValidityMiddleware, requireSchoolContext } from '../middlewares/schoolMiddleware.js';
import { requireFeature } from '../middlewares/feature.middleware.js';
import { FEATURES } from '../config/features.js';
import { validate } from '../validators/validate.js';
import { markAttendanceSchema, attendanceStateSchema } from '../validators/attendanceSchemas.js';
import { paginatedSearchQuerySchema } from '../validators/paginationSchemas.js';

router.use(authMiddleware);
router.use(schoolValidityMiddleware);
router.use(requireSchoolContext);
router.use(requireFeature(FEATURES.ATTENDANCE));

router.get('/', roleMiddleware(['ADMIN', 'TEACHER', 'STUDENT']), validate({ query: paginatedSearchQuerySchema }), getAttendance);
router.post('/', roleMiddleware(['ADMIN', 'TEACHER']), validate({ body: markAttendanceSchema }), markAttendance);
router.put('/lock', roleMiddleware(['ADMIN', 'TEACHER']), validate({ body: attendanceStateSchema }), lockAttendance);
router.put('/unlock', roleMiddleware(['ADMIN', 'TEACHER']), validate({ body: attendanceStateSchema }), unlockAttendance);
router.put('/save', roleMiddleware(['ADMIN', 'TEACHER']), validate({ body: attendanceStateSchema }), saveAttendance);

export default router;
