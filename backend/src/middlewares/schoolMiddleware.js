import prisma from '../utils/db.js';

const checkSchoolRecord = async (req, res, { enforceValidUntil = true } = {}) => {
  if (req.user.role === 'SUPER_ADMIN') {
    return true;
  }

  if (!req.user.schoolId) {
    res.status(403).json({ message: 'No school associated with user' });
    return false;
  }

  const school = await prisma.school.findUnique({
    where: { id: req.user.schoolId },
    select: { validUntil: true, status: true, isArchived: true }
  });

  if (!school) {
    res.status(404).json({ message: 'School not found' });
    return false;
  }

  if (school.isArchived) {
    res.status(401).json({ message: 'School account has been archived. You have been logged out.', code: 'SCHOOL_ARCHIVED' });
    return false;
  }

  if (school.status === 'INACTIVE') {
    res.status(401).json({ message: 'School account is inactive. You have been logged out.', code: 'SCHOOL_INACTIVE' });
    return false;
  }

  if (enforceValidUntil && new Date(school.validUntil) < new Date()) {
    if (req.user.role === 'ADMIN') {
      res.status(403).json({ message: 'School subscription has expired. Please contact administration.', code: 'SCHOOL_EXPIRED_ADMIN' });
    } else {
      res.status(401).json({ message: 'School subscription has expired. You have been logged out.', code: 'SCHOOL_EXPIRED' });
    }
    return false;
  }

  return true;
};

const schoolValidityMiddleware = async (req, res, next) => {
  try {
    const ok = await checkSchoolRecord(req, res, { enforceValidUntil: true });
    if (ok) next();
  } catch (error) {
    console.error('Validity check error:', error);
    res.status(500).json({ message: 'Server error checking school validity' });
  }
};

// Checks school existence, active status, and non-archived flag without blocking expired ADMIN billing renewals
const schoolActiveMiddleware = async (req, res, next) => {
  try {
    const ok = await checkSchoolRecord(req, res, { enforceValidUntil: false });
    if (ok) next();
  } catch (error) {
    console.error('School active check error:', error);
    res.status(500).json({ message: 'Server error checking school status' });
  }
};

const requireSchoolContext = (req, res, next) => {
  if (!req.user?.schoolId) {
    const status = req.user?.role === 'SUPER_ADMIN' ? 400 : 403;
    return res.status(status).json({
      message: 'A school context is required for this operation',
      code: 'SCHOOL_CONTEXT_REQUIRED',
    });
  }
  next();
};

export { schoolValidityMiddleware, schoolActiveMiddleware, requireSchoolContext };
