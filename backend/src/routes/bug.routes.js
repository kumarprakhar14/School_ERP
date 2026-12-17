import express from 'express';
const router = express.Router();
import { authMiddleware, roleMiddleware } from '../middlewares/authMiddleware.js';
import { schoolValidityMiddleware } from '../middlewares/schoolMiddleware.js';
import { uploadImage } from '../utils/cloudinary.js';
import { submitBug, getAllBugs, updateBugStatus } from '../controllers/bugController.js';
import { validate } from '../validators/validate.js';
import { submitBugSchema, updateBugStatusSchema } from '../validators/bugSchemas.js';
import { paginatedSearchQuerySchema } from '../validators/paginationSchemas.js';

router.use(authMiddleware);
router.use(schoolValidityMiddleware);

// Submit a bug report (Authenticated users)
// Note: validation runs after multer parses multipart form data
router.post('/', uploadImage.array('screenshots', 3), validate({ body: submitBugSchema }), submitBug);

// Super Admin routes
router.use(roleMiddleware(['SUPER_ADMIN']));
router.get('/', validate({ query: paginatedSearchQuerySchema }), getAllBugs);
router.patch('/:id/status', validate({ body: updateBugStatusSchema }), updateBugStatus);

export default router;
