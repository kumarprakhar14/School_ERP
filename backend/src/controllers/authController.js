import prisma from '../utils/db.js';
import bcrypt from 'bcryptjs';
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  computePasswordSignature,
  revokeRefreshToken,
  isRefreshTokenRevoked,
} from '../utils/jwt.js';
import { NotFoundError, UnauthorizedError } from '../errors/index.js';
import { validatePasswordResetToken, confirmPasswordReset, requestForgotPasswordReset } from '../services/passwordResetService.js';
import {
  validateEmailVerificationToken,
  confirmEmailVerification,
  validateEmailChangeRevokeToken,
  confirmEmailChangeRevoke,
} from '../services/emailChangeService.js';

const USER_SELECT_FIELDS = {
  id: true,
  name: true,
  role: true,
  schoolId: true,
  erpId: true,
  profilePicUrl: true,
  email: true,
  emailVerifiedAt: true,
  phoneNo: true,
  isPrimary: true,
  school: { select: { settings: true, name: true, code: true, status: true, isArchived: true, validUntil: true } },
  studentProfile: { include: { section: { include: { class: true } } } },
  teacherProfile: { include: { teacherAssignments: { include: { section: { include: { class: true } } } } } }
};

const login = async (req, res, next) => {
  try {
    const { erpId, password, schoolId: rawSchoolId } = req.body;
    const schoolId = rawSchoolId && String(rawSchoolId).trim() ? String(rawSchoolId).trim() : null;

    const selectFields = {
      ...USER_SELECT_FIELDS,
      passwordHash: true,
      isActive: true,
      isArchived: true
    };

    let user = null;
    if (schoolId) {
      user = await prisma.user.findFirst({
        where: { erpId, schoolId },
        select: selectFields,
      });
      if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
        throw new UnauthorizedError('Invalid credentials');
      }
    } else {
      const candidates = await prisma.user.findMany({
        where: { erpId },
        select: selectFields,
      });
      if (!candidates.length) {
        throw new UnauthorizedError('Invalid credentials');
      }
      const matched = [];
      for (const candidate of candidates) {
        if (await bcrypt.compare(password, candidate.passwordHash)) {
          matched.push(candidate);
        }
      }
      if (matched.length === 0) {
        throw new UnauthorizedError('Invalid credentials');
      }
      if (matched.length > 1) {
        throw new UnauthorizedError('Multiple accounts share this ERP ID. Please specify schoolId.');
      }
      user = matched[0];
    }

    if (user.isArchived) {
      throw new UnauthorizedError('Account is archived. Please contact administration.');
    }

    if (!user.isActive) {
      throw new UnauthorizedError('Account is disabled. Please contact administration.');
    }

    if (user.school) {
      if (user.school.isArchived) {
        throw new UnauthorizedError('School account is archived. Please contact administration.');
      }
      if (user.school.status === 'INACTIVE') {
        throw new UnauthorizedError('School account is inactive. Please contact administration.');
      }
      if (user.school.validUntil && new Date(user.school.validUntil) < new Date()) {
        if (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN') {
          throw new UnauthorizedError('School subscription has expired. Please contact administration.');
        }
      }
    }

    const pwSig = computePasswordSignature(user.passwordHash);
    const token = generateAccessToken(user.id, user.schoolId, user.role);
    const refreshToken = generateRefreshToken(user.id, user.schoolId, user.role, { pwSig });

    res.json({
      message: 'Login successful',
      token,
      refreshToken,
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        schoolId: user.schoolId,
        erpId: user.erpId,
        profilePicUrl: user.profilePicUrl,
        isPrimary: user.isPrimary,
        schoolSettings: user.school?.settings,
        schoolName: user.school?.name,
        schoolCode: user.school?.code,
        email: user.email,
        emailVerifiedAt: user.emailVerifiedAt,
        phoneNo: user.phoneNo,
        studentProfile: user.studentProfile,
        teacherProfile: user.teacherProfile
      },
    });
  } catch (error) {
    next(error);
  }
};

const getMe = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: USER_SELECT_FIELDS,
    });

    if (!user) {
      throw new NotFoundError('User');
    }

    const formattedUser = {
      ...user,
      schoolSettings: user.school?.settings,
      schoolName: user.school?.name,
      schoolCode: user.school?.code,
      school: undefined
    };

    res.json({ user: formattedUser });
  } catch (error) {
    next(error);
  }
};

const refreshToken = async (req, res, next) => {
  try {
    const { refreshToken: incomingRefreshToken } = req.body;

    if (!incomingRefreshToken) {
      return res.status(401).json({ message: 'Refresh token is required' });
    }

    const decoded = verifyRefreshToken(incomingRefreshToken);

    if (!decoded) {
      return res.status(401).json({ message: 'Invalid or expired refresh token' });
    }

    if (decoded.jti && isRefreshTokenRevoked(decoded.jti)) {
      return res.status(401).json({ message: 'Refresh token has already been used or revoked', code: 'TOKEN_REVOKED' });
    }

    // Fetch authoritative user & school state from DB (never trust stale JWT role/schoolId)
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        role: true,
        schoolId: true,
        passwordHash: true,
        isActive: true,
        isArchived: true,
        school: {
          select: {
            status: true,
            isArchived: true,
            validUntil: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(401).json({ message: 'User not found', code: 'USER_NOT_FOUND' });
    }
    if (user.isArchived) {
      return res.status(401).json({ message: 'Account is archived', code: 'ACCOUNT_ARCHIVED' });
    }
    if (!user.isActive) {
      return res.status(401).json({ message: 'User account is disabled', code: 'ACCOUNT_DISABLED' });
    }

    const currentPwSig = computePasswordSignature(user.passwordHash);
    if (decoded.pwSig && currentPwSig && decoded.pwSig !== currentPwSig) {
      return res.status(401).json({ message: 'Session invalidated due to credential change', code: 'INVALID_TOKEN' });
    }

    if (user.school) {
      if (user.school.isArchived) {
        return res.status(401).json({ message: 'School account is archived', code: 'SCHOOL_ARCHIVED' });
      }
      if (user.school.status === 'INACTIVE') {
        return res.status(401).json({ message: 'School account is inactive', code: 'SCHOOL_INACTIVE' });
      }
      if (user.school.validUntil && new Date(user.school.validUntil) < new Date()) {
        if (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN') {
          return res.status(401).json({ message: 'School subscription has expired', code: 'SCHOOL_EXPIRED' });
        }
      }
    }

    // Rotate refresh token (invalidate the presented token's JTI)
    if (decoded.jti) {
      revokeRefreshToken(decoded.jti, decoded.exp);
    }

    const effectiveRole = user.role ?? decoded.role;
    const effectiveSchoolId = user.schoolId !== undefined ? user.schoolId : decoded.schoolId;

    const newToken = generateAccessToken(user.id, effectiveSchoolId, effectiveRole);
    const newRefreshToken = generateRefreshToken(user.id, effectiveSchoolId, effectiveRole, { pwSig: currentPwSig });

    res.json({ token: newToken, refreshToken: newRefreshToken });
  } catch (error) {
    next(error);
  }
};

const logout = async (req, res, next) => {
  try {
    const incomingRefreshToken = req.body?.refreshToken;
    if (incomingRefreshToken) {
      const decoded = verifyRefreshToken(incomingRefreshToken);
      if (decoded?.jti) {
        revokeRefreshToken(decoded.jti, decoded.exp);
      }
    }
    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
};

const validateResetToken = async (req, res, next) => {
  try {
    const query = req.validatedQuery || req.query;
    const result = await validatePasswordResetToken({ token: query.token });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const resetPasswordWithToken = async (req, res, next) => {
  try {
    const result = await confirmPasswordReset({
      token: req.body.token,
      password: req.body.password,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const forgotPassword = async (req, res, next) => {
  try {
    const result = await requestForgotPasswordReset({
      erpId: req.body.erpId,
      schoolId: req.body.schoolId,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const validateEmailVerifyToken = async (req, res, next) => {
  try {
    const query = req.validatedQuery || req.query;
    const result = await validateEmailVerificationToken({ token: query.token });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const confirmEmailVerifyToken = async (req, res, next) => {
  try {
    const result = await confirmEmailVerification({ token: req.body.token });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const validateRevokeEmailToken = async (req, res, next) => {
  try {
    const query = req.validatedQuery || req.query;
    const result = await validateEmailChangeRevokeToken({ token: query.token });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const confirmRevokeEmailToken = async (req, res, next) => {
  try {
    const result = await confirmEmailChangeRevoke({ token: req.body.token });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export {
  login,
  getMe,
  refreshToken,
  logout,
  validateResetToken,
  resetPasswordWithToken,
  forgotPassword,
  validateEmailVerifyToken,
  confirmEmailVerifyToken,
  validateRevokeEmailToken,
  confirmRevokeEmailToken,
};
