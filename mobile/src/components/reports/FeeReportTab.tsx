import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatINR, type ReportFilterParams } from '@schoolchakra/shared';
import {
  AlertOctagon,
  Banknote,
  CreditCard,
  TrendingDown,
  TrendingUp,
} from 'lucide-react-native';
import { Badge, Button, Card, Text } from '@/components/primitives';
import { apis } from '@/lib/api';
import { useTheme } from '@/theme/ThemeProvider';

interface FeeCollectionSummary {
  expectedAmount?: number; // already INR on ReportDTO
  collectedAmount?: number;
  outstandingAmount?: number;
  collectionPercentage?: number;
}

interface PaymentMethodRow {
  method: string;
  amount: number; // already INR on ReportDTO
}

interface DefaulterRow {
  invoiceId: string;
  studentName: string;
  className?: string;
  sectionName?: string;
  pendingAmount: number; // already INR on ReportDTO
  daysOverdue: number;
}

export function FeeReportTab({
  filters,
  setLoading,
  onError,
}: {
  filters: ReportFilterParams;
  setLoading: (loading: boolean) => void;
  onError: (error: unknown) => void;
}) {
  const theme = useTheme();
  const [summary, setSummary] = useState<FeeCollectionSummary | null>(null);
  const [methods, setMethods] = useState<PaymentMethodRow[]>([]);
  const [defaulters, setDefaulters] = useState<DefaulterRow[]>([]);
  const [defPage, setDefPage] = useState(1);
  const [defHasMore, setDefHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const fetchDefaultersPage = useCallback(
    async (pageNum: number, append: boolean) => {
      if (append) setLoadingMore(true);
      try {
        const res = await apis.reports.getFeeDefaulters({
          ...filters,
          page: pageNum,
          limit: 10,
        });
        const rows = (res.data ?? []) as DefaulterRow[];
        setDefaulters((prev) => (append ? [...prev, ...rows] : rows));
        setDefHasMore(pageNum < (res.pagination?.totalPages ?? 1));
        setDefPage(pageNum);
      } catch {
        // Non-blocking
      } finally {
        setLoadingMore(false);
      }
    },
    [filters]
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        setLoading(true);
        const [sumRes, methRes, defRes] = await Promise.all([
          apis.reports.getFeeCollectionSummary(filters),
          apis.reports.getFeePaymentMethods(filters),
          apis.reports.getFeeDefaulters({ ...filters, page: 1, limit: 10 }),
        ]);
        if (!active) return;
        setSummary((sumRes.data ?? null) as FeeCollectionSummary | null);
        setMethods((methRes.data ?? []) as PaymentMethodRow[]);
        setDefaulters((defRes.data ?? []) as DefaulterRow[]);
        setDefHasMore(1 < (defRes.pagination?.totalPages ?? 1));
        setDefPage(1);
      } catch (err) {
        if (active) onError(err);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [filters, onError, setLoading]);

  if (!summary) return null;
  const ratePct = summary.collectionPercentage ?? 0;
  const sortedMethods = [...methods].sort((a, b) => b.amount - a.amount);
  const totalMethodAmt = sortedMethods.reduce((s, m) => s + m.amount, 0);
  const barColors = [
    theme.blue[500],
    theme.colors.emerald[500],
    '#a855f7',
    theme.colors.amber[500],
    theme.colors.red[500],
  ];

  return (
    <View style={{ gap: 16 }}>
      {/* Summary KPIs */}
      <View style={styles.kpiGrid}>
        <Card padding={4} style={styles.kpiCard}>
          <View style={styles.kpiTop}>
            <Text variant="caption" color={theme.colors.gray[500]}>Expected</Text>
            <Banknote size={17} color={theme.blue[500]} />
          </View>
          <Text variant="h3" style={{ marginTop: 8 }}>
            {formatINR(summary.expectedAmount ?? 0, { fromPaise: false, decimals: 2 })}
          </Text>
        </Card>

        <Card padding={4} style={styles.kpiCard}>
          <View style={styles.kpiTop}>
            <Text variant="caption" color={theme.colors.gray[500]}>Collected</Text>
            <TrendingUp size={17} color={theme.colors.emerald[500]} />
          </View>
          <Text variant="h3" style={{ marginTop: 8 }}>
            {formatINR(summary.collectedAmount ?? 0, { fromPaise: false, decimals: 2 })}
          </Text>
        </Card>

        <Card padding={4} style={styles.kpiCard}>
          <View style={styles.kpiTop}>
            <Text variant="caption" color={theme.colors.gray[500]}>Outstanding</Text>
            <TrendingDown size={17} color={theme.colors.red[500]} />
          </View>
          <Text variant="h3" style={{ marginTop: 8 }}>
            {formatINR(summary.outstandingAmount ?? 0, { fromPaise: false, decimals: 2 })}
          </Text>
        </Card>

        <Card padding={4} style={styles.kpiCard}>
          <View style={styles.kpiTop}>
            <Text variant="caption" color={theme.colors.gray[500]}>Rate</Text>
            <TrendingUp size={16} color={theme.colors.indigo[600]} />
          </View>
          <Text variant="h3" color={theme.colors.indigo[600]} style={{ marginTop: 8 }}>
            {ratePct}%
          </Text>
          <View style={[styles.progressTrack, { backgroundColor: theme.colors.gray[100] }]}>
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: theme.colors.indigo[600],
                  width: `${Math.min(100, Math.max(0, ratePct))}%`,
                },
              ]}
            />
          </View>
        </Card>
      </View>

      {/* Payment Methods */}
      <Card padding={0} style={{ overflow: 'hidden' }}>
        <View
          style={[
            styles.cardHeader,
            { backgroundColor: theme.colors.gray[50], borderBottomColor: theme.colors.gray[100] },
          ]}
        >
          <View style={styles.rowCenter}>
            <CreditCard size={17} color={theme.blue[600]} />
            <Text variant="body" weight="bold" style={{ marginLeft: 8 }}>Payment Methods</Text>
          </View>
        </View>

        <View style={{ padding: 16, gap: 14 }}>
          {sortedMethods.length === 0 ? (
            <Text variant="bodySmall" color={theme.colors.gray[500]} align="center">
              No payment data available.
            </Text>
          ) : (
            sortedMethods.map((pm, idx) => {
              const pct = totalMethodAmt > 0 ? (pm.amount / totalMethodAmt) * 100 : 0;
              return (
                <View key={pm.method} style={{ gap: 5 }}>
                  <View style={styles.kpiTop}>
                    <Text variant="bodySmall" weight="medium" color={theme.colors.gray[700]}>
                      {pm.method}
                    </Text>
                    <Text variant="bodySmall" weight="bold">
                      {formatINR(pm.amount, { fromPaise: false, decimals: 2 })}
                    </Text>
                  </View>
                  <View style={[styles.progressTrack, { backgroundColor: theme.colors.gray[100] }]}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          backgroundColor: barColors[idx % barColors.length],
                          width: `${Math.min(100, Math.max(0, pct))}%`,
                        },
                      ]}
                    />
                  </View>
                </View>
              );
            })
          )}
        </View>
      </Card>

      {/* Fee Defaulters */}
      <Card padding={0} style={{ overflow: 'hidden' }}>
        <View
          style={[
            styles.cardHeader,
            { backgroundColor: theme.colors.red[50], borderBottomColor: theme.colors.red[100] },
          ]}
        >
          <View style={styles.rowCenter}>
            <AlertOctagon size={17} color={theme.colors.red[600]} />
            <Text variant="body" weight="bold" style={{ marginLeft: 8 }}>Fee Defaulters</Text>
          </View>
          <Badge label={`${defaulters.length} Record(s)`} variant="danger" />
        </View>

        <View style={{ padding: 14, gap: 10 }}>
          {defaulters.length === 0 ? (
            <Text variant="bodySmall" color={theme.colors.gray[500]} align="center" style={{ paddingVertical: 16 }}>
              No fee defaulters found for this period.
            </Text>
          ) : (
            <>
              {defaulters.map((d) => (
                <View
                  key={d.invoiceId}
                  style={[styles.defRow, { borderColor: theme.colors.gray[100] }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text variant="bodySmall" weight="bold">{d.studentName}</Text>
                    <Text variant="caption" color={theme.colors.gray[500]}>
                      {d.className || ''} {d.sectionName ? `- ${d.sectionName}` : ''}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text variant="bodySmall" weight="bold" color={theme.colors.red[600]}>
                      {formatINR(d.pendingAmount, { fromPaise: false, decimals: 2 })}
                    </Text>
                    <Badge
                      label={`${d.daysOverdue} Days`}
                      variant={d.daysOverdue > 30 ? 'danger' : 'warning'}
                    />
                  </View>
                </View>
              ))}
              {defHasMore ? (
                <Button
                  title={loadingMore ? 'Loading...' : 'Load More'}
                  size="sm"
                  variant="secondary"
                  loading={loadingMore}
                  disabled={loadingMore}
                  onPress={() => fetchDefaultersPage(defPage + 1, true)}
                  fullWidth
                />
              ) : null}
            </>
          )}
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    width: '48.5%',
    justifyContent: 'space-between',
  },
  kpiTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 6,
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  defRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
  },
});
