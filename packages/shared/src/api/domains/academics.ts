import type { AxiosInstance } from 'axios';
import type { AuthUser } from '../../types/auth';
import type {
  ApiMessageResponse,
  AssignmentItem,
  AssignmentSubmissionItem,
  AttendanceRecordItem,
  AttendanceSectionDatePayload,
  ClassSummary,
  CreateAssignmentPayload,
  DayOfWeek,
  PaginationParams,
  PeriodItem,
  SaveAttendancePayload,
  SectionSummary,
  SubjectItem,
  TimeTableEntryItem,
  UploadFileInput,
} from '../../types/domain';
import { appendFilePart, appendScalarFields, createFormData, MULTIPART_HEADERS } from '../multipart';
import { unwrapPaginated, type UnwrappedPaginated } from '../unwrapPaginated';

export interface AttendanceListParams extends PaginationParams {
  sectionId?: string;
  date?: string;
}

export interface TimeTableFilterParams {
  classId?: string;
  sectionId?: string;
  teacherId?: string;
}

export function createAcademicApis(api: AxiosInstance) {
  return {
    classes: {
      list: async (): Promise<ClassSummary[]> => {
        const res = await api.get<ClassSummary[]>('/classes');
        return unwrapPaginated<ClassSummary>(res).data;
      },
      getSectionStudents: async (
        sectionId: string,
        params?: PaginationParams
      ): Promise<UnwrappedPaginated<{ id: string; userId: string; user?: AuthUser }>> => {
        const res = await api.get(`/classes/sections/${sectionId}/students`, { params });
        return unwrapPaginated(res);
      },
      getClassStudents: async (
        classId: string,
        params?: PaginationParams
      ): Promise<UnwrappedPaginated<{ id: string; userId: string; user?: AuthUser }>> => {
        const res = await api.get(`/classes/${classId}/students`, { params });
        return unwrapPaginated(res);
      },
      createClass: async (name: string): Promise<ClassSummary> => {
        const res = await api.post<ClassSummary>('/classes', { name });
        return res.data;
      },
      createSection: async (classId: string, name: string): Promise<SectionSummary> => {
        const res = await api.post<SectionSummary>(`/classes/${classId}/sections`, { name });
        return res.data;
      },
      updateClass: async (classId: string, name: string): Promise<ClassSummary> => {
        const res = await api.put<ClassSummary>(`/classes/${classId}`, { name });
        return res.data;
      },
      updateSection: async (sectionId: string, name: string): Promise<SectionSummary> => {
        const res = await api.put<SectionSummary>(`/classes/sections/${sectionId}`, { name });
        return res.data;
      },
      deleteSection: async (sectionId: string): Promise<ApiMessageResponse> => {
        const res = await api.delete<ApiMessageResponse>(`/classes/sections/${sectionId}`);
        return res.data;
      },
    },

    attendance: {
      list: async (params?: AttendanceListParams): Promise<UnwrappedPaginated<AttendanceRecordItem>> => {
        const res = await api.get('/attendance', { params });
        return unwrapPaginated<AttendanceRecordItem>(res);
      },
      saveDraft: async (payload: SaveAttendancePayload): Promise<unknown> => {
        const res = await api.post('/attendance', payload);
        return res.data;
      },
      lock: async (payload: AttendanceSectionDatePayload): Promise<unknown> => {
        const res = await api.put('/attendance/lock', payload);
        return res.data;
      },
      unlock: async (payload: AttendanceSectionDatePayload): Promise<unknown> => {
        const res = await api.put('/attendance/unlock', payload);
        return res.data;
      },
      finalizeSave: async (payload: AttendanceSectionDatePayload): Promise<unknown> => {
        const res = await api.put('/attendance/save', payload);
        return res.data;
      },
    },

    assignments: {
      list: async (params?: PaginationParams): Promise<UnwrappedPaginated<AssignmentItem>> => {
        const res = await api.get('/assignments', { params });
        return unwrapPaginated<AssignmentItem>(res);
      },
      getSubmissions: async (
        assignmentId: string,
        params?: PaginationParams
      ): Promise<UnwrappedPaginated<AssignmentSubmissionItem>> => {
        const res = await api.get(`/assignments/${assignmentId}/submissions`, { params });
        return unwrapPaginated<AssignmentSubmissionItem>(res);
      },
      create: async (payload: CreateAssignmentPayload): Promise<AssignmentItem> => {
        const { file, ...rest } = payload;
        const fd = createFormData();
        appendScalarFields(fd, rest);
        appendFilePart(fd, 'file', file);
        const res = await api.post<AssignmentItem>('/assignments', fd, { headers: MULTIPART_HEADERS });
        return res.data;
      },
      submit: async (
        assignmentId: string,
        input: { file?: UploadFileInput | null; fileUrl?: string }
      ): Promise<AssignmentSubmissionItem> => {
        if (input.file) {
          const fd = createFormData();
          if (input.fileUrl) fd.append('fileUrl', input.fileUrl);
          appendFilePart(fd, 'file', input.file);
          const res = await api.post<AssignmentSubmissionItem>(
            `/assignments/${assignmentId}/submit`,
            fd,
            { headers: MULTIPART_HEADERS }
          );
          return res.data;
        }
        const res = await api.post<AssignmentSubmissionItem>(`/assignments/${assignmentId}/submit`, {
          fileUrl: input.fileUrl,
        });
        return res.data;
      },
    },

    timetable: {
      getSubjects: async (): Promise<SubjectItem[]> => {
        const res = await api.get<SubjectItem[]>('/timetable/subjects');
        return res.data;
      },
      createSubject: async (payload: { name: string; code?: string }): Promise<SubjectItem> => {
        const res = await api.post<SubjectItem>('/timetable/subjects', payload);
        return res.data;
      },
      deleteSubject: async (id: string): Promise<ApiMessageResponse> => {
        const res = await api.delete<ApiMessageResponse>(`/timetable/subjects/${id}`);
        return res.data;
      },
      getPeriods: async (): Promise<PeriodItem[]> => {
        const res = await api.get<PeriodItem[]>('/timetable/periods');
        return res.data;
      },
      createPeriod: async (payload: {
        name: string;
        startTime: string;
        endTime: string;
      }): Promise<PeriodItem> => {
        const res = await api.post<PeriodItem>('/timetable/periods', payload);
        return res.data;
      },
      updatePeriod: async (
        id: string,
        payload: { name?: string; startTime?: string; endTime?: string }
      ): Promise<PeriodItem> => {
        const res = await api.put<PeriodItem>(`/timetable/periods/${id}`, payload);
        return res.data;
      },
      deletePeriod: async (id: string): Promise<ApiMessageResponse> => {
        const res = await api.delete<ApiMessageResponse>(`/timetable/periods/${id}`);
        return res.data;
      },
      list: async (params?: TimeTableFilterParams): Promise<TimeTableEntryItem[]> => {
        const res = await api.get<TimeTableEntryItem[]>('/timetable', { params });
        return res.data;
      },
      createEntry: async (payload: {
        classId: string;
        sectionId: string;
        subjectId: string;
        teacherId: string;
        periodId: string;
        dayOfWeek: DayOfWeek;
      }): Promise<TimeTableEntryItem> => {
        const res = await api.post<TimeTableEntryItem>('/timetable', payload);
        return res.data;
      },
      deleteEntry: async (id: string): Promise<ApiMessageResponse> => {
        const res = await api.delete<ApiMessageResponse>(`/timetable/${id}`);
        return res.data;
      },
    },
  };
}
