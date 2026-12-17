import express from 'express';
const router = express.Router();
import multer from 'multer';
import { authMiddleware, roleMiddleware } from '../middlewares/authMiddleware.js';
import { schoolValidityMiddleware, requireSchoolContext } from '../middlewares/schoolMiddleware.js';
import { requireFeature } from '../middlewares/feature.middleware.js';
import { FEATURES } from '../config/features.js';
import {
  getTemplate,
  uploadStudents,
  uploadTeachers,
  uploadFees,
  validateFees,
  matchFees,
  reconcileMatching,
  resolveAmbiguity,
  previewFees,
  confirmFees,
  getAmbiguousRows
} from '../controllers/importController.js';
import { validate } from '../validators/validate.js';
import { resolveAmbiguitySchema } from '../validators/importSchemas.js';

// Setup multer to store file in memory
const upload = multer({ storage: multer.memoryStorage() });

// All import routes are protected and admin-only
router.use(authMiddleware);
router.use(schoolValidityMiddleware); // Fix: was missing — expired schools could import data
router.use(requireSchoolContext);
router.use(requireFeature(FEATURES.BULK_IMPORT));
router.use(roleMiddleware(['ADMIN']));

router.get('/template/:type', getTemplate);

router.post('/students', upload.single('file'), uploadStudents);
router.post('/teachers', upload.single('file'), uploadTeachers);
router.post('/fees/upload', upload.single('file'), uploadFees);
router.post('/fees/:jobId/validate', validateFees);
router.post('/fees/:jobId/match', matchFees);
router.post('/fees/:jobId/reconcile-matching', reconcileMatching);
router.post('/fees/:jobId/resolve', validate({ body: resolveAmbiguitySchema }), resolveAmbiguity);
router.get('/fees/:jobId/ambiguous-rows', getAmbiguousRows);
router.post('/fees/:jobId/preview', previewFees);
router.post('/fees/:jobId/confirm', confirmFees);

export default router;
