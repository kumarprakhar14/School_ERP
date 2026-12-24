import type { AxiosInstance } from 'axios';
import type {
  AcademicCalendarOverrideItem,
  AcademicCalendarStatusResponse,
  ApiMessageResponse,
  ApiSuccessEnvelope,
  CalendarDayStatus,
  CreateInvoicePayload,
  FeeHistoryItem,
  FeeImportAmbiguousRow,
  FeeImportPreviewSummary,
  FeeImportStatus,
  FeeInvoiceItem,
  FeePaymentItem,
  FeeSummaryItem,
  PaginationParams,
  RecordPaymentPayload,
  ReportEnvelope,
  ReportFilterParams,
  UploadFileInput,
  UpiUriResponse,
} from '../../types/domain';
import { appendFilePart, appendScalarFields, createFormData, MULTIPART_HEADERS } from '../multipart';
import { unwrapPaginated, type UnwrappedPaginated } from '../unwrapPaginated';

export interface FeeSummaryParams extends PaginationParams {
  q?: string;
  status?: string;
  classId?: string;
  sectionId?: string;
}

export interface FeeHistoryParams extends PaginationParams {
  q?: string;
  studentId?: string;
  status?: string;
  paymentMode?: string;
  fromDate?: string;
  toDate?: string;
}

export function createFinanceAndOpsApis(api: AxiosInstance) {
  return {
    fees: {
      getSummary: async (params?: FeeSummaryParams): Promise<UnwrappedPaginated<FeeSummaryItem>> => {
        const res = await api.get('/fees/summary', { params });
        return unwrapPaginated<FeeSummaryItem>(res);
      },
      getHistory: async (params?: FeeHistoryParams): Promise<UnwrappedPaginated<FeeHistoryItem>> => {
        const res = await api.get('/fees/history', { params });
        return unwrapPaginated<FeeHistoryItem>(res);
      },
      getInvoiceById: async (id: string): Promise<ApiSuccessEnvelope<FeeInvoiceItem>> => {
        const res = await api.get<ApiSuccessEnvelope<FeeInvoiceItem>>(`/fees/invoices/${id}`);
        return res.data;
      },
      getPaymentById: async (id: string): Promise<ApiSuccessEnvelope<FeePaymentItem>> => {
        const res = await api.get<ApiSuccessEnvelope<FeePaymentItem>>(`/fees/payments/${id}`);
        return res.data;
      },
      createInvoice: async (payload: CreateInvoicePayload): Promise<FeeInvoiceItem> => {
        const res = await api.post<FeeInvoiceItem>('/fees/invoice', payload);
        return res.data;
      },
      updateInvoice: async (
        id: string,
        payload: Partial<CreateInvoicePayload>
      ): Promise<FeeInvoiceItem> => {
        const res = await api.put<FeeInvoiceItem>(`/fees/invoice/${id}`, payload);
        return res.data;
      },
      deleteInvoice: async (id: string): Promise<ApiMessageResponse> => {
        const res = await api.delete<ApiMessageResponse>(`/fees/invoice/${id}`);
        return res.data;
      },
      recordPayment: async (payload: RecordPaymentPayload): Promise<FeePaymentItem> => {
        const res = await api.post<FeePaymentItem>('/fees/payment', payload);
        return res.data;
      },
      updatePayment: async (
        id: string,
        payload: Partial<RecordPaymentPayload>
      ): Promise<FeePaymentItem> => {
        const res = await api.put<FeePaymentItem>(`/fees/payment/${id}`, payload);
        return res.data;
      },
      deletePayment: async (id: string): Promise<ApiMessageResponse> => {
        const res = await api.delete<ApiMessageResponse>(`/fees/payment/${id}`);
        return res.data;
      },
      getPendingUpi: async (params?: PaginationParams): Promise<UnwrappedPaginated<FeePaymentItem>> => {
        const res = await api.get('/fees/upi/pending', { params });
        return unwrapPaginated<FeePaymentItem>(res);
      },
      getUpiUri: async (invoiceId: string): Promise<UpiUriResponse> => {
        const res = await api.get<UpiUriResponse>(`/fees/upi/${invoiceId}/uri`);
        return res.data;
      },
      submitUpi: async (
        invoiceId: string,
        input: { utr: string; screenshot?: UploadFileInput | null }
      ): Promise<{ message: string; payment: FeePaymentItem }> => {
        const fd = createFormData();
        appendScalarFields(fd, { utr: input.utr });
        appendFilePart(fd, 'screenshot', input.screenshot);
        const res = await api.post<{ message: string; payment: FeePaymentItem }>(
          `/fees/upi/${invoiceId}/submit`,
          fd,
          { headers: MULTIPART_HEADERS }
        );
        return res.data;
      },
      verifyUpi: async (
        paymentId: string,
        action: 'approve' | 'reject'
      ): Promise<{ message: string; payment: FeePaymentItem }> => {
        const res = await api.post<{ message: string; payment: FeePaymentItem }>(
          `/fees/upi/${paymentId}/verify`,
          { action }
        );
        return res.data;
      },
    },

    academicCalendar: {
      getTodayStatus: async (): Promise<ApiSuccessEnvelope<AcademicCalendarStatusResponse>> => {
        const res = await api.get<ApiSuccessEnvelope<AcademicCalendarStatusResponse>>(
          '/academic-calendar/today'
        );
        return res.data;
      },
      getStatusForDate: async (date: string): Promise<ApiSuccessEnvelope<AcademicCalendarStatusResponse>> => {
        const res = await api.get<ApiSuccessEnvelope<AcademicCalendarStatusResponse>>(
          '/academic-calendar/status',
          { params: { date } }
        );
        return res.data;
      },
      listOverrides: async (
        filters?: Record<string, string | number | boolean | undefined>
      ): Promise<ApiSuccessEnvelope<AcademicCalendarOverrideItem[]>> => {
        const res = await api.get<ApiSuccessEnvelope<AcademicCalendarOverrideItem[]>>(
          '/academic-calendar',
          { params: filters }
        );
        return res.data;
      },
      createOverride: async (payload: {
        startDate: string;
        endDate: string;
        status: CalendarDayStatus;
        reason?: string;
      }): Promise<ApiSuccessEnvelope<AcademicCalendarOverrideItem>> => {
        const res = await api.post<ApiSuccessEnvelope<AcademicCalendarOverrideItem>>(
          '/academic-calendar',
          payload
        );
        return res.data;
      },
      updateOverride: async (
        id: string,
        payload: Partial<{ startDate: string; endDate: string; status: CalendarDayStatus; reason?: string }>
      ): Promise<ApiSuccessEnvelope<AcademicCalendarOverrideItem>> => {
        const res = await api.put<ApiSuccessEnvelope<AcademicCalendarOverrideItem>>(
          `/academic-calendar/${id}`,
          payload
        );
        return res.data;
      },
      deleteOverride: async (id: string): Promise<ApiSuccessEnvelope<ApiMessageResponse>> => {
        const res = await api.delete<ApiSuccessEnvelope<ApiMessageResponse>>(`/academic-calendar/${id}`);
        return res.data;
      },
    },

    reports: {
      getAttendanceSummary: async (params?: ReportFilterParams): Promise<ReportEnvelope<unknown>> => {
        const res = await api.get<ReportEnvelope<unknown>>('/reports/attendance/summary', { params });
        return res.data;
      },
      getAttendanceRanking: async (params?: ReportFilterParams): Promise<ReportEnvelope<unknown[]>> => {
        const res = await api.get<ReportEnvelope<unknown[]>>('/reports/attendance/ranking', { params });
        return res.data;
      },
      getLowAttendance: async (params?: ReportFilterParams): Promise<ReportEnvelope<unknown[]>> => {
        const res = await api.get<ReportEnvelope<unknown[]>>('/reports/attendance/low-attendance', {
          params,
        });
        return res.data;
      },
      getChronicAbsentees: async (params?: ReportFilterParams): Promise<ReportEnvelope<unknown>> => {
        const res = await api.get<ReportEnvelope<unknown>>('/reports/attendance/chronic-absentees', {
          params,
        });
        return res.data;
      },
      getFeeCollectionSummary: async (params?: ReportFilterParams): Promise<ReportEnvelope<unknown>> => {
        const res = await api.get<ReportEnvelope<unknown>>('/reports/fees/collection-summary', { params });
        return res.data;
      },
      getFeePaymentMethods: async (params?: ReportFilterParams): Promise<ReportEnvelope<unknown>> => {
        const res = await api.get<ReportEnvelope<unknown>>('/reports/fees/payment-methods', { params });
        return res.data;
      },
      getFeeDefaulters: async (params?: ReportFilterParams): Promise<ReportEnvelope<unknown[]>> => {
        const res = await api.get<ReportEnvelope<unknown[]>>('/reports/fees/defaulters', { params });
        return res.data;
      },
    },

    imports: {
      getTemplateText: async (type: 'students' | 'teachers' | 'fees'): Promise<string> => {
        const res = await api.get<string>(`/import/template/${type}`, { responseType: 'text' });
        return res.data;
      },
      uploadStudents: async (file: UploadFileInput): Promise<{ message: string; count?: number }> => {
        const fd = createFormData();
        appendFilePart(fd, 'file', file);
        const res = await api.post<{ message: string; count?: number }>('/import/students', fd, {
          headers: MULTIPART_HEADERS,
        });
        return res.data;
      },
      uploadTeachers: async (file: UploadFileInput): Promise<{ message: string; count?: number }> => {
        const fd = createFormData();
        appendFilePart(fd, 'file', file);
        const res = await api.post<{ message: string; count?: number }>('/import/teachers', fd, {
          headers: MULTIPART_HEADERS,
        });
        return res.data;
      },
      uploadFees: async (file: UploadFileInput): Promise<{ message: string; jobId: string }> => {
        const fd = createFormData();
        appendFilePart(fd, 'file', file);
        const res = await api.post<{ message: string; jobId: string }>('/import/fees/upload', fd, {
          headers: MULTIPART_HEADERS,
        });
        return res.data;
      },
      validateFees: async (jobId: string): Promise<{ message: string; status: FeeImportStatus }> => {
        const res = await api.post<{ message: string; status: FeeImportStatus }>(
          `/import/fees/${jobId}/validate`
        );
        return res.data;
      },
      matchFees: async (
        jobId: string
      ): Promise<{
        message: string;
        status: FeeImportStatus;
        matchedRows?: number;
        ambiguousRows?: number;
        unmatchedRows?: number;
      }> => {
        const res = await api.post(`/import/fees/${jobId}/match`);
        return res.data;
      },
      reconcileFeeMatching: async (
        jobId: string
      ): Promise<{
        message: string;
        status: FeeImportStatus;
        matchedRows?: number;
        ambiguousRows?: number;
        unmatchedRows?: number;
      }> => {
        const res = await api.post(`/import/fees/${jobId}/reconcile-matching`);
        return res.data;
      },
      getAmbiguousRows: async (jobId: string): Promise<FeeImportAmbiguousRow[]> => {
        const res = await api.get<FeeImportAmbiguousRow[]>(`/import/fees/${jobId}/ambiguous-rows`);
        return res.data;
      },
      resolveAmbiguousRows: async (
        jobId: string,
        resolutions: Array<{ rowNumber: number; resolvedStudentId: string }>
      ): Promise<{ status: FeeImportStatus; message?: string }> => {
        const res = await api.post(`/import/fees/${jobId}/resolve`, { resolutions });
        return res.data;
      },
      previewFees: async (jobId: string): Promise<FeeImportPreviewSummary> => {
        const res = await api.post<FeeImportPreviewSummary>(`/import/fees/${jobId}/preview`);
        return res.data;
      },
      confirmFees: async (jobId: string): Promise<ApiMessageResponse> => {
        const res = await api.post<ApiMessageResponse>(`/import/fees/${jobId}/confirm`);
        return res.data;
      },
    },
  };
}
