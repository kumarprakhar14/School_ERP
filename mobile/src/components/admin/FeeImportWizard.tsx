import React, { useMemo, useReducer, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {
  buildFeeResolutionPayload,
  canSubmitFeeResolutions,
  feeImportWizardReducer,
  formatINR,
  INITIAL_FEE_IMPORT_STATE,
  type AuthUser,
  type NativeFilePart,
} from '@schoolchakra/shared';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react-native';
import { Button, Card, Select, Text } from '@/components/primitives';
import { apis } from '@/lib/api';
import { shareCsvText } from '@/lib/csvFiles';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, spacing } from '@/theme/tokens';

export function FeeImportWizard() {
  const theme = useTheme();
  const [state, dispatch] = useReducer(feeImportWizardReducer, INITIAL_FEE_IMPORT_STATE);
  const [file, setFile] = useState<NativeFilePart | null>(null);
  const [matchedRowsCount, setMatchedRowsCount] = useState<number>(0);
  const [allStudents, setAllStudents] = useState<AuthUser[]>([]);

  const studentOptions = useMemo(
    () =>
      allStudents.map((s) => {
        const sp = s.studentProfile as
          | { section?: { class?: { name?: string }; name?: string } }
          | null
          | undefined;
        const cls = sp?.section?.class?.name || '';
        const sec = sp?.section?.name || '';
        return {
          label: `${s.name} (${s.erpId})`,
          value: s.id,
          subtitle: cls ? `Class ${cls}${sec ? ` - ${sec}` : ''}` : undefined,
        };
      }),
    [allStudents]
  );

  const pickFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        multiple: false,
        type: [
          'text/csv',
          'text/comma-separated-values',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ],
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      setFile({
        uri: asset.uri,
        name: asset.name || 'fees.xlsx',
        type:
          asset.mimeType ||
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
    } catch {
      triggerToast('Could not open file picker', 'error');
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const csv = await apis.imports.getTemplateText('fees');
      await shareCsvText('fees_template.csv', csv);
    } catch {
      triggerToast('Failed to download template', 'error');
    }
  };

  const loadPreview = async (jobId: string) => {
    dispatch({ type: 'START_PROCESSING' });
    try {
      const preview = await apis.imports.previewFees(jobId);
      dispatch({ type: 'READY_PREVIEW', jobId, previewData: preview });
    } catch {
      dispatch({ type: 'FAIL', message: 'Failed to generate preview' });
      triggerToast('Failed to generate preview', 'error');
    }
  };

  const handleUploadAndValidate = async () => {
    if (!file) {
      triggerToast('Please select a file', 'error');
      return;
    }

    dispatch({ type: 'START_PROCESSING' });
    try {
      const uploadRes = await apis.imports.uploadFees(file);
      const newJobId = uploadRes.jobId;
      await apis.imports.validateFees(newJobId);
      await apis.imports.matchFees(newJobId);
      const reconcileRes = await apis.imports.reconcileFeeMatching(newJobId);
      setMatchedRowsCount(reconcileRes.matchedRows ?? 0);

      if (reconcileRes.status === 'AWAITING_RESOLUTION') {
        const [ambRows, stuRes] = await Promise.all([
          apis.imports.getAmbiguousRows(newJobId),
          apis.users.list({ role: 'STUDENT' }),
        ]);
        setAllStudents(stuRes.data ?? []);
        dispatch({
          type: 'REQUIRE_RESOLUTION',
          jobId: newJobId,
          ambiguousRows: ambRows ?? [],
        });
      } else {
        await loadPreview(newJobId);
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data
          ?.message ||
        (err as { message?: string })?.message ||
        'Validation failed';
      dispatch({ type: 'FAIL', message: msg, clearJob: true });
      triggerToast(msg, 'error');
    }
  };

  const handleSubmitResolutions = async () => {
    if (!state.jobId) return;
    if (!canSubmitFeeResolutions(state.ambiguousRows, state.resolutions)) {
      triggerToast('Please map all ambiguous rows before proceeding', 'error');
      return;
    }

    dispatch({ type: 'START_PROCESSING' });
    try {
      const payload = buildFeeResolutionPayload(state.resolutions);
      const res = await apis.imports.resolveAmbiguousRows(state.jobId, payload);
      if (res.status === 'READY_FOR_PREVIEW') {
        await loadPreview(state.jobId);
      } else {
        dispatch({ type: 'FAIL', message: 'Failed to fully resolve. Please check again.' });
        triggerToast('Failed to fully resolve. Please check again.', 'error');
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Error resolving ambiguity';
      dispatch({ type: 'FAIL', message: msg });
      triggerToast(msg, 'error');
    }
  };

  const handleConfirmImport = async () => {
    if (!state.jobId) return;
    dispatch({ type: 'START_PROCESSING' });
    try {
      const res = await apis.imports.confirmFees(state.jobId);
      triggerToast(res.message || 'Fee import completed', 'success');
      dispatch({ type: 'CONFIRM_SUCCESS' });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to confirm import';
      dispatch({ type: 'FAIL', message: msg });
      triggerToast(msg, 'error');
    }
  };

  return (
    <Card>
      <View style={styles.wizardHeader}>
        <View style={{ flex: 1 }}>
          <Text variant="h3">Fee Import Wizard</Text>
          <Text variant="caption" color={theme.semantic.textMuted}>
            Multi-stage onboarding to ensure 100% financial correctness
          </Text>
        </View>
        {state.currentStep === 1 ? (
          <Button
            title="Template"
            size="sm"
            variant="outline"
            leftIcon={<Download size={14} color={theme.blue[700]} />}
            onPress={handleDownloadTemplate}
          />
        ) : null}
      </View>

      {/* Step 1: Upload */}
      {state.currentStep === 1 ? (
        <View style={{ gap: theme.spacing[3.5], marginTop: theme.spacing[4] }}>
          <Pressable
            onPress={pickFile}
            style={[
              styles.dropzone,
              {
                borderColor: file ? theme.blue[400] : theme.semantic.border,
                backgroundColor: file ? theme.blue[50] : theme.semantic.surfaceSubtle,
              },
            ]}
          >
            <View
              style={[
                styles.dropIcon,
                { backgroundColor: file ? theme.blue[100] : theme.semantic.surfaceMuted },
              ]}
            >
              {file ? (
                <FileSpreadsheet size={28} color={theme.blue[600]} />
              ) : (
                <Upload size={28} color={theme.semantic.textSubtle} />
              )}
            </View>
            <Text variant="body" weight="bold" align="center" style={{ marginTop: theme.spacing[2.5] }}>
              {file ? file.name : 'Tap to choose spreadsheet'}
            </Text>
            <Text variant="caption" color={theme.semantic.textMuted} align="center" style={{ marginTop: theme.spacing[0.5] }}>
              {file ? 'Ready to validate & match' : 'Supports .xlsx, .xls, or .csv'}
            </Text>
          </Pressable>

          <Button
            title={state.isProcessing ? 'Processing...' : 'Upload & Validate'}
            loading={state.isProcessing}
            disabled={!file || state.isProcessing}
            onPress={handleUploadAndValidate}
            fullWidth
          />
        </View>
      ) : null}

      {/* Step 2: Ambiguity Resolution */}
      {state.currentStep === 2 ? (
        <View style={{ gap: theme.spacing[3.5], marginTop: theme.spacing[4] }}>
          <View
            style={[
              styles.amberBox,
              { backgroundColor: theme.colors.amber[50], borderColor: theme.colors.amber[200] },
            ]}
          >
            <AlertCircle size={18} color={theme.colors.amber[700]} style={{ marginTop: theme.spacing[0.5] }} />
            <View style={{ flex: 1, marginLeft: theme.spacing[2.5] }}>
              <Text variant="bodySmall" weight="bold" color={theme.colors.amber[800]}>
                Manual Mapping Required
              </Text>
              <Text variant="caption" color={theme.colors.amber[800]} style={{ marginTop: theme.spacing[0.5] }}>
                Matched {matchedRowsCount} rows automatically, but {state.ambiguousRows.length} rows
                need student selection.
              </Text>
            </View>
          </View>

          <View style={{ gap: theme.spacing[3] }}>
            {state.ambiguousRows.map((row) => (
              <View
                key={row.rowNumber}
                style={[
                  styles.ambRowCard,
                  { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border },
                ]}
              >
                <Text variant="caption" weight="bold" color={theme.semantic.textMuted}>
                  ROW #{row.rowNumber}
                </Text>
                <Text variant="bodySmall" weight="bold" style={{ marginTop: theme.spacing[0.5] }}>
                  {row.studentName || 'No Name'}
                </Text>
                <Text variant="caption" color={theme.semantic.textMuted} style={{ marginBottom: theme.spacing[2] }}>
                  ERP: {row.erpId || '-'} | Class: {row.className || ''} {row.section || ''}
                </Text>
                <Select
                  placeholder="Select Student..."
                  searchable
                  value={state.resolutions[row.rowNumber] || ''}
                  options={studentOptions}
                  onChange={(studentId) =>
                    dispatch({
                      type: 'SET_RESOLUTION',
                      rowNumber: row.rowNumber,
                      studentId,
                    })
                  }
                />
              </View>
            ))}
          </View>

          <Button
            title={state.isProcessing ? 'Resolving...' : 'Confirm Mapping & Preview'}
            loading={state.isProcessing}
            disabled={
              state.isProcessing ||
              !canSubmitFeeResolutions(state.ambiguousRows, state.resolutions)
            }
            onPress={handleSubmitResolutions}
            fullWidth
          />
        </View>
      ) : null}

      {/* Step 3: Reconciliation Preview */}
      {state.currentStep === 3 && state.previewData ? (
        <View style={{ gap: theme.spacing[3.5], marginTop: theme.spacing[4] }}>
          <Text variant="body" weight="bold">Financial Reconciliation Preview</Text>

          <View style={{ gap: theme.spacing[2.5] }}>
            <View style={[styles.previewStat, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
              <Text variant="caption" weight="bold" color={theme.semantic.textMuted}>Total Fee Invoices</Text>
              <Text variant="h2" style={{ marginTop: theme.spacing[1] }}>
                {formatINR(state.previewData.totalInvoiceAmount ?? 0, { fromPaise: true, decimals: 0 })}
              </Text>
              <Text variant="caption" color={theme.semantic.textSubtle} style={{ marginTop: theme.spacing[0.5] }}>
                {state.previewData.invoiceCount ?? 0} invoices to generate
              </Text>
            </View>

            <View style={[styles.previewStat, { backgroundColor: theme.colors.emerald[50], borderColor: theme.colors.emerald[100] }]}>
              <Text variant="caption" weight="bold" color={theme.colors.emerald[700]}>Total Paid</Text>
              <Text variant="h2" color={theme.colors.emerald[700]} style={{ marginTop: theme.spacing[1] }}>
                {formatINR(state.previewData.totalPaymentAmount ?? 0, { fromPaise: true, decimals: 0 })}
              </Text>
              <Text variant="caption" color={theme.colors.emerald[600]} style={{ marginTop: theme.spacing[0.5] }}>
                {state.previewData.paymentCount ?? 0} payments recorded
              </Text>
            </View>

            <View style={[styles.previewStat, { backgroundColor: theme.colors.amber[50], borderColor: theme.colors.amber[100] }]}>
              <Text variant="caption" weight="bold" color={theme.colors.amber[700]}>Outstanding Balance</Text>
              <Text variant="h2" color={theme.colors.amber[700]} style={{ marginTop: theme.spacing[1] }}>
                {formatINR(state.previewData.outstanding ?? 0, { fromPaise: true, decimals: 0 })}
              </Text>
              <Text variant="caption" color={theme.colors.amber[700]} style={{ marginTop: theme.spacing[0.5] }}>
                To be collected
              </Text>
            </View>
          </View>

          <Button
            title={state.isProcessing ? 'Committing...' : 'Confirm & Import Data'}
            loading={state.isProcessing}
            disabled={state.isProcessing}
            onPress={handleConfirmImport}
            style={{ backgroundColor: theme.colors.indigo[600] }}
            fullWidth
          />
        </View>
      ) : null}

      {/* Step 4: Completed */}
      {state.currentStep === 4 ? (
        <View style={styles.completedWrap}>
          <View style={[styles.doneCircle, { backgroundColor: theme.colors.emerald[100] }]}>
            <CheckCircle2 size={36} color={theme.colors.emerald[600]} />
          </View>
          <Text variant="h2" align="center" style={{ marginTop: theme.spacing[3.5] }}>
            Import Successful!
          </Text>
          <Text variant="bodySmall" color={theme.semantic.textMuted} align="center" style={{ marginTop: theme.spacing[1.5], marginBottom: theme.spacing[4.5] }}>
            All fee records and payments have been permanently saved to the database.
          </Text>
          <Button
            title="Import Another File"
            variant="secondary"
            onPress={() => {
              setFile(null);
              setAllStudents([]);
              setMatchedRowsCount(0);
              dispatch({ type: 'RESET' });
            }}
          />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  wizardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing[2.5],
  },
  dropzone: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: radii.xl,
    padding: spacing[6],
    alignItems: 'center',
  },
  dropIcon: {
    width: spacing[14],
    height: spacing[14],
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amberBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  ambRowCard: {
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  previewStat: {
    padding: spacing[4],
    borderRadius: radii.xl,
    borderWidth: 1,
    alignItems: 'center',
  },
  completedWrap: {
    alignItems: 'center',
    paddingVertical: spacing[6],
  },
  doneCircle: {
    width: 68,
    height: 68,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
