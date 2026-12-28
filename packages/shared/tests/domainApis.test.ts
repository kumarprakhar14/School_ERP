import { describe, expect, it, vi } from 'vitest';
import type { AxiosInstance } from 'axios';
import { createDomainApis } from '../src/api/createDomainApis';

function createMockAxios() {
  return {
    get: vi.fn().mockResolvedValue({ data: [] }),
    post: vi.fn().mockResolvedValue({ data: { message: 'ok' } }),
    put: vi.fn().mockResolvedValue({ data: { message: 'ok' } }),
    patch: vi.fn().mockResolvedValue({ data: { message: 'ok' } }),
    delete: vi.fn().mockResolvedValue({ data: { message: 'ok' } }),
  } as unknown as AxiosInstance & {
    get: ReturnType<typeof vi.fn>;
    post: ReturnType<typeof vi.fn>;
    put: ReturnType<typeof vi.fn>;
    patch: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };
}

describe('createDomainApis', () => {
  it('unwraps paginated and legacy responses on list endpoints', async () => {
    const api = createMockAxios();
    api.get.mockResolvedValueOnce({
      data: {
        bugs: [{ id: 'b1', title: 'Crash' }],
      },
      headers: { 'X-Total-Count': '1', 'X-Current-Page': '1', 'X-Limit': '20', 'X-Total-Pages': '1' },
    });

    const domains = createDomainApis(api);
    const result = await domains.bugs.list({ page: 1, limit: 20 });

    expect(api.get).toHaveBeenCalledWith('/bugs', { params: { page: 1, limit: 20 } });
    expect(result.data).toEqual([{ id: 'b1', title: 'Crash' }]);
    expect(result.pagination?.total).toBe(1);
  });

  it('builds FormData cleanly for RN multipart uploads without stringifying file objects', async () => {
    const api = createMockAxios();
    const domains = createDomainApis(api);

    await domains.fees.submitUpi('inv-1', {
      utr: 'UTR123456',
      screenshot: { uri: 'file:///tmp/pay.jpg', name: 'pay.jpg', type: 'image/jpeg' },
    });

    expect(api.post).toHaveBeenCalledTimes(1);
    const [url, body, config] = api.post.mock.calls[0]!;
    expect(url).toBe('/fees/upi/inv-1/submit');
    expect(config).toEqual({ headers: { 'Content-Type': 'multipart/form-data' } });
    expect(body).toBeInstanceOf(FormData);
    expect((body as FormData).get('utr')).toBe('UTR123456');
  });

  it('posts JSON when updating a user without a new profilePic', async () => {
    const api = createMockAxios();
    const domains = createDomainApis(api);

    await domains.users.update('user-1', { name: 'Aarav', profileData: { sectionId: 'sec-1' } });
    expect(api.put).toHaveBeenCalledWith('/users/user-1', {
      name: 'Aarav',
      profileData: { sectionId: 'sec-1' },
    });
  });

  it('sends bug screenshots as multiple multipart parts and forwards simulatePayment result', async () => {
    const api = createMockAxios();
    const domains = createDomainApis(api);

    await domains.bugs.create({
      title: 'Layout clipped',
      description: 'Button clipped on small screen',
      screenshots: [
        { uri: 'file:///tmp/s1.jpg', name: 's1.jpg', type: 'image/jpeg' },
        { uri: 'file:///tmp/s2.jpg', name: 's2.jpg', type: 'image/jpeg' },
      ],
    });

    expect(api.post).toHaveBeenCalledWith(
      '/bugs',
      expect.any(FormData),
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    const bugForm = api.post.mock.calls[0]![1] as FormData;
    expect(bugForm.getAll('screenshots')).toHaveLength(2);

    await domains.billing.simulatePayment('order-99', 'SUCCESS');
    expect(api.post).toHaveBeenLastCalledWith('/billing/orders/order-99/simulate', {
      result: 'SUCCESS',
    });
  });

  it('calls self-service email OTP request and verification endpoints', async () => {
    const api = createMockAxios();
    const domains = createDomainApis(api);

    await domains.users.requestEmailOtp({ email: 'student@school.edu' });
    expect(api.post).toHaveBeenCalledWith('/users/me/email/request-otp', {
      email: 'student@school.edu',
    });

    await domains.users.verifyEmailOtp({ otp: '123456', email: 'student@school.edu' });
    expect(api.post).toHaveBeenLastCalledWith('/users/me/email/verify-otp', {
      otp: '123456',
      email: 'student@school.edu',
    });
  });

  it('calls password reset trigger, validate, and confirm endpoints', async () => {
    const api = createMockAxios();
    const domains = createDomainApis(api);

    await domains.users.triggerPasswordReset('user-42');
    expect(api.post).toHaveBeenCalledWith('/users/user-42/reset-password', {});

    await domains.auth.validateResetToken('tok_abc123');
    expect(api.get).toHaveBeenCalledWith('/auth/reset-password/validate', {
      params: { token: 'tok_abc123' },
    });

    await domains.auth.resetPassword({ token: 'tok_abc123', password: 'newpassword123' });
    expect(api.post).toHaveBeenLastCalledWith('/auth/reset-password', {
      token: 'tok_abc123',
      password: 'newpassword123',
    });

    await domains.users.triggerSelfPasswordReset();
    expect(api.post).toHaveBeenLastCalledWith('/users/me/password-reset', {});

    await domains.auth.forgotPassword({ erpId: '660010' });
    expect(api.post).toHaveBeenLastCalledWith('/auth/forgot-password', {
      erpId: '660010',
    });

    await domains.users.startEmailChange({
      currentPassword: 'secret',
      newEmail: 'new@school.edu',
    });
    expect(api.post).toHaveBeenLastCalledWith('/users/me/email/start', {
      currentPassword: 'secret',
      newEmail: 'new@school.edu',
    });

    await domains.users.verifyOldEmailOtp({ requestId: 'req-1', otp: '111111' });
    expect(api.post).toHaveBeenLastCalledWith('/users/me/email/verify-old-otp', {
      requestId: 'req-1',
      otp: '111111',
    });

    await domains.users.verifyNewEmailOtp({ requestId: 'req-1', otp: '222222' });
    expect(api.post).toHaveBeenLastCalledWith('/users/me/email/verify-new-otp', {
      requestId: 'req-1',
      otp: '222222',
    });

    await domains.users.resendEmailChangeOtp({ requestId: 'req-1' });
    expect(api.post).toHaveBeenLastCalledWith('/users/me/email/resend-otp', {
      requestId: 'req-1',
    });

    await domains.users.sendEmailVerification();
    expect(api.post).toHaveBeenLastCalledWith('/users/me/email/send-verification', {});

    await domains.auth.validateEmailVerificationToken('vtok_1');
    expect(api.get).toHaveBeenLastCalledWith('/auth/verify-email/validate', {
      params: { token: 'vtok_1' },
    });

    await domains.auth.confirmEmailVerification('vtok_1');
    expect(api.post).toHaveBeenLastCalledWith('/auth/verify-email', { token: 'vtok_1' });

    await domains.auth.validateEmailChangeRevokeToken('rtok_1');
    expect(api.get).toHaveBeenLastCalledWith('/auth/revoke-email-change/validate', {
      params: { token: 'rtok_1' },
    });

    await domains.auth.confirmEmailChangeRevoke('rtok_1');
    expect(api.post).toHaveBeenLastCalledWith('/auth/revoke-email-change', { token: 'rtok_1' });
  });
});
