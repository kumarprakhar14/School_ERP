import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { ReportFilterParams } from '@schoolchakra/shared';
import { AlertTriangle, Calendar, DollarSign } from 'lucide-react-native';
import { Card, Text } from '@/components/primitives';
import { AttendanceReportTab } from '@/components/reports/AttendanceReportTab';
import { FeeReportTab } from '@/components/reports/FeeReportTab';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { SegmentedTabs, type SegmentedTabItem } from '@/components/ui/SegmentedTabs';
import { useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, screenLayout, spacing } from '@/theme/tokens';

export default function ReportsScreen() {
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);
  const [tabOverride, setTabOverride] = useState<'attendance' | 'fees' | null>(null);
  const [filters, setFilters] = useState<ReportFilterParams>({ preset: 'This Month' });
  const [loading, setLoading] = useState(false);

  const handleError = useCallback((error: unknown) => {
    const msg =
      (error as { response?: { data?: { message?: string } } })?.response?.data?.message ||
      'Failed to fetch report data.';
    triggerToast(msg, 'error');
  }, []);

  if (!user || (user.role !== 'ADMIN' && user.role !== 'ACCOUNTS')) {
    return (
      <View style={screenLayout.contentPadding}>
        <Card style={styles.deniedCard}>
          <View style={[styles.deniedCircle, { backgroundColor: theme.colors.red[50] }]}>
            <AlertTriangle size={28} color={theme.colors.red[500]} />
          </View>
          <Text variant="h3" align="center" style={{ marginTop: theme.spacing[3] }}>
            Access Denied
          </Text>
          <Text variant="bodySmall" color={theme.semantic.textMuted} align="center" style={{ marginTop: theme.spacing[1.5] }}>
            You do not have permission to view reports.
          </Text>
        </Card>
      </View>
    );
  }

  const activeTab =
    user.role === 'ACCOUNTS' ? 'fees' : (tabOverride ?? 'attendance');

  const reportTabs: SegmentedTabItem<'attendance' | 'fees'>[] = [
    ...(user.role === 'ADMIN'
      ? [{ value: 'attendance' as const, label: 'Attendance Insights', icon: Calendar }]
      : []),
    { value: 'fees' as const, label: 'Fee Insights', icon: DollarSign },
  ];

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <PageHeader
        title="Reports & Insights"
        subtitle="Analyze attendance trends, collection efficiency, and defaulters across classes."
      />

      {reportTabs.length > 0 ? (
        <SegmentedTabs
          tabs={reportTabs}
          value={activeTab}
          onChange={setTabOverride}
          fullWidth={reportTabs.length === 2}
        />
      ) : null}

      <ReportFilterBar onFilterChange={setFilters} isLoading={loading} />

      {activeTab === 'attendance' ? (
        <AttendanceReportTab filters={filters} setLoading={setLoading} onError={handleError} />
      ) : (
        <FeeReportTab filters={filters} setLoading={setLoading} onError={handleError} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    ...screenLayout.scrollContent,
  },
  deniedCard: {
    alignItems: 'center',
    paddingVertical: spacing[9],
  },
  deniedCircle: {
    width: spacing[14],
    height: spacing[14],
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
