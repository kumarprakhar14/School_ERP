import express from 'express';
const router = express.Router();
import { authMiddleware, roleMiddleware } from '../middlewares/authMiddleware.js';
import { schoolValidityMiddleware, requireSchoolContext } from '../middlewares/schoolMiddleware.js';
import { requireFeature } from '../middlewares/feature.middleware.js';
import { FEATURES } from '../config/features.js';
import {
  getSubjects, createSubject, deleteSubject,
  getPeriods, createPeriod, updatePeriod, deletePeriod,
  getTimeTable, createTimeTableEntry, updateTimeTableEntry, deleteTimeTableEntry
} from '../controllers/timeTableController.js';
import { validate } from '../validators/validate.js';
import { createSubjectSchema, createPeriodSchema, updatePeriodSchema, createTimeTableEntrySchema } from '../validators/timetableSchemas.js';

router.use(authMiddleware);
router.use(schoolValidityMiddleware);
router.use(requireSchoolContext);
router.use(requireFeature(FEATURES.TIMETABLE));

// Public (within school)
router.get('/subjects', getSubjects);
router.get('/periods', getPeriods);
router.get('/', getTimeTable);

// Admin Only
router.use(roleMiddleware(['ADMIN']));
router.post('/subjects', validate({ body: createSubjectSchema }), createSubject);
router.delete('/subjects/:id', deleteSubject);

router.post('/periods', validate({ body: createPeriodSchema }), createPeriod);
router.put('/periods/:id', validate({ body: updatePeriodSchema }), updatePeriod);
router.delete('/periods/:id', deletePeriod);

router.post('/', validate({ body: createTimeTableEntrySchema }), createTimeTableEntry);
router.put('/:id', validate({ body: createTimeTableEntrySchema }), updateTimeTableEntry);
router.delete('/:id', deleteTimeTableEntry);

export default router;
