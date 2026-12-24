import { describe, expect, it } from 'vitest';
import {
  INITIAL_FEE_IMPORT_STATE,
  buildFeeResolutionPayload,
  canSubmitFeeResolutions,
  feeImportWizardReducer,
} from '../src/helpers/feeImport';
import { calculateInvoiceBalance } from '../src/helpers/fees';

describe('fee import wizard state machine', () => {
  it('transitions upload -> resolve -> preview -> confirm cleanly', () => {
    let state = feeImportWizardReducer(INITIAL_FEE_IMPORT_STATE, { type: 'START_PROCESSING' });
    expect(state.isProcessing).toBe(true);

    const rows = [{ rowNumber: 4 }, { rowNumber: 9 }];
    state = feeImportWizardReducer(state, {
      type: 'REQUIRE_RESOLUTION',
      jobId: 'job-1',
      ambiguousRows: rows,
    });
    expect(state.currentStep).toBe(2);
    expect(canSubmitFeeResolutions(rows, state.resolutions)).toBe(false);

    state = feeImportWizardReducer(state, { type: 'SET_RESOLUTION', rowNumber: 4, studentId: 'stu-4' });
    expect(canSubmitFeeResolutions(rows, state.resolutions)).toBe(false);

    state = feeImportWizardReducer(state, { type: 'SET_RESOLUTION', rowNumber: 9, studentId: 'stu-9' });
    expect(canSubmitFeeResolutions(rows, state.resolutions)).toBe(true);
    expect(buildFeeResolutionPayload(state.resolutions)).toEqual([
      { rowNumber: 4, resolvedStudentId: 'stu-4' },
      { rowNumber: 9, resolvedStudentId: 'stu-9' },
    ]);

    state = feeImportWizardReducer(state, {
      type: 'READY_PREVIEW',
      jobId: 'job-1',
      previewData: { totalInvoices: 2, totalAmount: 100000 },
    });
    expect(state.currentStep).toBe(3);

    state = feeImportWizardReducer(state, { type: 'CONFIRM_SUCCESS' });
    expect(state.currentStep).toBe(4);
  });

  it('handles failure and reset', () => {
    const failed = feeImportWizardReducer(
      { ...INITIAL_FEE_IMPORT_STATE, jobId: 'job-2', isProcessing: true },
      { type: 'FAIL', message: 'Invalid CSV', clearJob: true }
    );
    expect(failed.isProcessing).toBe(false);
    expect(failed.jobId).toBeNull();
    expect(failed.error).toBe('Invalid CSV');

    expect(feeImportWizardReducer(failed, { type: 'RESET' })).toEqual(INITIAL_FEE_IMPORT_STATE);
  });
});

describe('fee invoice balance calculation (paise)', () => {
  it('sums only SUCCESS payments and clamps balance at zero', () => {
    const balance = calculateInvoiceBalance({
      totalAmount: 150000, // ₹1,500.00
      payments: [
        { id: 'p1', invoiceId: 'i1', amount: 50000, status: 'SUCCESS', paidAt: '2026-12-01' },
        { id: 'p2', invoiceId: 'i1', amount: 50000, status: 'PENDING_VERIFICATION', paidAt: '2026-12-02' },
        { id: 'p3', invoiceId: 'i1', amount: 25000, status: 'REJECTED', paidAt: '2026-12-03' },
      ],
    });

    expect(balance).toEqual({
      totalPaise: 150000,
      paidPaise: 50000,
      duePaise: 100000,
      isFullyPaid: false,
    });
  });

  it('uses paidAmount fallback when payments array is absent', () => {
    expect(calculateInvoiceBalance({ totalAmount: 200000, paidAmount: 200000 })).toEqual({
      totalPaise: 200000,
      paidPaise: 200000,
      duePaise: 0,
      isFullyPaid: true,
    });
  });
});
