import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ReportFilterParams } from '@schoolchakra/shared';
import {
  AlertTriangle,
  CalendarClock,
  Target,
  TrendingUp,
  Users,
  UserX,
} from 'lucide-react-native';
import { Badge, Button, Card, Text } from '@/components/primitives';
import { apis } from '@/lib/api';
import { useTheme } from '@/theme/ThemeProvider';

interface AttendanceSummaryData {
  workingDays?: number;
  presentCount?: number;
  absentCount?: number;
  attendancePercentage?: number;
}

interface AttendanceRankItem {
  studentId: string;
  name: string;
  erpId: string;
  attendancePercentage: number;
  presentCount?: number;
}

export function AttendanceReportTab({
  filters,
  setLoading,
  onError,
}: {
  filters: ReportFilterParams;
  setLoading: (loading: boolean) => void;
  onError: (error: unknown) => void;
}) {
  const theme = useTheme();
  const [summary, setSummary] = useState<AttendanceSummaryData | null>(null);
  const [ranking, setRanking] = useState<AttendanceRankItem[]>([]);
  const [lowAttendance, setLowAttendance] = useState<AttendanceRankItem[]>([]);
  const [lowPage, setLowPage] = useState(1);
  const [lowHasMore, setLowHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const fetchLowPage = useCallback(
    async (pageNum: number, append: boolean) => {
      if (append) setLoadingMore(true);
      try {
        const res = await apis.reports.getLowAttendance({
          ...filters,
          threshold: 75,
          page: pageNum,
          limit: 10,
        });
        const rows = (res.data ?? []) as AttendanceRankItem[];
        setLowAttendance((prev) => (append ? [...prev, ...rows] : rows));
        setLowHasMore(pageNum < (res.pagination?.totalPages ?? 1));
        setLowPage(pageNum);
      } catch {
        // Handled silently on low attendance page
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
        const [summaryRes, rankingRes, lowRes] = await Promise.all([
          apis.reports.getAttendanceSummary(filters),
          apis.reports.getAttendanceRanking(filters),
          apis.reports.getLowAttendance({ ...filters, threshold: 75, page: 1, limit: 10 }),
        ]);
        if (!active) return;
        setSummary((summaryRes.data ?? null) as AttendanceSummaryData | null);
        setRanking((rankingRes.data ?? []) as AttendanceRankItem[]);
        setLowAttendance((lowRes.data ?? []) as AttendanceRankItem[]);
        setLowHasMore(1 < (lowRes.pagination?.totalPages ?? 1));
        setLowPage(1);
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
  const pct = summary.attendancePercentage ?? 0;

  return (
    <View style={{ gap: 16 }}>
      {/* KPI Cards */}
      <View style={styles.kpiGrid}>
        <Card padding={4} style={styles.kpiCard}>
          <View style={styles.kpiTop}>
            <Text variant="caption" color={theme.colors.gray[500]}>Working Days</Text>
            <View style={[styles.kpiIcon, { backgroundColor: theme.blue[50] }]}>
              <CalendarClock size={16} color={theme.blue[600]} />
            </View>
          </View>
          <Text variant="h2" style={{ marginTop: 6 }}>{summary.workingDays ?? 0}</Text>
        </Card>

        <Card padding={4} style={styles.kpiCard}>
          <View style={styles.kpiTop}>
            <Text variant="caption" color={theme.colors.gray[500]}>Total Present</Text>
            <View style={[styles.kpiIcon, { backgroundColor: theme.colors.emerald[50] }]}>
              <Users size={16} color={theme.colors.emerald[600]} />
            </View>
          </View>
          <Text variant="h2" style={{ marginTop: 6 }}>{summary.presentCount ?? 0}</Text>
        </Card>

        <Card padding={4} style={styles.kpiCard}>
          <View style={styles.kpiTop}>
            <Text variant="caption" color={theme.colors.gray[500]}>Total Absent</Text>
            <View style={[styles.kpiIcon, { backgroundColor: theme.colors.red[50] }]}>
              <UserX size={16} color={theme.colors.red[600]} />
            </View>
          </View>
          <Text variant="h2" style={{ marginTop: 6 }}>{summary.absentCount ?? 0}</Text>
        </Card>

        <Card padding={4} style={styles.kpiCard}>
          <View style={styles.kpiTop}>
            <Text variant="caption" color={theme.colors.gray[500]}>Avg. Rate</Text>
            <Target size={16} color={theme.colors.indigo[600]} />
          </View>
          <Text variant="h3" color={theme.colors.indigo[600]} style={{ marginTop: 6 }}>
            {pct}%
          </Text>
          <View style={[styles.progressTrack, { backgroundColor: theme.colors.gray[100] }]}>
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: theme.colors.indigo[600],
                  width: `${Math.min(100, Math.max(0, pct))}%`,
                },
              ]}
            />
          </View>
        </Card>
      </View>

      {/* Top 10 Ranking */}
      <Card padding={0} style={{ overflow: 'hidden' }}>
        <View
          style={[
            styles.cardHeader,
            { backgroundColor: theme.colors.gray[50], borderBottomColor: theme.colors.gray[100] },
          ]}
        >
          <View style={styles.rowCenter}>
            <TrendingUp size={17} color={theme.colors.emerald[600]} />
            <Text variant="body" weight="bold" style={{ marginLeft: 8 }}>Top 10 Attendance</Text>
          </View>
        </View>

        <View style={{ padding: 14, gap: 10 }}>
          {ranking.length === 0 ? (
            <Text variant="bodySmall" color={theme.colors.gray[500]} align="center" style={{ paddingVertical: 14 }}>
              No data available.
            </Text>
          ) : (
            ranking.map((student, idx) => (
              <View
                key={student.studentId}
                style={[styles.rankRow, { borderColor: theme.colors.gray[100] }]}
              >
                <View style={[styles.rowCenter, { flex: 1 }]}>
                  <View
                    style={[
                      styles.rankCircle,
                      {
                        backgroundColor:
                          idx < 3 ? theme.colors.amber[100] : theme.colors.gray[100],
                      },
                    ]}
                  >
                    <Text
                      variant="caption"
                      weight="bold"
                      color={idx < 3 ? theme.colors.amber[800] : theme.colors.gray[600]}
                    >
                      #{idx + 1}
                    </Text>
                  </View>
                  <View style={{ marginLeft: 10, flex: 1 }}>
                    <Text variant="bodySmall" weight="semibold">{student.name}</Text>
                    <Text variant="caption" color={theme.colors.gray[500]}>{student.erpId}</Text>
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text variant="bodySmall" weight="bold" color={theme.colors.emerald[600]}>
                    {student.attendancePercentage}%
                  </Text>
                  <Text variant="caption" color={theme.colors.gray[400]}>
                    {student.presentCount ?? 0} Days
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>
      </Card>

      {/* Low Attendance (< 75%) */}
      <Card padding={0} style={{ overflow: 'hidden' }}>
        <View
          style={[
            styles.cardHeader,
            { backgroundColor: theme.colors.red[50], borderBottomColor: theme.colors.red[100] },
          ]}
        >
          <View style={styles.rowCenter}>
            <AlertTriangle size={17} color={theme.colors.red[600]} />
            <Text variant="body" weight="bold" style={{ marginLeft: 8 }}>Low Attendance</Text>
          </View>
          <Badge label="Below 75%" variant="danger" />
        </View>

        <View style={{ padding: 14, gap: 10 }}>
          {lowAttendance.length === 0 ? (
            <View style={{ alignItems: 'center', paddingVertical: 18 }}>
              <Target size={26} color={theme.colors.emerald[500]} />
              <Text variant="bodySmall" weight="bold" style={{ marginTop: 8 }}>
                All Good!
              </Text>
              <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 2 }}>
                No students have attendance below 75%.
              </Text>
            </View>
          ) : (
            <>
              {lowAttendance.map((student) => (
                <View
                  key={student.studentId}
                  style={[
                    styles.lowRow,
                    { backgroundColor: theme.colors.red[50], borderColor: theme.colors.red[100] },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text variant="bodySmall" weight="semibold">{student.name}</Text>
                    <Text variant="caption" color={theme.colors.red[600]}>{student.erpId}</Text>
                  </View>
                  <Badge label={`${student.attendancePercentage}%`} variant="danger" />
                </View>
              ))}
              {lowHasMore ? (
                <Button
                  title={loadingMore ? 'Loading...' : 'Load More'}
                  size="sm"
                  variant="secondary"
                  loading={loadingMore}
                  disabled={loadingMore}
                  onPress={() => fetchLowPage(lowPage + 1, true)}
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
  kpiIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 8,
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
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  rankCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
});
