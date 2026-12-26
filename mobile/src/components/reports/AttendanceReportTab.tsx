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
import { radii, spacing } from '@/theme/tokens';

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
    <View style={{ gap: theme.spacing[6] }}>
      {/* KPI Cards */}
      <View style={styles.kpiGrid}>
        <Card padding={5} style={styles.kpiCard}>
          <View style={styles.kpiTop}>
            <Text variant="caption" color={theme.semantic.textMuted}>Working Days</Text>
            <View style={[styles.kpiIcon, { backgroundColor: theme.blue[50] }]}>
              <CalendarClock size={16} color={theme.blue[600]} />
            </View>
          </View>
          <Text variant="h2" style={{ marginTop: theme.spacing[1.5] }}>{summary.workingDays ?? 0}</Text>
        </Card>

        <Card padding={5} style={styles.kpiCard}>
          <View style={styles.kpiTop}>
            <Text variant="caption" color={theme.semantic.textMuted}>Total Present</Text>
            <View style={[styles.kpiIcon, { backgroundColor: theme.colors.emerald[50] }]}>
              <Users size={16} color={theme.colors.emerald[600]} />
            </View>
          </View>
          <Text variant="h2" style={{ marginTop: theme.spacing[1.5] }}>{summary.presentCount ?? 0}</Text>
        </Card>

        <Card padding={5} style={styles.kpiCard}>
          <View style={styles.kpiTop}>
            <Text variant="caption" color={theme.semantic.textMuted}>Total Absent</Text>
            <View style={[styles.kpiIcon, { backgroundColor: theme.colors.red[50] }]}>
              <UserX size={16} color={theme.colors.red[600]} />
            </View>
          </View>
          <Text variant="h2" style={{ marginTop: theme.spacing[1.5] }}>{summary.absentCount ?? 0}</Text>
        </Card>

        <Card padding={5} style={styles.kpiCard}>
          <View style={styles.kpiTop}>
            <Text variant="caption" color={theme.semantic.textMuted}>Avg. Rate</Text>
            <Target size={16} color={theme.colors.indigo[600]} />
          </View>
          <Text variant="h3" color={theme.colors.indigo[600]} style={{ marginTop: theme.spacing[1.5] }}>
            {pct}%
          </Text>
          <View style={[styles.progressTrack, { backgroundColor: theme.semantic.surfaceMuted }]}>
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
            { backgroundColor: theme.semantic.surfaceSubtle, borderBottomColor: theme.semantic.borderSubtle },
          ]}
        >
          <View style={styles.rowCenter}>
            <TrendingUp size={17} color={theme.colors.emerald[600]} />
            <Text variant="body" weight="bold" style={{ marginLeft: theme.spacing[2] }}>Top 10 Attendance</Text>
          </View>
        </View>

        <View style={{ padding: theme.spacing[3.5], gap: theme.spacing[2.5] }}>
          {ranking.length === 0 ? (
            <Text variant="bodySmall" color={theme.semantic.textMuted} align="center" style={{ paddingVertical: theme.spacing[3.5] }}>
              No data available.
            </Text>
          ) : (
            ranking.map((student, idx) => (
              <View
                key={student.studentId}
                style={[styles.rankRow, { borderColor: theme.semantic.border }]}
              >
                <View style={[styles.rowCenter, { flex: 1 }]}>
                  <View
                    style={[
                      styles.rankCircle,
                      {
                        backgroundColor:
                          idx < 3 ? theme.colors.amber[100] : theme.semantic.surfaceMuted,
                      },
                    ]}
                  >
                    <Text
                      variant="caption"
                      weight="bold"
                      color={idx < 3 ? theme.colors.amber[800] : theme.semantic.textSecondary}
                    >
                      #{idx + 1}
                    </Text>
                  </View>
                  <View style={{ marginLeft: theme.spacing[2.5], flex: 1 }}>
                    <Text variant="bodySmall" weight="semibold">{student.name}</Text>
                    <Text variant="caption" color={theme.semantic.textMuted}>{student.erpId}</Text>
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text variant="bodySmall" weight="bold" color={theme.colors.emerald[600]}>
                    {student.attendancePercentage}%
                  </Text>
                  <Text variant="caption" color={theme.semantic.textSubtle}>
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
            <Text variant="body" weight="bold" style={{ marginLeft: theme.spacing[2] }}>Low Attendance</Text>
          </View>
          <Badge label="Below 75%" variant="danger" />
        </View>

        <View style={{ padding: theme.spacing[3.5], gap: theme.spacing[2.5] }}>
          {lowAttendance.length === 0 ? (
            <View style={{ alignItems: 'center', paddingVertical: theme.spacing[4.5] }}>
              <Target size={26} color={theme.colors.emerald[500]} />
              <Text variant="bodySmall" weight="bold" style={{ marginTop: theme.spacing[2] }}>
                All Good!
              </Text>
              <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[0.5] }}>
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
    gap: spacing[4],
  },
  kpiCard: {
    flexBasis: '47%',
    flexGrow: 1,
    minWidth: 130,
    justifyContent: 'space-between',
  },
  kpiTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kpiIcon: {
    width: spacing[7],
    height: spacing[7],
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: spacing[2],
    borderRadius: radii.full,
    overflow: 'hidden',
    marginTop: spacing[2],
  },
  progressFill: {
    height: '100%',
    borderRadius: radii.full,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[4],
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
    padding: spacing[2.5],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  rankCircle: {
    width: spacing[8],
    height: spacing[8],
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
});
