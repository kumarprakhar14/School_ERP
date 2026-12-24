import express from 'express';
const router = express.Router();
import { createUser, getUsers, getUser, updateUser, disableUser, enableUser, archiveUser, restoreUser, deleteUser } from '../controllers/userController.js';
import { authMiddleware, roleMiddleware } from '../middlewares/authMiddleware.js';
import { schoolValidityMiddleware } from '../middlewares/schoolMiddleware.js';
import { validate } from '../validators/validate.js';
import { createUserSchema, updateUserSchema } from '../validators/userSchemas.js';
import { paginatedSearchQuerySchema } from '../validators/paginationSchemas.js';
import { requireFeature } from '../middlewares/feature.middleware.js';
import { FEATURES } from '../config/features.js';
import prisma from '../utils/db.js';

const enforceUserQuota = (req, res, next) => {
  const role = req.body?.role;
  if (role === 'STUDENT' || role === 'TEACHER') {
    const feature = role === 'STUDENT' ? FEATURES.STUDENTS : FEATURES.TEACHERS;
    return requireFeature({
      feature,
      getUsage: (r) => prisma.user.count({
        where: { schoolId: r.user.schoolId, role, isArchived: false },
      }),
    })(req, res, next);
  }
  return next();
};

router.use(authMiddleware);
router.use(schoolValidityMiddleware);

import { uploadImage } from '../utils/cloudinary.js';

router.get('/', roleMiddleware(['ADMIN', 'ACCOUNTS', 'TEACHER', 'SUPER_ADMIN']), validate({ query: paginatedSearchQuerySchema }), getUsers);
router.get('/:userId', roleMiddleware(['ADMIN', 'SUPER_ADMIN']), getUser);
router.post('/', roleMiddleware(['ADMIN', 'SUPER_ADMIN']), validate({ body: createUserSchema }), enforceUserQuota, createUser);
// Note: updateUser uses multer for profilePic upload, so validation runs after multer parses multipart form
router.put('/:userId', roleMiddleware(['ADMIN', 'SUPER_ADMIN']), uploadImage.single('profilePic'), validate({ body: updateUserSchema }), updateUser);

router.patch('/:userId/disable', roleMiddleware(['ADMIN', 'SUPER_ADMIN']), disableUser);
router.patch('/:userId/enable', roleMiddleware(['ADMIN', 'SUPER_ADMIN']), enableUser);
router.patch('/:userId/archive', roleMiddleware(['ADMIN', 'SUPER_ADMIN']), archiveUser);
router.patch('/:userId/restore', roleMiddleware(['ADMIN', 'SUPER_ADMIN']), restoreUser);
router.delete('/:userId', roleMiddleware(['ADMIN', 'SUPER_ADMIN']), deleteUser);

export default router;
