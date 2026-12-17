import express from 'express';
import {
  getAttendanceSummary,
  getAttendanceRanking,
  getLowAttendance,
  getChronicAbsentees,
  getComparativeAttendance,
  getFeeCollectionSummary,
  getFeePaymentMethods,
  getFeeDefaulters
} from '../controllers/reportsController.js';
import { authMiddleware, roleMiddleware } from '../middlewares/authMiddleware.js';
import { schoolValidityMiddleware, requireSchoolContext } from '../middlewares/schoolMiddleware.js';
import { requireFeature } from '../middlewares/feature.middleware.js';
import { FEATURES } from '../config/features.js';
import { validate } from '../validators/validate.js';
import { reportPaginationQuerySchema } from '../validators/paginationSchemas.js';

const router = express.Router();

router.use(authMiddleware);
router.use(schoolValidityMiddleware);
router.use(requireSchoolContext);
router.use(requireFeature(FEATURES.REPORTS));

// --- ATTENDANCE REPORTS ---
// Accessible by ADMIN only
const attendanceRoles = ['ADMIN'];

router.get('/attendance/summary', roleMiddleware(attendanceRoles), getAttendanceSummary);
router.get('/attendance/ranking', roleMiddleware(attendanceRoles), validate({ query: reportPaginationQuerySchema }), getAttendanceRanking);
router.get('/attendance/low-attendance', roleMiddleware(attendanceRoles), validate({ query: reportPaginationQuerySchema }), getLowAttendance);
router.get('/attendance/chronic-absentees', roleMiddleware(attendanceRoles), getChronicAbsentees);
router.get('/attendance/comparative', roleMiddleware(attendanceRoles), getComparativeAttendance);

// --- FEE REPORTS ---
// Accessible by ADMIN, and ACCOUNTS
const feeRoles = ['ADMIN', 'ACCOUNTS'];

router.get('/fees/collection-summary', roleMiddleware(feeRoles), getFeeCollectionSummary);
router.get('/fees/payment-methods', roleMiddleware(feeRoles), getFeePaymentMethods);
router.get('/fees/defaulters', roleMiddleware(feeRoles), validate({ query: reportPaginationQuerySchema }), getFeeDefaulters);

export default router;
