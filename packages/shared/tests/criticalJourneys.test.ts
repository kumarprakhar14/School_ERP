import axios from 'axios';
import { describe, expect, it, vi } from 'vitest';
import {
  buildFeeResolutionPayload,
  buildInitialAttendanceRecords,
  calculateInvoiceBalance,
  canSubmitFeeResolutions,
  computeAttendanceStats,
  computeSchoolThemeVars,
  createApiClient,
  createAuthStore,
  createDomainApis,
  feeImportWizardReducer,
  formatINR,
  getTeacherAttendanceSections,
  INITIAL_FEE_IMPORT_STATE,
  resolveNotificationRoute,
  toAttendanceSubmitPayload,
  type AuthUser,
  type TokenStorage,
} from '../src/index';

function createMemoryStorage(): TokenStorage {
  let token: string | null = null;
  let refreshToken: string | null = null;
  return {
    getToken: () => token,
    setToken: (t) => {
      token = t;
    },
    getRefreshToken: () => refreshToken,
    setRefreshToken: (rt) => {
      refreshToken = rt;
    },
    clearTokens: () => {
      token = null;
      refreshToken = null;
    },
  };
}

describe('Critical Mobile App Journeys (Contract Flow Tests)', () => {
  it('Journey 1: deep-link redirect capture -> login -> theme computation -> single-flight refresh', async () => {
    const storage = createMemoryStorage();
    const onForceLogout = vi.fn();
    const onForbidden = vi.fn();
    let authStoreRef: ReturnType<typeof createAuthStore>;

    const api = createApiClient({
      baseURL: 'http://localhost:5000/api',
      storage,
      callbacks: {
        onTokensUpdated: ({ token, refreshToken }) => {
          authStoreRef.getState().setTokens(token, refreshToken);
        },
        onForceLogout,
        onForbidden,
      },
    });
    authStoreRef = createAuthStore({ api, storage });

    let refreshCalls = 0;
    const studentUser: AuthUser = {
      id: 'stu-1',
      name: 'Aarav',
      role: 'STUDENT',
      schoolId: 'sch-1',
      erpId: '660010',
      schoolSettings: { themeColor: '#10b981' },
    };

    api.defaults.adapter = async (config) => {
      const url = config.url ?? '';
      if (url === '/auth/login') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            message: 'Login successful',
            token: 'access-1',
            refreshToken: 'refresh-1',
            user: studentUser,
          },
        };
      }
      if (url === '/auth/refresh') {
        refreshCalls += 1;
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: { token: 'access-2', refreshToken: 'refresh-2' },
        };
      }
      if (url === '/notices' || url === '/notifications') {
        const authHeader = (config.headers as Record<string, string> | undefined)?.Authorization;
        if (authHeader === 'Bearer access-1') {
          throw Object.assign(new Error('Expired'), {
            config,
            response: { status: 401, data: { code: 'TOKEN_EXPIRED' } },
          });
        }
        return { status: 200, statusText: 'OK', headers: {}, config, data: [] };
      }
      if (url === '/dashboard/stats') {
        throw Object.assign(new Error('School expired'), {
          config,
          response: {
            status: 403,
            data: { code: 'SCHOOL_EXPIRED_ADMIN', message: 'Renew school subscription' },
          },
        });
      }
      throw new Error(`Unhandled URL: ${url}`);
    };

    // Unauthenticated notification tap capture -> login -> replay target route
    const targetRoute = resolveNotificationRoute('invoice', 'inv-42', 'STUDENT');
    expect(targetRoute).toBe('/invoices/inv-42');
    authStoreRef.getState().setPendingRedirect(targetRoute);

    const loginResult = await authStoreRef.getState().login('660010', 'secret');
    expect(loginResult.success).toBe(true);
    expect(loginResult.user?.id).toBe('stu-1');
    expect(authStoreRef.getState().consumePendingRedirect()).toBe('/invoices/inv-42');
    expect(authStoreRef.getState().consumePendingRedirect()).toBeNull();

    // Per-school theme derivation
    const themeVars = computeSchoolThemeVars(loginResult.user?.schoolSettings?.themeColor);
    expect(themeVars.primary).toBe('#10b981');
    expect(themeVars.shades[600]).toBe('#0e9d6e');

    const refreshSpy = vi.spyOn(axios, 'post').mockImplementation(async (postUrl) => {
      if (String(postUrl).endsWith('/auth/refresh')) {
        refreshCalls += 1;
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config: {} as never,
          data: { token: 'access-2', refreshToken: 'refresh-2' },
        };
      }
      throw new Error(`Unexpected axios.post URL: ${postUrl}`);
    });

    try {
      // Concurrent 401 calls share one refresh request
      await Promise.all([api.get('/notices'), api.get('/notifications')]);
      expect(refreshCalls).toBe(1);
      expect(storage.getToken()).toBe('access-2');

      // 403 SCHOOL_EXPIRED_ADMIN surfaces callback without clearing session
      await expect(api.get('/dashboard/stats')).rejects.toThrow();
      expect(onForbidden).toHaveBeenCalledTimes(1);
      expect(onForceLogout).not.toHaveBeenCalled();
    } finally {
      refreshSpy.mockRestore();
    }
  });

  it('Journey 2: teacher daily attendance section eligibility -> draft -> lock -> unlock -> final save', async () => {
    const api = createApiClient({
      baseURL: 'http://localhost:5000/api',
      storage: createMemoryStorage(),
    });
    const calls: string[] = [];
    api.defaults.adapter = async (config) => {
      calls.push(`${config.method?.toUpperCase()} ${config.url}`);
      return { status: 200, statusText: 'OK', headers: {}, config, data: { message: 'ok' } };
    };
    const domains = createDomainApis(api);

    // 2026-12-11 is a FRIDAY in IST
    const eligible = getTeacherAttendanceSections({
      classes: [
        {
          id: 'cls-10',
          name: 'Class 10',
          sections: [{ id: 'sec-a', name: 'A' }],
        },
      ],
      teacherTimetable: [
        {
          id: 'tt-1',
          dayOfWeek: 'FRIDAY',
          classId: 'cls-10',
          sectionId: 'sec-a',
          subjectId: 'sub-math',
          teacherId: 'tch-1',
          periodId: 'per-1',
          class: { name: 'Class 10' },
          section: { name: 'A' },
        },
      ],
      teacherUserId: 'tch-1',
      date: '2026-12-11',
    });

    expect(eligible).toHaveLength(1);
    expect(eligible[0]?.source).toBe('TIMETABLE');

    const draft = buildInitialAttendanceRecords(
      [{ userId: 's1' }, { userId: 's2' }],
      []
    );
    expect(draft.canEdit).toBe(true);
    const updatedMap = { ...draft.records, s2: 'ABSENT' as const };
    const stats = computeAttendanceStats(updatedMap);
    expect(stats).toEqual({
      total: 2,
      present: 1,
      absent: 1,
      leave: 0,
      presentPercentage: 50,
    });

    const payload = toAttendanceSubmitPayload('sec-a', '2026-12-11', updatedMap);
    await domains.attendance.saveDraft(payload);
    await domains.attendance.lock({ sectionId: 'sec-a', date: '2026-12-11' });
    await domains.attendance.unlock({ sectionId: 'sec-a', date: '2026-12-11' });
    await domains.attendance.finalizeSave({ sectionId: 'sec-a', date: '2026-12-11' });

    expect(calls).toEqual([
      'POST /attendance',
      'PUT /attendance/lock',
      'PUT /attendance/unlock',
      'PUT /attendance/save',
    ]);
  });

  it('Journey 3: student fee invoice balance -> UPI submission -> verification approval', async () => {
    const api = createApiClient({
      baseURL: 'http://localhost:5000/api',
      storage: createMemoryStorage(),
    });
    api.defaults.adapter = async (config) => {
      if (config.url === '/fees/upi/inv-1/submit') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            message: 'Submitted',
            payment: {
              id: 'pay-upi-1',
              invoiceId: 'inv-1',
              amount: 150000,
              status: 'PENDING_VERIFICATION',
              paidAt: '2026-12-11T04:00:00Z',
            },
          },
        };
      }
      if (config.url === '/fees/upi/pay-upi-1/verify') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            message: 'Approved',
            payment: {
              id: 'pay-upi-1',
              invoiceId: 'inv-1',
              amount: 150000,
              status: 'SUCCESS',
              paidAt: '2026-12-11T04:05:00Z',
            },
          },
        };
      }
      throw new Error(`Unhandled URL: ${config.url}`);
    };
    const domains = createDomainApis(api);

    // Partial invoice: Rs 2,500 total, Rs 1,000 paid earlier, Rs 1,500 pending verification
    const submission = await domains.fees.submitUpi('inv-1', { utr: 'UTR123456789012' });
    const beforeApprove = calculateInvoiceBalance({
      totalAmount: 250000,
      payments: [
        {
          id: 'pay-cash-1',
          invoiceId: 'inv-1',
          amount: 100000,
          status: 'SUCCESS',
          paidAt: '2026-12-01T00:00:00Z',
        },
        submission.payment,
      ],
    });
    expect(beforeApprove).toEqual({
      totalPaise: 250000,
      paidPaise: 100000,
      duePaise: 150000,
      isFullyPaid: false,
    });
    expect(formatINR(beforeApprove.duePaise, { fromPaise: true, decimals: 0 })).toBe('₹1,500');

    const verified = await domains.fees.verifyUpi('pay-upi-1', 'approve');
    const afterApprove = calculateInvoiceBalance({
      totalAmount: 250000,
      payments: [
        {
          id: 'pay-cash-1',
          invoiceId: 'inv-1',
          amount: 100000,
          status: 'SUCCESS',
          paidAt: '2026-12-01T00:00:00Z',
        },
        verified.payment,
      ],
    });
    expect(afterApprove).toEqual({
      totalPaise: 250000,
      paidPaise: 250000,
      duePaise: 0,
      isFullyPaid: true,
    });
  });

  it('Journey 4: 4-step Fee Import Wizard ambiguity resolution and confirmation', () => {
    let state = feeImportWizardReducer(INITIAL_FEE_IMPORT_STATE, { type: 'START_PROCESSING' });
    state = feeImportWizardReducer(state, {
      type: 'REQUIRE_RESOLUTION',
      jobId: 'job-9',
      ambiguousRows: [
        { rowNumber: 3, studentName: 'Riya' },
        { rowNumber: 7, studentName: 'Kabir' },
      ],
    });

    expect(state.currentStep).toBe(2);
    expect(canSubmitFeeResolutions(state.ambiguousRows, state.resolutions)).toBe(false);

    state = feeImportWizardReducer(state, {
      type: 'SET_RESOLUTION',
      rowNumber: 3,
      studentId: 'stu-3',
    });
    expect(canSubmitFeeResolutions(state.ambiguousRows, state.resolutions)).toBe(false);

    state = feeImportWizardReducer(state, {
      type: 'SET_RESOLUTION',
      rowNumber: 7,
      studentId: 'stu-7',
    });
    expect(canSubmitFeeResolutions(state.ambiguousRows, state.resolutions)).toBe(true);
    expect(buildFeeResolutionPayload(state.resolutions)).toEqual([
      { rowNumber: 3, resolvedStudentId: 'stu-3' },
      { rowNumber: 7, resolvedStudentId: 'stu-7' },
    ]);

    state = feeImportWizardReducer(state, {
      type: 'READY_PREVIEW',
      jobId: 'job-9',
      previewData: {
        totalInvoiceAmount: 500000,
        invoiceCount: 2,
        totalPaymentAmount: 200000,
        paymentCount: 1,
        outstanding: 300000,
      },
    });
    expect(state.currentStep).toBe(3);

    state = feeImportWizardReducer(state, { type: 'CONFIRM_SUCCESS' });
    expect(state.currentStep).toBe(4);
  });
});
