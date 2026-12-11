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
        <Text variant="h3" align="center" style={{ marginTop: 12 }}>
          Access Denied
        </Text>
        <Text variant="bodySmall" color={theme.colors.gray[500]} align="center" style={{ marginTop: 6 }}>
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
          <Text variant="caption" color={theme.colors.gray[500]}>
            Analyze school performance and financials
          </Text>
        </View>
      </View>

      <View style={[styles.tabsWrap, { backgroundColor: theme.colors.gray[100] }]}>
        {user.role === 'ADMIN' ? (
          <Pressable
            onPress={() => setTabOverride('attendance')}
            style={[styles.tabPill, activeTab === 'attendance' && styles.tabPillActive]}
          >
            <Text
              variant="bodySmall"
              weight="bold"
              color={activeTab === 'attendance' ? theme.blue[700] : theme.colors.gray[500]}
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
            color={activeTab === 'fees' ? theme.blue[700] : theme.colors.gray[500]}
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
    paddingBottom: 28,
    gap: 16,
  },
  deniedCard: {
    alignItems: 'center',
    paddingVertical: 36,
  },
  deniedCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsWrap: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 12,
    gap: 4,
  },
  tabPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 9,
  },
  tabPillActive: {
    backgroundColor: '#ffffff',
  },
});
