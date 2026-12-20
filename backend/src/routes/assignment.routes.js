import express from 'express';
const router = express.Router();
import { 
  createAssignment, 
  getAssignments, 
  submitAssignment,
  getAssignmentSubmissions
} from '../controllers/assignmentController.js';
import { authMiddleware, roleMiddleware } from '../middlewares/authMiddleware.js';
import { schoolValidityMiddleware, requireSchoolContext } from '../middlewares/schoolMiddleware.js';
import { requireFeature } from '../middlewares/feature.middleware.js';
import { FEATURES } from '../config/features.js';
import { uploadDocument } from '../utils/cloudinary.js';
import { validate } from '../validators/validate.js';
import { createAssignmentSchema, submitAssignmentSchema } from '../validators/assignmentSchemas.js';
import { paginatedSearchQuerySchema } from '../validators/paginationSchemas.js';

router.use(authMiddleware);
router.use(schoolValidityMiddleware);
router.use(requireSchoolContext);
router.use(requireFeature(FEATURES.ASSIGNMENTS));

router.get('/', validate({ query: paginatedSearchQuerySchema }), getAssignments);
router.get('/:assignmentId/submissions', roleMiddleware(['TEACHER', 'ADMIN']), validate({ query: paginatedSearchQuerySchema }), getAssignmentSubmissions);
// Validation runs after multer parses multipart form data
router.post('/', roleMiddleware(['TEACHER', 'ADMIN']), uploadDocument.single('file'), validate({ body: createAssignmentSchema }), createAssignment);
router.post('/:assignmentId/submit', roleMiddleware(['STUDENT']), uploadDocument.single('file'), validate({ body: submitAssignmentSchema }), submitAssignment);

export default router;
