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
import { apis } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { useTheme } from '@/theme/ThemeProvider';
import { CollectionTrendChart } from './Charts';
import { FallbackDashboard } from './FallbackDashboard';
import { CalendarStatusPill } from './NoticeCards';

export function AccountsDashboard() {
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);
  const [data, setData] = useState<AccountsDashboardResponse | null>(null);
  const [calendarStatus, setCalendarStatus] =
    useState<AcademicCalendarStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isNoticeOpen, setIsNoticeOpen] = useState(false);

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
        <Text variant="bodySmall" color={theme.colors.gray[500]} weight="semibold" style={{ marginTop: 4 }}>
          Welcome back to{' '}
          <Text variant="bodySmall" weight="bold" color={theme.blue[600]}>
            {user?.schoolName || 'Demo School'}
          </Text>
          .
        </Text>
        <View style={[styles.bannerMeta, { borderTopColor: theme.colors.gray[100] }]}>
          <CalendarStatusPill calendarStatus={calendarStatus} />
          <Text variant="bodySmall" weight="bold">
            {getCurrentDateText()}
          </Text>
          <View style={[styles.rowCenter, { marginTop: 3 }]}>
            <Clock size={12} color={theme.colors.gray[400]} />
            <Text variant="caption" color={theme.colors.gray[400]} style={{ marginLeft: 4 }}>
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
          <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 10 }}>
            Total Collected
          </Text>
          <Text variant="h3" style={{ marginTop: 4 }}>
            {formatINR(data.kpis.totalCollected, { fromPaise: true, decimals: 0 })}
          </Text>
        </Card>

        <Card padding={4} style={styles.kpiCard}>
          <View style={[styles.kpiIconBox, { backgroundColor: theme.blue[50] }]}>
            <Clock size={18} color={theme.blue[600]} />
          </View>
          <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 10 }}>
            Total Outstanding
          </Text>
          <Text variant="h3" style={{ marginTop: 4 }}>
            {formatINR(data.kpis.totalOutstanding, { fromPaise: true, decimals: 0 })}
          </Text>
        </Card>

        <Card padding={4} style={styles.kpiCard}>
          <View style={[styles.kpiIconBox, { backgroundColor: theme.colors.red[50] }]}>
            <AlertCircle size={18} color={theme.colors.red[600]} />
          </View>
          <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 10 }}>
            Overdue Invoices
          </Text>
          <Text variant="h3" style={{ marginTop: 4 }}>
            {data.kpis.overdueCount}
          </Text>
        </Card>

        <Card padding={4} style={styles.kpiCard}>
          <View style={styles.cardHeaderSplit}>
            <View style={[styles.kpiIconBox, { backgroundColor: theme.colors.indigo[50] }]}>
              <CreditCard size={18} color={theme.colors.indigo[600]} />
            </View>
            <Text variant="caption" color={theme.colors.gray[400]} style={{ fontSize: 10 }}>
              This Month
            </Text>
          </View>
          <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 10 }}>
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
          <Text variant="body" weight="bold" style={{ marginLeft: 8 }}>Collection Health</Text>
        </View>
        <View style={{ gap: 10, marginTop: 14 }}>
          <View style={[styles.healthRow, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}>
            <Text variant="bodySmall" color={theme.colors.gray[600]}>
              Collection Rate ({data.health.collectionRate}%)
            </Text>
            <Badge
              label={data.health.collectionRateStatus}
              variant={getHealthBadgeVariant(data.health.collectionRateStatus)}
            />
          </View>
          <View style={[styles.healthRow, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}>
            <Text variant="bodySmall" color={theme.colors.gray[600]}>
              Outstanding Invoices
            </Text>
            <Badge
              label={data.health.outstandingInvoicesStatus}
              variant={getHealthBadgeVariant(data.health.outstandingInvoicesStatus)}
            />
          </View>
          <View style={[styles.healthRow, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}>
            <Text variant="bodySmall" color={theme.colors.gray[600]}>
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
          <Text variant="body" weight="bold" style={{ marginLeft: 8 }}>Today&apos;s Priorities</Text>
        </View>
        <View style={{ gap: 10, marginTop: 14 }}>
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
              <Text variant="bodySmall" weight="medium" color={theme.colors.gray[700]}>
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
              <Text variant="bodySmall" weight="medium" color={theme.colors.gray[700]}>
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
              <Text variant="bodySmall" weight="medium" color={theme.colors.gray[700]}>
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
          <View style={{ marginTop: 14, gap: 14 }}>
            <View style={[styles.stackedTrack, { backgroundColor: theme.colors.gray[100] }]}>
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
                  <Text variant="caption" color={theme.colors.gray[500]}>Paid</Text>
                </View>
                <Text variant="bodySmall" weight="bold" style={{ marginTop: 4 }}>
                  {formatINRCompact(data.collectionSnapshot.paidAmount, { fromPaise: true, includeThousands: true })}
                </Text>
              </View>

              <View style={styles.snapLegendCol}>
                <View style={styles.rowCenter}>
                  <View style={[styles.dot, { backgroundColor: theme.colors.amber[500] }]} />
                  <Text variant="caption" color={theme.colors.gray[500]}>Pending</Text>
                </View>
                <Text variant="bodySmall" weight="bold" style={{ marginTop: 4 }}>
                  {formatINRCompact(data.collectionSnapshot.outstandingAmount, { fromPaise: true, includeThousands: true })}
                </Text>
              </View>

              <View style={styles.snapLegendCol}>
                <View style={styles.rowCenter}>
                  <View style={[styles.dot, { backgroundColor: theme.colors.red[500] }]} />
                  <Text variant="caption" color={theme.colors.gray[500]}>Overdue</Text>
                </View>
                <Text variant="bodySmall" weight="bold" style={{ marginTop: 4 }}>
                  {formatINRCompact(data.collectionSnapshot.overdueAmount, { fromPaise: true, includeThousands: true })}
                </Text>
              </View>
            </View>
          </View>
        ) : (
          <Text variant="bodySmall" color={theme.colors.gray[500]} align="center" style={{ paddingVertical: 14 }}>
            No collection data yet.
          </Text>
        )}
      </Card>

      {/* 6. Quick Actions */}
      <Card>
        <Text variant="body" weight="bold" style={{ marginBottom: 12 }}>Quick Actions</Text>
        <View style={styles.quickActionsGrid}>
          <Pressable
            onPress={() => router.push('/fees' as never)}
            style={[styles.quickTile, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}
          >
            <DollarSign size={22} color={theme.colors.emerald[500]} />
            <Text variant="caption" weight="semibold" color={theme.colors.gray[700]} style={{ marginTop: 8 }}>
              Record Payment
            </Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/fees' as never)}
            style={[styles.quickTile, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}
          >
            <Clock size={22} color={theme.colors.amber[500]} />
            <Text variant="caption" weight="semibold" color={theme.colors.gray[700]} style={{ marginTop: 8 }}>
              View Outstanding
            </Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/fees' as never)}
            style={[styles.quickTile, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}
          >
            <FileText size={22} color={theme.blue[500]} />
            <Text variant="caption" weight="semibold" color={theme.colors.gray[700]} style={{ marginTop: 8 }}>
              Generate Invoice
            </Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/admin/import' as never)}
            style={[styles.quickTile, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}
          >
            <UploadCloud size={22} color={theme.colors.indigo[600]} />
            <Text variant="caption" weight="semibold" color={theme.colors.gray[700]} style={{ marginTop: 8 }}>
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
          <View style={{ gap: 10, marginTop: 14 }}>
            {data.pendingInvoices.map((inv) => (
              <View
                key={inv.id}
                style={[
                  styles.invoiceMobileCard,
                  { borderColor: theme.colors.gray[100], backgroundColor: theme.colors.white },
                ]}
              >
                <View style={[styles.invoiceTop, { borderBottomColor: theme.colors.gray[100] }]}>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodySmall" weight="bold">
                      {inv.studentName || 'Student'}
                    </Text>
                    <Text variant="caption" color={theme.colors.gray[500]}>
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
                    <Text variant="caption" color={theme.colors.gray[500]}>Invoice Amount</Text>
                    <Text variant="bodySmall" weight="semibold" color={theme.colors.gray[700]} style={{ marginTop: 2 }}>
                      {formatINR(inv.totalAmount, { fromPaise: true, decimals: 0 })}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="caption" color={theme.colors.gray[500]}>Outstanding</Text>
                    <Text variant="bodySmall" weight="bold" style={{ marginTop: 2 }}>
                      {formatINR(inv.outstandingAmount, { fromPaise: true, decimals: 0 })}
                    </Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <Text variant="bodySmall" color={theme.colors.gray[500]} align="center" style={{ paddingVertical: 18 }}>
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
              color={data.notices.length > 0 ? theme.colors.indigo[600] : theme.colors.gray[400]}
            />
            <Text variant="body" weight="bold" style={{ marginLeft: 10 }}>Notices</Text>
          </View>
          <View style={styles.rowCenter}>
            {data.notices.length > 0 && !isNoticeOpen ? (
              <Badge label={`${data.notices.length} New`} variant="brand" style={{ marginRight: 8 }} />
            ) : null}
            <ChevronRight
              size={16}
              color={theme.colors.gray[400]}
              style={{ transform: [{ rotate: isNoticeOpen ? '90deg' : '0deg' }] }}
            />
          </View>
        </Pressable>

        {isNoticeOpen ? (
          <View style={{ gap: 8, marginTop: 12 }}>
            {data.notices.length > 0 ? (
              data.notices.map((notice) => (
                <View
                  key={notice.id}
                  style={[styles.peekNotice, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}
                >
                  <Text variant="bodySmall" weight="semibold">{notice.title}</Text>
                  <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 2 }}>
                    {formatDateIST(notice.createdAt, 'medium')}
                  </Text>
                </View>
              ))
            ) : (
              <Text variant="bodySmall" color={theme.colors.gray[500]} align="center" style={{ paddingVertical: 10 }}>
                No recent notices published.
              </Text>
            )}
          </View>
        ) : null}
      </Card>

      {/* 9. Recent Financial Activity */}
      <Card>
        <Text variant="body" weight="bold" style={{ marginBottom: 14 }}>Recent Activity</Text>
        {data.recentActivity.length > 0 ? (
          <View style={{ gap: 14 }}>
            {data.recentActivity.map((act) => {
              const styleMeta =
                act.type === 'PAYMENT_RECEIVED'
                  ? { bg: theme.colors.emerald[100], icon: <DollarSign size={14} color={theme.colors.emerald[600]} /> }
                  : act.type === 'INVOICE_GENERATED'
                    ? { bg: theme.blue[100], icon: <FileText size={14} color={theme.blue[600]} /> }
                    : { bg: '#f3e8ff', icon: <Activity size={14} color="#9333ea" /> };

              return (
                <View key={act.id} style={styles.timelineRow}>
                  <View style={[styles.actDot, { backgroundColor: styleMeta.bg }]}>
                    {styleMeta.icon}
                  </View>
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text variant="bodySmall" color={theme.colors.gray[800]}>
                      {act.description}
                    </Text>
                    <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 2, fontSize: 11 }}>
                      {formatDateIST(act.timestamp, 'datetime')}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <Text variant="bodySmall" color={theme.colors.gray[500]} align="center" style={{ paddingVertical: 12 }}>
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
    paddingVertical: 64,
  },
  scrollContent: {
    paddingBottom: 28,
    gap: 16,
  },
  bannerMeta: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    width: '48.5%',
    justifyContent: 'space-between',
  },
  kpiIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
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
    marginTop: 4,
  },
  healthRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  priorityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  countBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  stackedTrack: {
    height: 12,
    borderRadius: 999,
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
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 5,
  },
  quickActionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickTile: {
    width: '48.3%',
    paddingVertical: 16,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  invoiceMobileCard: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  invoiceTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  invoiceMetrics: {
    flexDirection: 'row',
    gap: 12,
  },
  peekNotice: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  actDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
});
