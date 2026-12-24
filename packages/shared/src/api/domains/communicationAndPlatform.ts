import type { AxiosInstance } from 'axios';
import type {
  AccountsDashboardResponse,
  ApiMessageResponse,
  BillingOrderItem,
  BugReportItem,
  BugStatus,
  CreateNoticePayload,
  DashboardStatsResponse,
  FeatureDiagnosticsResponse,
  FeatureItem,
  FeatureOverrideItem,
  GlobalFeatureFlagItem,
  NoticeItem,
  NotificationsListResponse,
  PaginationParams,
  PlanFeatureMappingItem,
  SchoolSubscriptionItem,
  SearchResultItem,
  SubscriptionPlanItem,
  UpdateNoticePayload,
  UploadFileInput,
} from '../../types/domain';
import { appendFilePart, appendScalarFields, createFormData, MULTIPART_HEADERS } from '../multipart';
import { unwrapPaginated, type UnwrappedPaginated } from '../unwrapPaginated';

export interface ListBugsParams extends PaginationParams {
  status?: BugStatus;
}

export function createCommunicationAndPlatformApis(api: AxiosInstance) {
  return {
    dashboard: {
      getStats: async (): Promise<DashboardStatsResponse> => {
        const res = await api.get<DashboardStatsResponse>('/dashboard/stats');
        return res.data;
      },
      getAccounts: async (): Promise<AccountsDashboardResponse> => {
        const res = await api.get<AccountsDashboardResponse>('/dashboard/accounts');
        return res.data;
      },
    },

    notices: {
      list: async (params?: PaginationParams): Promise<UnwrappedPaginated<NoticeItem>> => {
        const res = await api.get('/notices', { params });
        return unwrapPaginated<NoticeItem>(res);
      },
      create: async (payload: CreateNoticePayload): Promise<NoticeItem> => {
        const res = await api.post<NoticeItem>('/notices', payload);
        return res.data;
      },
      update: async (id: string, payload: UpdateNoticePayload): Promise<NoticeItem> => {
        const res = await api.put<NoticeItem>(`/notices/${id}`, payload);
        return res.data;
      },
      remove: async (id: string): Promise<ApiMessageResponse> => {
        const res = await api.delete<ApiMessageResponse>(`/notices/${id}`);
        return res.data;
      },
    },

    notifications: {
      list: async (params?: { page?: number; limit?: number }): Promise<NotificationsListResponse> => {
        const res = await api.get<NotificationsListResponse>('/notifications', { params });
        return res.data;
      },
      markAsRead: async (ids?: string[]): Promise<{ message: string; count?: number }> => {
        const res = await api.put<{ message: string; count?: number }>(
          '/notifications/read',
          ids && ids.length > 0 ? { ids } : {}
        );
        return res.data;
      },
    },

    search: {
      query: async (q: string): Promise<Record<string, SearchResultItem[]>> => {
        const res = await api.get<Record<string, SearchResultItem[]>>('/search', { params: { q } });
        return res.data;
      },
    },

    bugs: {
      create: async (input: {
        title: string;
        description: string;
        screenshots?: UploadFileInput[];
      }): Promise<{ message: string; bug: BugReportItem }> => {
        const fd = createFormData();
        appendScalarFields(fd, { title: input.title, description: input.description });
        if (input.screenshots) {
          for (const file of input.screenshots.slice(0, 3)) {
            appendFilePart(fd, 'screenshots', file);
          }
        }
        const res = await api.post<{ message: string; bug: BugReportItem }>('/bugs', fd, {
          headers: MULTIPART_HEADERS,
        });
        return res.data;
      },
      list: async (params?: ListBugsParams): Promise<UnwrappedPaginated<BugReportItem>> => {
        const res = await api.get('/bugs', { params });
        return unwrapPaginated<BugReportItem>(res);
      },
      updateStatus: async (
        id: string,
        status: BugStatus
      ): Promise<{ message: string; bug: BugReportItem }> => {
        const res = await api.patch<{ message: string; bug: BugReportItem }>(`/bugs/${id}/status`, {
          status,
        });
        return res.data;
      },
    },

    push: {
      subscribeWeb: async (payload: {
        endpoint: string;
        keys: { p256dh: string; auth: string };
      }): Promise<ApiMessageResponse> => {
        const res = await api.post<ApiMessageResponse>('/push/subscribe', payload);
        return res.data;
      },
      unsubscribeWeb: async (endpoint: string): Promise<ApiMessageResponse> => {
        const res = await api.post<ApiMessageResponse>('/push/unsubscribe', { endpoint });
        return res.data;
      },
      // Proposed in BCR-001 (Phase 5 activation once shipped to main)
      registerDeviceToken: async (payload: {
        token: string;
        platform: 'ANDROID' | 'IOS';
        appVersion?: string;
      }): Promise<ApiMessageResponse> => {
        const res = await api.post<ApiMessageResponse>('/push/device-tokens', payload);
        return res.data;
      },
      unregisterDeviceToken: async (token: string): Promise<ApiMessageResponse> => {
        const res = await api.post<ApiMessageResponse>('/push/device-tokens/unregister', { token });
        return res.data;
      },
    },

    plans: {
      list: async (): Promise<SubscriptionPlanItem[]> => {
        const res = await api.get<SubscriptionPlanItem[]>('/plans');
        return res.data;
      },
      create: async (data: Record<string, unknown>): Promise<SubscriptionPlanItem> => {
        const res = await api.post<SubscriptionPlanItem>('/plans', data);
        return res.data;
      },
      update: async (id: string, data: Record<string, unknown>): Promise<SubscriptionPlanItem> => {
        const res = await api.put<SubscriptionPlanItem>(`/plans/${id}`, data);
        return res.data;
      },
      remove: async (id: string): Promise<ApiMessageResponse> => {
        const res = await api.delete<ApiMessageResponse>(`/plans/${id}`);
        return res.data;
      },
      addPricing: async (planId: string, data: Record<string, unknown>): Promise<unknown> => {
        const res = await api.post(`/plans/${planId}/pricing`, data);
        return res.data;
      },
      updatePricing: async (
        planId: string,
        pricingId: string,
        data: Record<string, unknown>
      ): Promise<unknown> => {
        const res = await api.put(`/plans/${planId}/pricing/${pricingId}`, data);
        return res.data;
      },
      deletePricing: async (planId: string, pricingId: string): Promise<unknown> => {
        const res = await api.delete(`/plans/${planId}/pricing/${pricingId}`);
        return res.data;
      },
    },

    features: {
      list: async (): Promise<FeatureItem[]> => {
        const res = await api.get<FeatureItem[]>('/features');
        return res.data;
      },
      create: async (data: Record<string, unknown>): Promise<FeatureItem> => {
        const res = await api.post<FeatureItem>('/features', data);
        return res.data;
      },
      update: async (id: string, data: Record<string, unknown>): Promise<FeatureItem> => {
        const res = await api.put<FeatureItem>(`/features/${id}`, data);
        return res.data;
      },
      remove: async (id: string): Promise<ApiMessageResponse> => {
        const res = await api.delete<ApiMessageResponse>(`/features/${id}`);
        return res.data;
      },
    },

    planFeatures: {
      listForPlan: async (planId: string): Promise<PlanFeatureMappingItem[]> => {
        const res = await api.get<PlanFeatureMappingItem[]>(`/plan-features/${planId}`);
        return res.data;
      },
      create: async (data: Record<string, unknown>): Promise<PlanFeatureMappingItem> => {
        const res = await api.post<PlanFeatureMappingItem>('/plan-features', data);
        return res.data;
      },
      update: async (id: string, data: Record<string, unknown>): Promise<PlanFeatureMappingItem> => {
        const res = await api.put<PlanFeatureMappingItem>(`/plan-features/${id}`, data);
        return res.data;
      },
      remove: async (id: string): Promise<ApiMessageResponse> => {
        const res = await api.delete<ApiMessageResponse>(`/plan-features/${id}`);
        return res.data;
      },
    },

    diagnostics: {
      getSchoolFeatures: async (schoolId: string): Promise<FeatureDiagnosticsResponse> => {
        const res = await api.get<FeatureDiagnosticsResponse>(`/diagnostics/features/${schoolId}`);
        return res.data;
      },
    },

    subscriptions: {
      getForSchool: async (schoolId: string): Promise<SchoolSubscriptionItem[]> => {
        const res = await api.get<SchoolSubscriptionItem[]>(`/subscriptions/schools/${schoolId}`);
        return res.data;
      },
      assignPlan: async (schoolId: string, data: Record<string, unknown>): Promise<unknown> => {
        const res = await api.post(`/subscriptions/schools/${schoolId}/assign`, data);
        return res.data;
      },
      suspend: async (schoolId: string, data?: Record<string, unknown>): Promise<unknown> => {
        const res = await api.post(`/subscriptions/schools/${schoolId}/suspend`, data);
        return res.data;
      },
      reactivate: async (schoolId: string, data?: Record<string, unknown>): Promise<unknown> => {
        const res = await api.post(`/subscriptions/schools/${schoolId}/reactivate`, data);
        return res.data;
      },
      cancel: async (schoolId: string, data?: Record<string, unknown>): Promise<unknown> => {
        const res = await api.post(`/subscriptions/schools/${schoolId}/cancel`, data);
        return res.data;
      },
      extend: async (schoolId: string, data: Record<string, unknown>): Promise<unknown> => {
        const res = await api.post(`/subscriptions/schools/${schoolId}/extend`, data);
        return res.data;
      },
      getOverrides: async (schoolId: string): Promise<FeatureOverrideItem[]> => {
        const res = await api.get<FeatureOverrideItem[]>(`/subscriptions/overrides/${schoolId}`);
        return res.data;
      },
      createOverride: async (schoolId: string, data: Record<string, unknown>): Promise<unknown> => {
        const res = await api.post(`/subscriptions/overrides/${schoolId}`, data);
        return res.data;
      },
      archiveOverride: async (overrideId: string): Promise<unknown> => {
        const res = await api.put(`/subscriptions/overrides/${overrideId}/archive`);
        return res.data;
      },
      getGlobalFlags: async (): Promise<GlobalFeatureFlagItem[]> => {
        const res = await api.get<GlobalFeatureFlagItem[]>('/subscriptions/global-flags');
        return res.data;
      },
      createGlobalFlag: async (data: Record<string, unknown>): Promise<unknown> => {
        const res = await api.post('/subscriptions/global-flags', data);
        return res.data;
      },
      archiveGlobalFlag: async (flagId: string): Promise<unknown> => {
        const res = await api.put(`/subscriptions/global-flags/${flagId}/archive`);
        return res.data;
      },
    },

    billing: {
      listAllOrders: async (params?: PaginationParams): Promise<UnwrappedPaginated<BillingOrderItem>> => {
        const res = await api.get('/billing/orders', { params });
        return unwrapPaginated<BillingOrderItem>(res);
      },
      listSchoolOrders: async (
        schoolId: string,
        params?: PaginationParams
      ): Promise<UnwrappedPaginated<BillingOrderItem>> => {
        const res = await api.get(`/billing/orders/school/${schoolId}`, { params });
        return unwrapPaginated<BillingOrderItem>(res);
      },
      createOrder: async (data: Record<string, unknown>): Promise<BillingOrderItem> => {
        const res = await api.post<BillingOrderItem>('/billing/orders', data);
        return res.data;
      },
      cancelOrder: async (orderId: string): Promise<unknown> => {
        const res = await api.post(`/billing/orders/${orderId}/cancel`);
        return res.data;
      },
      simulatePayment: async (
        orderId: string,
        result: 'SUCCESS' | 'FAILED' = 'SUCCESS'
      ): Promise<unknown> => {
        const res = await api.post(`/billing/orders/${orderId}/simulate`, { result });
        return res.data;
      },
    },
  };
}
