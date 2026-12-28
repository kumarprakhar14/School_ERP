export type Role = 'SUPER_ADMIN' | 'ADMIN' | 'TEACHER' | 'STUDENT' | 'ACCOUNTS';

export interface SchoolSettings {
  id?: string;
  themeColor?: string | null;
  logoUrl?: string | null;
  description?: string | null;
  [key: string]: unknown;
}

export interface AuthUser {
  id: string;
  name: string;
  role: Role;
  schoolId: string | null;
  erpId: string;
  profilePicUrl?: string | null;
  isPrimary?: boolean;
  isActive?: boolean;
  isArchived?: boolean;
  createdAt?: string;
  updatedAt?: string;
  schoolSettings?: SchoolSettings | null;
  schoolName?: string | null;
  schoolCode?: string | null;
  school?: { id?: string; name?: string; code?: string } | null;
  email?: string | null;
  emailVerifiedAt?: string | null;
  phoneNo?: string | null;
  studentProfile?: Record<string, unknown> | null;
  teacherProfile?: Record<string, unknown> | null;
}

export interface LoginPayload {
  erpId: string;
  password: string;
  schoolId?: string;
}

export interface LoginResponse {
  message: string;
  token: string;
  refreshToken?: string;
  user: AuthUser;
}

export interface RefreshResponse {
  token: string;
  refreshToken?: string;
}

export interface MeResponse {
  user: AuthUser;
}

export type AuthForceLogoutCode =
  | 'ACCOUNT_DISABLED'
  | 'ACCOUNT_ARCHIVED'
  | 'SCHOOL_EXPIRED'
  | 'SCHOOL_ARCHIVED'
  | 'SCHOOL_INACTIVE';

export type AuthErrorCode =
  | AuthForceLogoutCode
  | 'USER_NOT_FOUND'
  | 'TOKEN_EXPIRED'
  | 'TOKEN_REVOKED'
  | 'INVALID_TOKEN'
  | 'SCHOOL_EXPIRED_ADMIN';

export interface ValidateResetTokenResponse {
  valid: boolean;
  issuedAt: string;
  expiresAt: string;
  user: {
    name: string;
    erpId: string;
    emailMasked: string;
    schoolName: string;
    themeColor?: string | null;
  };
}

export interface ConfirmPasswordResetPayload {
  token: string;
  password: string;
}

export interface ConfirmPasswordResetResponse {
  message: string;
}

export interface ForgotPasswordPayload {
  erpId: string;
  schoolId?: string | null;
}

export interface ForgotPasswordResponse {
  message: string;
  expiresInMinutes?: number;
  expiresInSeconds?: number;
  resendCooldownSeconds?: number;
}

export interface ValidateEmailVerificationTokenResponse {
  valid: boolean;
  issuedAt: string;
  expiresAt: string;
  emailMasked: string;
  user: {
    name: string;
    schoolName: string;
  };
}

export interface ConfirmEmailVerificationResponse {
  message: string;
  emailMasked: string;
  emailVerifiedAt: string;
}

export interface ValidateEmailChangeRevokeTokenResponse {
  valid: boolean;
  issuedAt: string;
  expiresAt: string;
  previousEmailMasked: string;
  newEmailMasked: string;
  user: {
    name: string;
    erpId: string;
    schoolName: string;
  };
}

export interface ConfirmEmailChangeRevokeResponse {
  message: string;
  emailMasked: string;
}
