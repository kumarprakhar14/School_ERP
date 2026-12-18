import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

// In-memory store of consumed/revoked refresh token JTIs mapped to expiry ms
const revokedRefreshJtis = new Map();
const MAX_REVOKED_CACHE = 10000;

const pruneRevokedJtis = (now = Date.now()) => {
  for (const [jti, expiresAt] of revokedRefreshJtis.entries()) {
    if (expiresAt <= now) {
      revokedRefreshJtis.delete(jti);
    }
  }
  while (revokedRefreshJtis.size > MAX_REVOKED_CACHE) {
    const oldestKey = revokedRefreshJtis.keys().next().value;
    if (!oldestKey) break;
    revokedRefreshJtis.delete(oldestKey);
  }
};

const computePasswordSignature = (passwordHash) => {
  if (!passwordHash) return null;
  return crypto.createHash('sha256').update(String(passwordHash)).digest('hex').slice(0, 16);
};

const revokeRefreshToken = (jti, expSeconds) => {
  if (!jti) return;
  const now = Date.now();
  pruneRevokedJtis(now);
  const expiresAt = expSeconds ? expSeconds * 1000 : now + 7 * 24 * 60 * 60 * 1000;
  if (expiresAt > now) {
    revokedRefreshJtis.set(jti, expiresAt);
  }
};

const isRefreshTokenRevoked = (jti) => {
  if (!jti) return false;
  const expiresAt = revokedRefreshJtis.get(jti);
  if (!expiresAt) return false;
  if (expiresAt <= Date.now()) {
    revokedRefreshJtis.delete(jti);
    return false;
  }
  return true;
};

const generateAccessToken = (userId, schoolId, role) => {
  return jwt.sign(
    { userId, schoolId, role },
    config.jwtSecret,
    { expiresIn: '24h' }
  );
};

const generateRefreshToken = (userId, schoolId, role, extra = {}) => {
  return jwt.sign(
    { userId, schoolId, role, jti: crypto.randomUUID(), ...extra },
    config.jwtRefreshSecret,
    { expiresIn: '7d' }
  );
};

const verifyAccessToken = (token) => {
  try {
    return jwt.verify(token, config.jwtSecret);
  } catch (error) {
    return null;
  }
};

const verifyRefreshToken = (token) => {
  try {
    return jwt.verify(token, config.jwtRefreshSecret);
  } catch (error) {
    return null;
  }
};

export {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  computePasswordSignature,
  revokeRefreshToken,
  isRefreshTokenRevoked,
};
