import type { FeeImportAmbiguousRow, FeeImportPreviewSummary } from '../types/domain';

export type FeeImportWizardStep = 1 | 2 | 3 | 4;

export interface FeeImportWizardState {
  currentStep: FeeImportWizardStep;
  jobId: string | null;
  isProcessing: boolean;
  ambiguousRows: FeeImportAmbiguousRow[];
  resolutions: Record<number, string>; // rowNumber -> studentId
  previewData: FeeImportPreviewSummary | null;
  error: string | null;
}

export type FeeImportWizardEvent =
  | { type: 'START_PROCESSING' }
  | { type: 'REQUIRE_RESOLUTION'; jobId: string; ambiguousRows: FeeImportAmbiguousRow[] }
  | { type: 'SET_RESOLUTION'; rowNumber: number; studentId: string }
  | { type: 'READY_PREVIEW'; jobId: string; previewData: FeeImportPreviewSummary }
  | { type: 'CONFIRM_SUCCESS' }
  | { type: 'FAIL'; message: string; clearJob?: boolean }
  | { type: 'RESET' };

export const INITIAL_FEE_IMPORT_STATE: FeeImportWizardState = {
  currentStep: 1,
  jobId: null,
  isProcessing: false,
  ambiguousRows: [],
  resolutions: {},
  previewData: null,
  error: null,
};

export function canSubmitFeeResolutions(
  ambiguousRows: readonly FeeImportAmbiguousRow[],
  resolutions: Record<number, string>
): boolean {
  if (ambiguousRows.length === 0) return true;
  return ambiguousRows.every((row) => Boolean(resolutions[row.rowNumber]));
}

export function buildFeeResolutionPayload(
  resolutions: Record<number, string>
): Array<{ rowNumber: number; resolvedStudentId: string }> {
  return Object.entries(resolutions)
    .filter(([, studentId]) => Boolean(studentId))
    .map(([rowNumber, resolvedStudentId]) => ({
      rowNumber: Number.parseInt(rowNumber, 10),
      resolvedStudentId,
    }));
}

export function feeImportWizardReducer(
  state: FeeImportWizardState,
  event: FeeImportWizardEvent
): FeeImportWizardState {
  switch (event.type) {
    case 'START_PROCESSING':
      return { ...state, isProcessing: true, error: null };
    case 'REQUIRE_RESOLUTION':
      return {
        ...state,
        currentStep: 2,
        jobId: event.jobId,
        ambiguousRows: event.ambiguousRows,
        resolutions: {},
        isProcessing: false,
        error: null,
      };
    case 'SET_RESOLUTION':
      return {
        ...state,
        resolutions: {
          ...state.resolutions,
          [event.rowNumber]: event.studentId,
        },
        error: null,
      };
    case 'READY_PREVIEW':
      return {
        ...state,
        currentStep: 3,
        jobId: event.jobId,
        previewData: event.previewData,
        isProcessing: false,
        error: null,
      };
    case 'CONFIRM_SUCCESS':
      return {
        ...state,
        currentStep: 4,
        isProcessing: false,
        error: null,
      };
    case 'FAIL':
      return {
        ...state,
        isProcessing: false,
        error: event.message,
        ...(event.clearJob ? { jobId: null } : {}),
      };
    case 'RESET':
      return INITIAL_FEE_IMPORT_STATE;
    default:
      return state;
  }
}
