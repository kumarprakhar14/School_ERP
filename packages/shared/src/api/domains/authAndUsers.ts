import type { AxiosInstance } from 'axios';
import type {
  AuthUser,
  ConfirmEmailChangeRevokeResponse,
  ConfirmEmailVerificationResponse,
  ConfirmPasswordResetPayload,
  ConfirmPasswordResetResponse,
  ForgotPasswordPayload,
  ForgotPasswordResponse,
  LoginPayload,
  LoginResponse,
  MeResponse,
  RefreshResponse,
  Role,
  SchoolSettings,
  ValidateEmailChangeRevokeTokenResponse,
  ValidateEmailVerificationTokenResponse,
  ValidateResetTokenResponse,
} from '../../types/auth';
import type {
  ApiMessageResponse,
  CompleteEmailChangeResponse,
  CreateSchoolPayload,
  CreateUserPayload,
  EmailChangeOtpStepResponse,
  PaginationParams,
  RequestEmailOtpPayload,
  RequestEmailOtpResponse,
  ResendEmailChangeOtpPayload,
  SchoolItem,
  SendEmailVerificationResponse,
  StartEmailChangePayload,
  TriggerPasswordResetResponse,
  UpdateSchoolPayload,
  UpdateSchoolSettingsPayload,
  UpdateUserPayload,
  VerifyEmailChangeOtpPayload,
  VerifyEmailOtpPayload,
  VerifyEmailOtpResponse,
} from '../../types/domain';
import { appendFilePart, appendScalarFields, createFormData, MULTIPART_HEADERS } from '../multipart';
import { unwrapPaginated, type UnwrappedPaginated } from '../unwrapPaginated';

export interface ListUsersParams extends PaginationParams {
  q?: string;
  role?: Role | string;
  schoolId?: string;
  includeArchived?: boolean;
}

export interface ListSchoolsParams extends PaginationParams {
  includeArchived?: boolean;
}

export function createAuthAndUserApis(api: AxiosInstance) {
  return {
    auth: {
      login: async (payload: LoginPayload): Promise<LoginResponse> => {
        const res = await api.post<LoginResponse>('/auth/login', payload);
        return res.data;
      },
      refresh: async (refreshToken: string, token?: string | null): Promise<RefreshResponse> => {
        const res = await api.post<RefreshResponse>('/auth/refresh', {
          ...(token ? { token } : {}),
          refreshToken,
        });
        return res.data;
      },
      getMe: async (): Promise<MeResponse> => {
        const res = await api.get<MeResponse>('/auth/me');
        return res.data;
      },
      validateResetToken: async (token: string): Promise<ValidateResetTokenResponse> => {
        const res = await api.get<ValidateResetTokenResponse>('/auth/reset-password/validate', {
          params: { token },
        });
        return res.data;
      },
      resetPassword: async (payload: ConfirmPasswordResetPayload): Promise<ConfirmPasswordResetResponse> => {
        const res = await api.post<ConfirmPasswordResetResponse>('/auth/reset-password', payload);
        return res.data;
      },
      forgotPassword: async (payload: ForgotPasswordPayload): Promise<ForgotPasswordResponse> => {
        const res = await api.post<ForgotPasswordResponse>('/auth/forgot-password', payload);
        return res.data;
      },
      validateEmailVerificationToken: async (
        token: string
      ): Promise<ValidateEmailVerificationTokenResponse> => {
        const res = await api.get<ValidateEmailVerificationTokenResponse>(
          '/auth/verify-email/validate',
          { params: { token } }
        );
        return res.data;
      },
      confirmEmailVerification: async (token: string): Promise<ConfirmEmailVerificationResponse> => {
        const res = await api.post<ConfirmEmailVerificationResponse>('/auth/verify-email', {
          token,
        });
        return res.data;
      },
      validateEmailChangeRevokeToken: async (
        token: string
      ): Promise<ValidateEmailChangeRevokeTokenResponse> => {
        const res = await api.get<ValidateEmailChangeRevokeTokenResponse>(
          '/auth/revoke-email-change/validate',
          { params: { token } }
        );
        return res.data;
      },
      confirmEmailChangeRevoke: async (token: string): Promise<ConfirmEmailChangeRevokeResponse> => {
        const res = await api.post<ConfirmEmailChangeRevokeResponse>('/auth/revoke-email-change', {
          token,
        });
        return res.data;
      },
    },

    users: {
      list: async (params?: ListUsersParams): Promise<UnwrappedPaginated<AuthUser>> => {
        const res = await api.get('/users', { params });
        return unwrapPaginated<AuthUser>(res);
      },
      getById: async (userId: string): Promise<AuthUser> => {
        const res = await api.get<AuthUser | { user: AuthUser }>(`/users/${userId}`);
        const body = res.data as { user?: AuthUser };
        return body.user ?? (res.data as AuthUser);
      },
      create: async (payload: CreateUserPayload): Promise<{ message: string; user: AuthUser }> => {
        const res = await api.post<{ message: string; user: AuthUser }>('/users', payload);
        return res.data;
      },
      update: async (userId: string, payload: UpdateUserPayload): Promise<AuthUser> => {
        const { profilePic, ...rest } = payload;
        if (profilePic) {
          const fd = createFormData();
          appendScalarFields(fd, rest);
          appendFilePart(fd, 'profilePic', profilePic);
          const res = await api.put<AuthUser>(`/users/${userId}`, fd, { headers: MULTIPART_HEADERS });
          return res.data;
        }
        const res = await api.put<AuthUser>(`/users/${userId}`, rest);
        return res.data;
      },
      disable: async (userId: string): Promise<ApiMessageResponse> => {
        const res = await api.patch<ApiMessageResponse>(`/users/${userId}/disable`);
        return res.data;
      },
      enable: async (userId: string): Promise<ApiMessageResponse> => {
        const res = await api.patch<ApiMessageResponse>(`/users/${userId}/enable`);
        return res.data;
      },
      archive: async (userId: string): Promise<ApiMessageResponse> => {
        const res = await api.patch<ApiMessageResponse>(`/users/${userId}/archive`);
        return res.data;
      },
      restore: async (userId: string): Promise<ApiMessageResponse> => {
        const res = await api.patch<ApiMessageResponse>(`/users/${userId}/restore`);
        return res.data;
      },
      remove: async (userId: string): Promise<ApiMessageResponse> => {
        const res = await api.delete<ApiMessageResponse>(`/users/${userId}`);
        return res.data;
      },
      requestEmailOtp: async (payload: RequestEmailOtpPayload): Promise<RequestEmailOtpResponse> => {
        const res = await api.post<RequestEmailOtpResponse>('/users/me/email/request-otp', payload);
        return res.data;
      },
      verifyEmailOtp: async (payload: VerifyEmailOtpPayload): Promise<VerifyEmailOtpResponse> => {
        const res = await api.post<VerifyEmailOtpResponse>('/users/me/email/verify-otp', payload);
        return res.data;
      },
      triggerPasswordReset: async (userId: string): Promise<TriggerPasswordResetResponse> => {
        const res = await api.post<TriggerPasswordResetResponse>(`/users/${userId}/reset-password`, {});
        return res.data;
      },
      triggerSelfPasswordReset: async (): Promise<TriggerPasswordResetResponse> => {
        const res = await api.post<TriggerPasswordResetResponse>('/users/me/password-reset', {});
        return res.data;
      },
      startEmailChange: async (
        payload: StartEmailChangePayload
      ): Promise<EmailChangeOtpStepResponse> => {
        const res = await api.post<EmailChangeOtpStepResponse>('/users/me/email/start', payload);
        return res.data;
      },
      verifyOldEmailOtp: async (
        payload: VerifyEmailChangeOtpPayload
      ): Promise<EmailChangeOtpStepResponse> => {
        const res = await api.post<EmailChangeOtpStepResponse>(
          '/users/me/email/verify-old-otp',
          payload
        );
        return res.data;
      },
      verifyNewEmailOtp: async (
        payload: VerifyEmailChangeOtpPayload
      ): Promise<CompleteEmailChangeResponse> => {
        const res = await api.post<CompleteEmailChangeResponse>(
          '/users/me/email/verify-new-otp',
          payload
        );
        return res.data;
      },
      resendEmailChangeOtp: async (
        payload: ResendEmailChangeOtpPayload
      ): Promise<EmailChangeOtpStepResponse> => {
        const res = await api.post<EmailChangeOtpStepResponse>(
          '/users/me/email/resend-otp',
          payload
        );
        return res.data;
      },
      sendEmailVerification: async (): Promise<SendEmailVerificationResponse> => {
        const res = await api.post<SendEmailVerificationResponse>(
          '/users/me/email/send-verification',
          {}
        );
        return res.data;
      },
    },

    schools: {
      getSettings: async (): Promise<SchoolSettings> => {
        const res = await api.get<SchoolSettings>('/schools/settings');
        return res.data;
      },
      updateSettings: async (payload: UpdateSchoolSettingsPayload): Promise<SchoolSettings> => {
        const { logo, ...rest } = payload;
        if (logo) {
          const fd = createFormData();
          appendScalarFields(fd, rest);
          appendFilePart(fd, 'logo', logo);
          const res = await api.put<SchoolSettings>('/schools/settings', fd, { headers: MULTIPART_HEADERS });
          return res.data;
        }
        const res = await api.put<SchoolSettings>('/schools/settings', rest);
        return res.data;
      },
      list: async (params?: ListSchoolsParams): Promise<UnwrappedPaginated<SchoolItem>> => {
        const res = await api.get('/schools', { params });
        return unwrapPaginated<SchoolItem>(res);
      },
      getById: async (id: string): Promise<SchoolItem> => {
        const res = await api.get<SchoolItem>(`/schools/${id}`);
        return res.data;
      },
      create: async (payload: CreateSchoolPayload): Promise<SchoolItem> => {
        const res = await api.post<SchoolItem>('/schools', payload);
        return res.data;
      },
      update: async (id: string, payload: UpdateSchoolPayload): Promise<SchoolItem> => {
        const res = await api.put<SchoolItem>(`/schools/${id}`, payload);
        return res.data;
      },
      remove: async (id: string): Promise<ApiMessageResponse> => {
        const res = await api.delete<ApiMessageResponse>(`/schools/${id}`);
        return res.data;
      },
      disable: async (id: string): Promise<ApiMessageResponse> => {
        const res = await api.patch<ApiMessageResponse>(`/schools/${id}/disable`);
        return res.data;
      },
      enable: async (id: string): Promise<ApiMessageResponse> => {
        const res = await api.patch<ApiMessageResponse>(`/schools/${id}/enable`);
        return res.data;
      },
      archive: async (id: string): Promise<ApiMessageResponse> => {
        const res = await api.patch<ApiMessageResponse>(`/schools/${id}/archive`);
        return res.data;
      },
      restore: async (id: string): Promise<ApiMessageResponse> => {
        const res = await api.patch<ApiMessageResponse>(`/schools/${id}/restore`);
        return res.data;
      },
    },
  };
}
