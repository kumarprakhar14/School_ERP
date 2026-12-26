import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { ReportFilterParams } from '@schoolchakra/shared';
import { AlertTriangle, TrendingUp } from 'lucide-react-native';
import { Card, Text } from '@/components/primitives';
import { AttendanceReportTab } from '@/components/reports/AttendanceReportTab';
import { FeeReportTab } from '@/components/reports/FeeReportTab';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, semanticColors, spacing } from '@/theme/tokens';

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
    );
  }

  const activeTab =
    user.role === 'ACCOUNTS' ? 'fees' : (tabOverride ?? 'attendance');

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <View style={styles.headerRow}>
        <View style={[styles.headerIcon, { backgroundColor: theme.blue[100], borderColor: theme.blue[200] }]}>
          <TrendingUp size={20} color={theme.blue[600]} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="h2">Reports &amp; Insights</Text>
          <Text variant="caption" color={theme.semantic.textMuted}>
            Analyze school performance and financials
          </Text>
        </View>
      </View>

      <View style={[styles.tabsWrap, { backgroundColor: theme.semantic.surfaceMuted }]}>
        {user.role === 'ADMIN' ? (
          <Pressable
            onPress={() => setTabOverride('attendance')}
            style={[styles.tabPill, activeTab === 'attendance' && styles.tabPillActive]}
          >
            <Text
              variant="bodySmall"
              weight="bold"
              color={activeTab === 'attendance' ? theme.blue[700] : theme.semantic.textMuted}
            >
              Attendance Insights
            </Text>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() => setTabOverride('fees')}
          style={[styles.tabPill, activeTab === 'fees' && styles.tabPillActive]}
        >
          <Text
            variant="bodySmall"
            weight="bold"
            color={activeTab === 'fees' ? theme.blue[700] : theme.semantic.textMuted}
          >
            Fee Insights
          </Text>
        </Pressable>
      </View>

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
    paddingBottom: spacing[7],
    gap: spacing[4],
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
});
