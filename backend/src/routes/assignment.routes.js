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
import { upload } from '../utils/cloudinary.js';
import { validate } from '../validators/validate.js';
import { createAssignmentSchema } from '../validators/assignmentSchemas.js';
import { paginatedSearchQuerySchema } from '../validators/paginationSchemas.js';

router.use(authMiddleware);
router.use(schoolValidityMiddleware);
router.use(requireSchoolContext);
router.use(requireFeature(FEATURES.ASSIGNMENTS));

router.get('/', validate({ query: paginatedSearchQuerySchema }), getAssignments);
router.get('/:assignmentId/submissions', roleMiddleware(['TEACHER', 'ADMIN']), getAssignmentSubmissions);
// Validation runs after multer parses multipart form data
router.post('/', roleMiddleware(['TEACHER', 'ADMIN']), upload.single('file'), validate({ body: createAssignmentSchema }), createAssignment);
router.post('/:assignmentId/submit', roleMiddleware(['STUDENT']), upload.single('file'), submitAssignment);

export default router;
