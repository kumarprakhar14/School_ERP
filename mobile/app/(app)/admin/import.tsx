import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import type { NativeFilePart } from '@schoolchakra/shared';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react-native';
import { Button, Card, Text } from '@/components/primitives';
import { FeeImportWizard } from '@/components/admin/FeeImportWizard';
import { apis } from '@/lib/api';
import { shareCsvText } from '@/lib/csvFiles';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, semanticColors, spacing } from '@/theme/tokens';

type ImportTab = 'students' | 'teachers' | 'fees';

const TABS: { id: ImportTab; label: string; desc: string }[] = [
  {
    id: 'students',
    label: 'Students',
    desc: 'Import student records and map them to classes/sections.',
  },
  {
    id: 'teachers',
    label: 'Teachers',
    desc: 'Import teacher records and assign them to sections.',
  },
  {
    id: 'fees',
    label: 'Fee Records',
    desc: 'Import historical or current fee records for students.',
  },
];

interface SimpleImportResult {
  success: boolean;
  message?: string;
  count?: number;
  csvString?: string;
  duration: string;
}

export default function BulkImportScreen() {
  const theme = useTheme();
  const [activeTab, setActiveTab] = useState<ImportTab>('students');
  const [file, setFile] = useState<(NativeFilePart & { size?: number }) | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [result, setResult] = useState<SimpleImportResult | null>(null);

  const activeMeta = TABS.find((t) => t.id === activeTab)!;

  const handlePickFile = async () => {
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
        name: asset.name || `${activeTab}.xlsx`,
        type:
          asset.mimeType ||
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        size: asset.size,
      });
      setResult(null);
    } catch {
      triggerToast('Could not open file picker', 'error');
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const csv = await apis.imports.getTemplateText(activeTab);
      await shareCsvText(`${activeTab}_template.csv`, csv);
    } catch {
      triggerToast('Failed to download template', 'error');
    }
  };

  const handleUpload = async () => {
    if (!file) {
      triggerToast('Please select a file first.', 'error');
      return;
    }

    setIsUploading(true);
    setResult(null);
    const startTime = Date.now();

    try {
      const res =
        activeTab === 'students'
          ? await apis.imports.uploadStudents(file)
          : await apis.imports.uploadTeachers(file);
      const duration = ((Date.now() - startTime) / 1000).toFixed(1);
      setResult({
        success: true,
        message: res.message,
        count: res.count,
        duration,
      });
      triggerToast(res.message, 'success');
      setFile(null);
    } catch (err: unknown) {
      const duration = ((Date.now() - startTime) / 1000).toFixed(1);
      const resp = (err as { response?: { status?: number; data?: unknown } })?.response;
      if (resp?.status === 400 && typeof resp.data === 'string') {
        setResult({
          success: false,
          csvString: resp.data,
          duration,
        });
        triggerToast('Validation failed. Please review the error report.', 'error');
      } else {
        triggerToast('An unexpected error occurred during import.', 'error');
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleShareErrorCsv = async () => {
    if (!result?.csvString) return;
    try {
      await shareCsvText(`${activeTab}_import_errors.csv`, result.csvString);
    } catch {
      triggerToast('Failed to export error report', 'error');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <View style={styles.headerRow}>
        <View style={[styles.headerIcon, { backgroundColor: theme.blue[100], borderColor: theme.blue[200] }]}>
          <FileSpreadsheet size={20} color={theme.blue[600]} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="h2">Bulk Data Import</Text>
          <Text variant="caption" color={theme.semantic.textMuted}>
            Onboard Excel (.xlsx) or CSV files following exact templates
          </Text>
        </View>
      </View>

      {/* Tabs */}
      <View style={[styles.tabsWrap, { backgroundColor: theme.semantic.surfaceMuted }]}>
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => {
                setActiveTab(tab.id);
                setFile(null);
                setResult(null);
              }}
              style={[styles.tabPill, active && styles.tabPillActive]}
            >
              <Text
                variant="caption"
                weight="bold"
                color={active ? theme.blue[700] : theme.semantic.textMuted}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {activeTab === 'fees' ? (
        <FeeImportWizard />
      ) : (
        <Card>
          <View style={styles.sectionHeader}>
            <View style={{ flex: 1 }}>
              <Text variant="h3">Import {activeMeta.label}</Text>
              <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[0.5] }}>
                {activeMeta.desc}
              </Text>
            </View>
            <Button
              title="Template"
              size="sm"
              variant="outline"
              leftIcon={<Download size={14} color={theme.blue[700]} />}
              onPress={handleDownloadTemplate}
            />
          </View>

          <Pressable
            onPress={handlePickFile}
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
              {file ? file.name : 'Tap to select file'}
            </Text>
            <Text variant="caption" color={theme.semantic.textMuted} align="center" style={{ marginTop: theme.spacing[0.5] }}>
              {file
                ? `${file.size ? `${(file.size / 1024).toFixed(1)} KB • ` : ''}Ready to upload`
                : 'Supports single .xlsx, .xls, or .csv upload'}
            </Text>
          </Pressable>

          <Button
            title={isUploading ? 'Processing Import...' : 'Start Import'}
            loading={isUploading}
            disabled={!file || isUploading}
            leftIcon={<Upload size={16} color={theme.colors.white} />}
            onPress={handleUpload}
            style={{ marginTop: theme.spacing[3.5] }}
            fullWidth
          />

          {result ? (
            <View
              style={[
                styles.resultBox,
                {
                  backgroundColor: result.success
                    ? theme.colors.emerald[50]
                    : theme.colors.red[50],
                  borderColor: result.success
                    ? theme.colors.emerald[200]
                    : theme.colors.red[200],
                },
              ]}
            >
              <View style={styles.resultTop}>
                {result.success ? (
                  <CheckCircle2 size={20} color={theme.colors.emerald[600]} />
                ) : (
                  <AlertCircle size={20} color={theme.colors.red[600]} />
                )}
                <Text
                  variant="bodySmall"
                  weight="bold"
                  color={result.success ? theme.colors.emerald[700] : theme.colors.red[700]}
                  style={{ marginLeft: theme.spacing[2], flex: 1 }}
                >
                  {result.success
                    ? 'Import Successful'
                    : 'Import Failed: Validation Errors Found'}
                </Text>
              </View>

              {result.success ? (
                <View style={{ marginTop: theme.spacing[2.5], gap: theme.spacing[2.5] }}>
                  <Text variant="caption" color={theme.colors.emerald[700]}>
                    {result.message}. All records were saved safely.
                  </Text>
                  <View style={styles.statsRow}>
                    <View style={[styles.statPill, { borderColor: theme.colors.emerald[200] }]}>
                      <Text variant="caption" weight="bold" color={theme.colors.emerald[600]}>
                        RECORDS IMPORTED
                      </Text>
                      <Text variant="h2" color={theme.colors.emerald[700]}>
                        {result.count ?? 0}
                      </Text>
                    </View>
                    <View style={[styles.statPill, { borderColor: theme.colors.emerald[200] }]}>
                      <Text variant="caption" weight="bold" color={theme.colors.emerald[600]}>
                        TIME TAKEN
                      </Text>
                      <Text variant="h2" color={theme.colors.emerald[700]}>
                        {result.duration}s
                      </Text>
                    </View>
                  </View>
                </View>
              ) : (
                <View style={{ marginTop: theme.spacing[2.5], gap: theme.spacing[2.5] }}>
                  <Text variant="caption" color={theme.colors.red[700]}>
                    The entire import transaction was rolled back to prevent partial data
                    corruption. Share or open the error report CSV, fix the issues, and retry.
                  </Text>
                  <Button
                    title="Share Error Report (CSV)"
                    size="sm"
                    variant="secondary"
                    leftIcon={<Download size={14} color={theme.colors.red[700]} />}
                    onPress={handleShareErrorCsv}
                  />
                </View>
              )}
            </View>
          ) : null}
        </Card>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: spacing[7],
    gap: spacing[4],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
  },
  headerIcon: {
    width: spacing[10],
    height: spacing[10],
    borderRadius: radii.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsWrap: {
    flexDirection: 'row',
    padding: spacing[1],
    borderRadius: radii.lg,
    gap: spacing[1],
  },
  tabPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing[2],
    borderRadius: radii.md,
  },
  tabPillActive: {
    backgroundColor: semanticColors.surface,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing[2.5],
    marginBottom: spacing[4],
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
  resultBox: {
    marginTop: spacing[4],
    padding: spacing[3.5],
    borderRadius: radii.xl,
    borderWidth: 1,
  },
  resultTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing[2.5],
  },
  statPill: {
    flex: 1,
    backgroundColor: semanticColors.surface,
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
});
