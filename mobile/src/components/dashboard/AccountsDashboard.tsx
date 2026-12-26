import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { router } from 'expo-router';
import {
  buildCollectionSnapshotSegments,
  formatDateIST,
  formatINR,
  formatINRCompact,
  getCurrentDateText,
  getGreeting,
  type AcademicCalendarStatusResponse,
  type AccountsDashboardResponse,
} from '@schoolchakra/shared';
import {
  Activity,
  AlertCircle,
  Bell,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  DollarSign,
  FileText,
  TrendingUp,
  UploadCloud,
} from 'lucide-react-native';
import { Badge, Card, Text, type BadgeVariant } from '@/components/primitives';
import { FoldToggle } from '@/components/ui/FoldToggle';
import { apis } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, semanticColors, spacing } from '@/theme/tokens';
import { CollectionTrendChart } from './Charts';
import { FallbackDashboard } from './FallbackDashboard';
import { CalendarStatusPill } from './NoticeCards';

const ACTIVITY_FOLD_COUNT = 5;

export function AccountsDashboard() {
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);
  const [data, setData] = useState<AccountsDashboardResponse | null>(null);
  const [calendarStatus, setCalendarStatus] =
    useState<AcademicCalendarStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isNoticeOpen, setIsNoticeOpen] = useState(false);
  const [isActivitiesExpanded, setIsActivitiesExpanded] = useState(false);

  const fetchDashboardStats = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const [accountsRes, calRes] = await Promise.all([
        apis.dashboard.getAccounts(),
        apis.academicCalendar.getTodayStatus().catch(() => null),
      ]);
      setData(accountsRes);
      setCalendarStatus(calRes?.data ?? null);
    } catch {
      if (!isRefresh) setData(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [accountsRes, calRes] = await Promise.all([
          apis.dashboard.getAccounts(),
          apis.academicCalendar.getTodayStatus().catch(() => null),
        ]);
        if (!active) return;
        setData(accountsRes);
        setCalendarStatus(calRes?.data ?? null);
      } catch {
        if (active) setData(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={theme.colors.emerald[600]} />
      </View>
    );
  }

  if (!data) {
    return <FallbackDashboard onRetry={() => fetchDashboardStats()} />;
  }

  const snapSegments = buildCollectionSnapshotSegments(data.collectionSnapshot);

  const getHealthBadgeVariant = (status: string): BadgeVariant => {
    switch (status) {
      case 'Healthy':
        return 'success';
      case 'Needs Attention':
        return 'warning';
      case 'Critical':
        return 'danger';
      case 'Active':
      default:
        return 'brand';
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => fetchDashboardStats(true)}
          colors={[theme.colors.emerald[600]]}
        />
      }
    >
      {/* 1. Welcome Banner */}
      <Card>
        <Text variant="h2">
          {getGreeting(new Date(), 17)}, {user?.name || 'Accounts Officer'}
        </Text>
        <Text variant="bodySmall" color={theme.semantic.textMuted} weight="semibold" style={{ marginTop: theme.spacing[1] }}>
          Welcome back to{' '}
          <Text variant="bodySmall" weight="bold" color={theme.blue[600]}>
            {user?.schoolName || 'Demo School'}
          </Text>
          .
        </Text>
        <View style={[styles.bannerMeta, { borderTopColor: theme.semantic.borderSubtle }]}>
          <CalendarStatusPill calendarStatus={calendarStatus} />
          <Text variant="bodySmall" weight="bold">
            {getCurrentDateText()}
          </Text>
          <View style={[styles.rowCenter, { marginTop: theme.spacing[0.5] }]}>
            <Clock size={12} color={theme.semantic.textSubtle} />
            <Text variant="caption" color={theme.semantic.textSubtle} style={{ marginLeft: theme.spacing[1] }}>
              Fee Collection Workspace
            </Text>
          </View>
        </View>
      </Card>

      {/* 2. KPI Cards */}
      <View style={styles.kpiGrid}>
        <Card padding={4} style={styles.kpiCard}>
          <View style={[styles.kpiIconBox, { backgroundColor: theme.colors.emerald[50] }]}>
            <TrendingUp size={18} color={theme.colors.emerald[600]} />
          </View>
          <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[2.5] }}>
            Total Collected
          </Text>
          <Text variant="h3" style={{ marginTop: theme.spacing[1] }}>
            {formatINR(data.kpis.totalCollected, { fromPaise: true, decimals: 0 })}
          </Text>
        </Card>

        <Card padding={4} style={styles.kpiCard}>
          <View style={[styles.kpiIconBox, { backgroundColor: theme.blue[50] }]}>
            <Clock size={18} color={theme.blue[600]} />
          </View>
          <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[2.5] }}>
            Total Outstanding
          </Text>
          <Text variant="h3" style={{ marginTop: theme.spacing[1] }}>
            {formatINR(data.kpis.totalOutstanding, { fromPaise: true, decimals: 0 })}
          </Text>
        </Card>

        <Card padding={4} style={styles.kpiCard}>
          <View style={[styles.kpiIconBox, { backgroundColor: theme.colors.red[50] }]}>
            <AlertCircle size={18} color={theme.colors.red[600]} />
          </View>
          <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[2.5] }}>
            Overdue Invoices
          </Text>
          <Text variant="h3" style={{ marginTop: theme.spacing[1] }}>
            {data.kpis.overdueCount}
          </Text>
        </Card>

        <Card padding={4} style={styles.kpiCard}>
          <View style={styles.cardHeaderSplit}>
            <View style={[styles.kpiIconBox, { backgroundColor: theme.colors.indigo[50] }]}>
              <CreditCard size={18} color={theme.colors.indigo[600]} />
            </View>
            <Text variant="caption" color={theme.semantic.textSubtle} style={{ fontSize: theme.typography.sizes['2xs'] }}>
              This Month
            </Text>
          </View>
          <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[2.5] }}>
            Payments Received
          </Text>
          <View style={styles.paymentsBottomRow}>
            <Text variant="h3">{data.kpis.paymentsThisMonthCount}</Text>
            <CollectionTrendChart data={data.collectionTrend} />
          </View>
        </Card>
      </View>

      {/* 3. Collection Health */}
      <Card>
        <View style={styles.rowCenter}>
          <Activity size={18} color={theme.colors.emerald[500]} />
          <Text variant="body" weight="bold" style={{ marginLeft: theme.spacing[2] }}>Collection Health</Text>
        </View>
        <View style={{ gap: theme.spacing[2.5], marginTop: theme.spacing[3.5] }}>
          <View style={[styles.healthRow, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
            <Text variant="bodySmall" color={theme.semantic.textSecondary}>
              Collection Rate ({data.health.collectionRate}%)
            </Text>
            <Badge
              label={data.health.collectionRateStatus}
              variant={getHealthBadgeVariant(data.health.collectionRateStatus)}
            />
          </View>
          <View style={[styles.healthRow, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
            <Text variant="bodySmall" color={theme.semantic.textSecondary}>
              Outstanding Invoices
            </Text>
            <Badge
              label={data.health.outstandingInvoicesStatus}
              variant={getHealthBadgeVariant(data.health.outstandingInvoicesStatus)}
            />
          </View>
          <View style={[styles.healthRow, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
            <Text variant="bodySmall" color={theme.semantic.textSecondary}>
              Recent Activity
            </Text>
            <Badge
              label={data.health.recentActivityStatus}
              variant={getHealthBadgeVariant(data.health.recentActivityStatus)}
            />
          </View>
        </View>
      </Card>

      {/* 4. Today's Priorities */}
      <Card>
        <View style={styles.rowCenter}>
          <CheckCircle2 size={18} color={theme.colors.amber[500]} />
          <Text variant="body" weight="bold" style={{ marginLeft: theme.spacing[2] }}>Today&apos;s Priorities</Text>
        </View>
        <View style={{ gap: theme.spacing[2.5], marginTop: theme.spacing[3.5] }}>
          <Pressable
            onPress={() => router.push('/fees' as never)}
            style={[styles.priorityRow, { backgroundColor: theme.colors.red[50], borderColor: theme.colors.red[100] }]}
          >
            <View style={styles.rowCenter}>
              <View style={[styles.countBox, { borderColor: theme.colors.red[100] }]}>
                <Text variant="bodySmall" weight="bold" color={theme.colors.red[600]}>
                  {data.priorities.overdueInvoices}
                </Text>
              </View>
              <Text variant="bodySmall" weight="medium" color={theme.semantic.textSecondary}>
                Overdue Invoices
              </Text>
            </View>
            <ChevronRight size={16} color={theme.colors.red[500]} />
          </Pressable>

          <Pressable
            onPress={() => router.push('/fees' as never)}
            style={[styles.priorityRow, { backgroundColor: theme.colors.amber[50], borderColor: theme.colors.amber[100] }]}
          >
            <View style={styles.rowCenter}>
              <View style={[styles.countBox, { borderColor: theme.colors.amber[100] }]}>
                <Text variant="bodySmall" weight="bold" color={theme.colors.amber[600]}>
                  {data.priorities.invoicesDueToday}
                </Text>
              </View>
              <Text variant="bodySmall" weight="medium" color={theme.semantic.textSecondary}>
                Invoices Due Today
              </Text>
            </View>
            <ChevronRight size={16} color={theme.colors.amber[500]} />
          </Pressable>

          <Pressable
            onPress={() => router.push('/fees' as never)}
            style={[styles.priorityRow, { backgroundColor: theme.colors.emerald[50], borderColor: theme.colors.emerald[100] }]}
          >
            <View style={styles.rowCenter}>
              <View style={[styles.countBox, { borderColor: theme.colors.emerald[100] }]}>
                <Text variant="bodySmall" weight="bold" color={theme.colors.emerald[600]}>
                  {data.priorities.paymentsReceivedToday}
                </Text>
              </View>
              <Text variant="bodySmall" weight="medium" color={theme.semantic.textSecondary}>
                Payments Received Today
              </Text>
            </View>
            <ChevronRight size={16} color={theme.colors.emerald[500]} />
          </Pressable>
        </View>
      </Card>

      {/* 5. Collection Snapshot */}
      <Card>
        <Text variant="body" weight="bold">Collection Snapshot</Text>
        {snapSegments.total > 0 ? (
          <View style={{ marginTop: theme.spacing[3.5], gap: theme.spacing[3.5] }}>
            <View style={[styles.stackedTrack, { backgroundColor: theme.semantic.surfaceMuted }]}>
              {snapSegments.paidPct > 0 ? (
                <View style={{ width: `${snapSegments.paidPct}%`, backgroundColor: theme.colors.emerald[500] }} />
              ) : null}
              {snapSegments.outstandingPct > 0 ? (
                <View style={{ width: `${snapSegments.outstandingPct}%`, backgroundColor: theme.colors.amber[500] }} />
              ) : null}
              {snapSegments.overduePct > 0 ? (
                <View style={{ width: `${snapSegments.overduePct}%`, backgroundColor: theme.colors.red[500] }} />
              ) : null}
            </View>

            <View style={styles.snapLegendRow}>
              <View style={styles.snapLegendCol}>
                <View style={styles.rowCenter}>
                  <View style={[styles.dot, { backgroundColor: theme.colors.emerald[500] }]} />
                  <Text variant="caption" color={theme.semantic.textMuted}>Paid</Text>
                </View>
                <Text variant="bodySmall" weight="bold" style={{ marginTop: theme.spacing[1] }}>
                  {formatINRCompact(data.collectionSnapshot.paidAmount, { fromPaise: true, includeThousands: true })}
                </Text>
              </View>

              <View style={styles.snapLegendCol}>
                <View style={styles.rowCenter}>
                  <View style={[styles.dot, { backgroundColor: theme.colors.amber[500] }]} />
                  <Text variant="caption" color={theme.semantic.textMuted}>Pending</Text>
                </View>
                <Text variant="bodySmall" weight="bold" style={{ marginTop: theme.spacing[1] }}>
                  {formatINRCompact(data.collectionSnapshot.outstandingAmount, { fromPaise: true, includeThousands: true })}
                </Text>
              </View>

              <View style={styles.snapLegendCol}>
                <View style={styles.rowCenter}>
                  <View style={[styles.dot, { backgroundColor: theme.colors.red[500] }]} />
                  <Text variant="caption" color={theme.semantic.textMuted}>Overdue</Text>
                </View>
                <Text variant="bodySmall" weight="bold" style={{ marginTop: theme.spacing[1] }}>
                  {formatINRCompact(data.collectionSnapshot.overdueAmount, { fromPaise: true, includeThousands: true })}
                </Text>
              </View>
            </View>
          </View>
        ) : (
          <Text variant="bodySmall" color={theme.semantic.textMuted} align="center" style={{ paddingVertical: theme.spacing[3.5] }}>
            No collection data yet.
          </Text>
        )}
      </Card>

      {/* 6. Quick Actions */}
      <Card>
        <Text variant="body" weight="bold" style={{ marginBottom: theme.spacing[3] }}>Quick Actions</Text>
        <View style={styles.quickActionsGrid}>
          <Pressable
            onPress={() => router.push('/fees' as never)}
            style={[styles.quickTile, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}
          >
            <DollarSign size={22} color={theme.colors.emerald[500]} />
            <Text variant="caption" weight="semibold" color={theme.semantic.textSecondary} style={{ marginTop: theme.spacing[2] }}>
              Record Payment
            </Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/fees' as never)}
            style={[styles.quickTile, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}
          >
            <Clock size={22} color={theme.colors.amber[500]} />
            <Text variant="caption" weight="semibold" color={theme.semantic.textSecondary} style={{ marginTop: theme.spacing[2] }}>
              View Outstanding
            </Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/fees' as never)}
            style={[styles.quickTile, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}
          >
            <FileText size={22} color={theme.blue[500]} />
            <Text variant="caption" weight="semibold" color={theme.semantic.textSecondary} style={{ marginTop: theme.spacing[2] }}>
              Generate Invoice
            </Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/admin/import' as never)}
            style={[styles.quickTile, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}
          >
            <UploadCloud size={22} color={theme.colors.indigo[600]} />
            <Text variant="caption" weight="semibold" color={theme.semantic.textSecondary} style={{ marginTop: theme.spacing[2] }}>
              Import Data
            </Text>
          </Pressable>
        </View>
      </Card>

      {/* 7. Pending Invoice Overview */}
      <Card>
        <View style={styles.cardHeaderSplit}>
          <Text variant="body" weight="bold">Pending Invoice Overview</Text>
          <Pressable onPress={() => router.push('/fees' as never)} style={styles.rowCenter}>
            <Text variant="caption" weight="bold" color={theme.colors.emerald[600]}>
              View All
            </Text>
            <ChevronRight size={14} color={theme.colors.emerald[600]} />
          </Pressable>
        </View>

        {data.pendingInvoices.length > 0 ? (
          <View style={{ gap: theme.spacing[2.5], marginTop: theme.spacing[3.5] }}>
            {data.pendingInvoices.map((inv) => (
              <View
                key={inv.id}
                style={[
                  styles.invoiceMobileCard,
                  { borderColor: theme.semantic.border, backgroundColor: theme.semantic.surface },
                ]}
              >
                <View style={[styles.invoiceTop, { borderBottomColor: theme.semantic.borderSubtle }]}>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodySmall" weight="bold">
                      {inv.studentName || 'Student'}
                    </Text>
                    <Text variant="caption" color={theme.semantic.textMuted}>
                      ID: {inv.erpId || '—'}
                    </Text>
                  </View>
                  <Badge
                    label={inv.isOverdue ? 'OVERDUE' : 'PENDING'}
                    variant={inv.isOverdue ? 'danger' : 'warning'}
                  />
                </View>

                <View style={styles.invoiceMetrics}>
                  <View style={{ flex: 1 }}>
                    <Text variant="caption" color={theme.semantic.textMuted}>Invoice Amount</Text>
                    <Text variant="bodySmall" weight="semibold" color={theme.semantic.textSecondary} style={{ marginTop: theme.spacing[0.5] }}>
                      {formatINR(inv.totalAmount, { fromPaise: true, decimals: 0 })}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="caption" color={theme.semantic.textMuted}>Outstanding</Text>
                    <Text variant="bodySmall" weight="bold" style={{ marginTop: theme.spacing[0.5] }}>
                      {formatINR(inv.outstandingAmount, { fromPaise: true, decimals: 0 })}
                    </Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <Text variant="bodySmall" color={theme.semantic.textMuted} align="center" style={{ paddingVertical: theme.spacing[4.5] }}>
            No pending invoices at the moment.
          </Text>
        )}
      </Card>

      {/* 8. Collapsible Notices Peek */}
      <Card padding={4}>
        <Pressable onPress={() => setIsNoticeOpen((prev) => !prev)} style={styles.cardHeaderSplit}>
          <View style={styles.rowCenter}>
            <Bell
              size={18}
              color={data.notices.length > 0 ? theme.colors.indigo[600] : theme.semantic.textSubtle}
            />
            <Text variant="body" weight="bold" style={{ marginLeft: theme.spacing[2.5] }}>Notices</Text>
          </View>
          <View style={styles.rowCenter}>
            {data.notices.length > 0 && !isNoticeOpen ? (
              <Badge label={`${data.notices.length} New`} variant="brand" style={{ marginRight: theme.spacing[2] }} />
            ) : null}
            <ChevronRight
              size={16}
              color={theme.semantic.textSubtle}
              style={{ transform: [{ rotate: isNoticeOpen ? '90deg' : '0deg' }] }}
            />
          </View>
        </Pressable>

        {isNoticeOpen ? (
          <View style={{ gap: theme.spacing[2], marginTop: theme.spacing[3] }}>
            {data.notices.length > 0 ? (
              data.notices.map((notice) => (
                <View
                  key={notice.id}
                  style={[styles.peekNotice, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}
                >
                  <Text variant="bodySmall" weight="semibold">{notice.title}</Text>
                  <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[0.5] }}>
                    {formatDateIST(notice.createdAt, 'medium')}
                  </Text>
                </View>
              ))
            ) : (
              <Text variant="bodySmall" color={theme.semantic.textMuted} align="center" style={{ paddingVertical: theme.spacing[2.5] }}>
                No recent notices published.
              </Text>
            )}
          </View>
        ) : null}
      </Card>

      {/* 9. Recent Financial Activity */}
      <Card>
        <Text variant="body" weight="bold" style={{ marginBottom: theme.spacing[3.5] }}>Recent Activity</Text>
        {data.recentActivity.length > 0 ? (
          <View>
            <View style={{ gap: theme.spacing[3.5] }}>
              {(isActivitiesExpanded
                ? data.recentActivity
                : data.recentActivity.slice(0, ACTIVITY_FOLD_COUNT)
              ).map((act) => {
                const styleMeta =
                  act.type === 'PAYMENT_RECEIVED'
                    ? { bg: theme.colors.emerald[100], icon: <DollarSign size={14} color={theme.colors.emerald[600]} /> }
                    : act.type === 'INVOICE_GENERATED'
                      ? { bg: theme.blue[100], icon: <FileText size={14} color={theme.blue[600]} /> }
                      : { bg: theme.colors.purple[100], icon: <Activity size={14} color={theme.colors.purple[600]} /> };

                return (
                  <View key={act.id} style={styles.timelineRow}>
                    <View style={[styles.actDot, { backgroundColor: styleMeta.bg }]}>
                      {styleMeta.icon}
                    </View>
                    <View style={{ flex: 1, marginLeft: theme.spacing[2.5] }}>
                      <Text variant="bodySmall" color={theme.semantic.textPrimary}>
                        {act.description}
                      </Text>
                      <Text
                        variant="caption"
                        color={theme.semantic.textMuted}
                        style={{ marginTop: theme.spacing[0.5], fontSize: theme.typography.sizes['2xs'] }}
                      >
                        {formatDateIST(act.timestamp, 'datetime')}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
            <FoldToggle
              isExpanded={isActivitiesExpanded}
              onToggle={() => setIsActivitiesExpanded((prev) => !prev)}
              totalCount={data.recentActivity.length}
              visibleCount={ACTIVITY_FOLD_COUNT}
              noun="activities"
            />
          </View>
        ) : (
          <Text variant="bodySmall" color={theme.semantic.textMuted} align="center" style={{ paddingVertical: theme.spacing[3] }}>
            No recent activity recorded.
          </Text>
        )}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing[16],
  },
  scrollContent: {
    paddingBottom: spacing[7],
    gap: spacing[4],
  },
  bannerMeta: {
    marginTop: spacing[3],
    paddingTop: spacing[3],
    borderTopWidth: 1,
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2.5],
  },
  kpiCard: {
    width: '48.5%',
    justifyContent: 'space-between',
  },
  kpiIconBox: {
    width: spacing[9],
    height: spacing[9],
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeaderSplit: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  paymentsBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: spacing[1],
  },
  healthRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  priorityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  countBox: {
    width: spacing[8],
    height: spacing[8],
    borderRadius: radii.md,
    backgroundColor: semanticColors.surface,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing[2.5],
  },
  stackedTrack: {
    height: spacing[3],
    borderRadius: radii.full,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  snapLegendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  snapLegendCol: {
    flex: 1,
    alignItems: 'center',
  },
  dot: {
    width: spacing[2],
    height: spacing[2],
    borderRadius: radii.full,
    marginRight: spacing[1],
  },
  quickActionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2.5],
  },
  quickTile: {
    width: '48.3%',
    paddingVertical: spacing[4],
    paddingHorizontal: spacing[2.5],
    borderRadius: radii.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  invoiceMobileCard: {
    padding: spacing[3.5],
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing[2.5],
  },
  invoiceTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: spacing[2.5],
    borderBottomWidth: 1,
  },
  invoiceMetrics: {
    flexDirection: 'row',
    gap: spacing[3],
  },
  peekNotice: {
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  actDot: {
    width: spacing[7],
    height: spacing[7],
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing[0.5],
  },
});
