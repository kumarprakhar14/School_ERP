import { useState, useEffect } from 'react';
import { reportsApi } from '../../../services/api/reports';
import { Users, UserX, CalendarClock, Target, AlertTriangle, TrendingUp, Loader2 } from 'lucide-react';
import InfiniteScroll from 'react-infinite-scroll-component';
import EmptyState from '../../../components/ui/EmptyState';
import Spinner, { PanelSpinner } from '../../../components/ui/Spinner';

export default function AttendanceReportTab({ filters, setLoading, onError }) {
  const [summary, setSummary] = useState(null);
  const [ranking, setRanking] = useState([]);
  const [lowAttendance, setLowAttendance] = useState([]);
  const [lowPage, setLowPage] = useState(1);
  const [lowHasMore, setLowHasMore] = useState(true);
  const [lowLoading, setLowLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [fetchNonce, setFetchNonce] = useState(0); // bump to refetch (retry)

  const fetchSummary = async () => {
    try {
      setLoading(true);
      setLoadError(false);
      const [summaryRes, rankingRes] = await Promise.all([
        reportsApi.getAttendanceSummary(filters),
        reportsApi.getAttendanceRanking(filters)
      ]);
      setSummary(summaryRes.data);
      setRanking(rankingRes.data);
      setLoadError(false);
    } catch (error) {
      setLoadError(true);
      onError(error);
    } finally {
      setLoading(false);
    }
  };

  const fetchLowAttendance = async (pageNum = 1) => {
    if (pageNum === 1) setLowLoading(true);
    try {
      const res = await reportsApi.getLowAttendance({ ...filters, threshold: 75, page: pageNum, limit: 10 });
      const { data, pagination } = res.data ? res : { data: res.data || res, pagination: res.pagination };
      if (pageNum === 1) {
        setLowAttendance(data);
      } else {
        setLowAttendance(prev => [...prev, ...data]);
      }
      setLowHasMore(pageNum < (pagination?.totalPages || 1));
    } catch (error) {
      onError(error);
    } finally {
      if (pageNum === 1) setLowLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
    setLowPage(1);
    fetchLowAttendance(1);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, fetchNonce]);

  useEffect(() => {
    if (lowPage > 1) {
      fetchLowAttendance(lowPage);
    }
  }, [lowPage]);

  if (loadError && !summary) {
    return (
      <EmptyState
        variant="error"
        icon={AlertTriangle}
        title="Couldn't load the attendance report"
        description="This is usually temporary — check your connection and try again, or pick a different date range."
        onRetry={() => setFetchNonce((n) => n + 1)}
      />
    );
  }

  if (!summary) {
    return (
      <PanelSpinner
        className="flex items-center justify-center min-h-report-body"
        label="Loading attendance report"
      />
    );
  }

  // Distinguish "nothing below 75%" (all good) from "no attendance was ever
  // marked in this range" (absence of data — never phrase as success).
  const hasAttendanceData = ((summary.presentCount ?? 0) + (summary.absentCount ?? 0)) > 0;

  return (
    <div className="space-y-6">
      {loadError && (
        <div role="alert" className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">
          <p className="text-sm text-red-700">Showing the last loaded report — the latest refresh failed.</p>
          <button
            type="button"
            onClick={() => setFetchNonce((n) => n + 1)}
            className="text-xs font-semibold text-red-700 hover:bg-red-100 px-2.5 py-1 rounded-lg transition-colors cursor-pointer self-start sm:self-auto"
          >
            Try again
          </button>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface rounded-2xl p-5 border border-hairline shadow-card relative overflow-hidden group">
          <div className="absolute -right-4 -top-4 w-16 h-16 bg-blue-50 rounded-full group-hover:scale-150 transition-transform duration-500 ease-out z-0"></div>
          <div className="relative z-10 flex items-start justify-between">
            <div>
              <p className="text-sm font-medium text-ink-muted mb-1">Working Days</p>
              <h3 className="text-2xl font-bold text-ink">{summary.workingDays}</h3>
            </div>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
              <CalendarClock className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div className="bg-surface rounded-2xl p-5 border border-hairline shadow-card relative overflow-hidden group">
          <div className="absolute -right-4 -top-4 w-16 h-16 bg-emerald-50 rounded-full group-hover:scale-150 transition-transform duration-500 ease-out z-0"></div>
          <div className="relative z-10 flex items-start justify-between">
            <div>
              <p className="text-sm font-medium text-ink-muted mb-1">Total Present</p>
              <h3 className="text-2xl font-bold text-ink">{summary.presentCount}</h3>
            </div>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
              <Users className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div className="bg-surface rounded-2xl p-5 border border-hairline shadow-card relative overflow-hidden group">
          <div className="absolute -right-4 -top-4 w-16 h-16 bg-red-50 rounded-full group-hover:scale-150 transition-transform duration-500 ease-out z-0"></div>
          <div className="relative z-10 flex items-start justify-between">
            <div>
              <p className="text-sm font-medium text-ink-muted mb-1">Total Absent</p>
              <h3 className="text-2xl font-bold text-ink">{summary.absentCount}</h3>
            </div>
            <div className="p-2 bg-red-50 text-red-600 rounded-lg">
              <UserX className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div className="bg-surface rounded-2xl p-5 border border-hairline shadow-card relative overflow-hidden group">
          <div className="absolute -right-4 -top-4 w-16 h-16 bg-blue-50 rounded-full group-hover:scale-150 transition-transform duration-500 ease-out z-0"></div>
          <div className="relative z-10 flex flex-col justify-between h-full">
            <div className="flex items-start justify-between">
              <p className="text-sm font-medium text-ink-muted mb-1">Avg. Attendance Rate</p>
              <Target className="w-4 h-4 text-blue-400" />
            </div>
            <div className="mt-2">
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-blue-700">{summary.attendancePercentage ?? 0}%</span>
              </div>
              <div className="w-full bg-surface-muted rounded-full h-2.5 overflow-hidden">
                <div 
                  className="bg-blue-600 h-2.5 rounded-full transition-all duration-1000 ease-out" 
                  style={{ width: `${summary.attendancePercentage ?? 0}%` }}
                ></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top 10 Ranking */}
        <div className="bg-surface rounded-2xl border border-hairline shadow-card overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-hairline flex items-center gap-2 bg-surface-subtle">
            <TrendingUp className="w-5 h-5 text-emerald-600" />
            <h3 className="font-semibold text-ink">Top 10 Attendance</h3>
          </div>
          <div className="p-4 flex-1 overflow-auto max-h-scroll-list custom-scrollbar">
            {ranking.length === 0 ? (
              <p className="text-ink-muted text-sm text-center py-4">
                {hasAttendanceData ? 'No ranking data available.' : 'No attendance data for this period.'}
              </p>
            ) : (
              <ul className="space-y-3">
                {ranking.map((student, idx) => (
                  <li key={student.studentId} className="flex items-center justify-between p-3 rounded-xl hover:bg-surface-subtle transition-colors border border-transparent hover:border-hairline">
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${idx < 3 ? 'bg-amber-100 text-amber-700' : 'bg-surface-muted text-ink-secondary'}`}>
                        #{idx + 1}
                      </div>
                      <div>
                        <p className="font-medium text-sm text-ink">{student.name}</p>
                        <p className="text-xs text-ink-muted">{student.erpId}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-sm text-emerald-600">{student.attendancePercentage}%</p>
                      <p className="text-xs text-ink-subtle">{student.presentCount} Days</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Low Attendance */}
        <div className="bg-surface rounded-2xl border border-hairline shadow-card overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-hairline flex items-center justify-between bg-red-50/30">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-500" />
              <h3 className="font-semibold text-ink">Low Attendance</h3>
            </div>
            <span className="text-xs font-medium bg-red-100 text-red-700 px-2 py-1 rounded-md">Below 75%</span>
          </div>
          <div className="p-4 flex-1 overflow-auto max-h-scroll-list custom-scrollbar" id="low-attendance-scroll-target">
            {lowAttendance.length === 0 ? (
              lowLoading ? (
                // Hold the empty verdict until the list actually lands — the
                // summary resolves first and would otherwise flash "All Good!"
                // (or "No attendance recorded") before the data arrives.
                <div className="flex items-center justify-center h-full py-8" aria-busy="true">
                  <Spinner className="w-5 h-5" label="Loading low-attendance list" />
                </div>
              ) : hasAttendanceData ? (
                <EmptyState
                  bare
                  variant="cleared"
                  icon={Target}
                  title="All Good!"
                  description="No students have attendance below 75%."
                  className="h-full"
                />
              ) : (
                <EmptyState
                  bare
                  variant="default"
                  icon={CalendarClock}
                  title="No attendance recorded"
                  description="No attendance was marked for this class and date range."
                  className="h-full"
                />
              )
            ) : (
              <InfiniteScroll
                dataLength={lowAttendance.length}
                next={() => setLowPage(p => p + 1)}
                hasMore={lowHasMore}
                loader={<div className="flex justify-center py-4"><Loader2 className="w-5 h-5 animate-spin text-ink-subtle" /></div>}
                scrollableTarget="low-attendance-scroll-target"
                className="space-y-3"
              >
                {lowAttendance.map((student) => (
                  <div key={student.studentId} className="flex items-center justify-between p-3 rounded-xl bg-red-50/40 border border-red-100/50 hover:bg-red-50 transition-colors">
                    <div>
                      <p className="font-medium text-sm text-ink">{student.name}</p>
                      <p className="text-xs text-red-400">{student.erpId}</p>
                    </div>
                    <div className="bg-surface px-3 py-1 rounded-lg border border-red-100 shadow-surface">
                      <p className="font-bold text-sm text-red-600">{student.attendancePercentage}%</p>
                    </div>
                  </div>
                ))}
              </InfiniteScroll>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
