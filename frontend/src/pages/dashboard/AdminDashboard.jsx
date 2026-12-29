import { useState, useEffect } from 'react';
import InfiniteScroll from 'react-infinite-scroll-component';
import {
  Bell, Send, User, Clock, BookOpen, Calendar,
  Activity, Check, ArrowRight, UploadCloud, UserPlus, UserCheck,
  AlertCircle, DollarSign, ListTodo, ShieldCheck, Edit, Trash2, X
} from 'lucide-react';
import api from '../../lib/api';
import { unwrapPaginated } from '../../lib/unwrapPaginated';
import { toast } from 'sonner';
import PushNotification from '../../components/PushNotification';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import FoldToggle from '../../components/ui/FoldToggle';
import { getGreeting, getCurrentDateText, getActivityIcon, getActivityBg, formatActivityTime } from './utils';

function AttendanceTrendChart({ data }) {
  const activeDays = data.filter(d => d.rate !== null);

  if (activeDays.length === 0) {
    return (
      <div className="bg-surface-subtle rounded-xl p-8 text-center text-ink-muted border border-hairline text-xs font-medium">
        No attendance data recorded in the last 7 days.
      </div>
    );
  }

  const width = 500;
  const height = 150;
  const padding = 20;

  const xMin = padding;
  const xMax = width - padding;
  const yMin = padding;
  const yMax = height - padding;

  const points = activeDays.map((d, index) => {
    const x = activeDays.length > 1
      ? xMin + (index / (activeDays.length - 1)) * (xMax - xMin)
      : (xMin + xMax) / 2;
    const y = yMax - (d.rate / 100) * (yMax - yMin);
    return { x, y, ...d };
  });

  const pathData = points.reduce((acc, p, index) => {
    return acc + (index === 0 ? `M ${p.x} ${p.y}` : ` L ${p.x} ${p.y}`);
  }, '');

  const areaPathData = points.length > 0
    ? `${pathData} L ${points[points.length - 1].x} ${yMax} L ${points[0].x} ${yMax} Z`
    : '';

  return (
    <div className="space-y-3">
      <div className="relative">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
          <defs>
            <linearGradient id="attendanceAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-blue-500)" stopOpacity="0.16" />
              <stop offset="100%" stopColor="var(--color-blue-500)" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          <line x1={xMin} y1={yMin} x2={xMax} y2={yMin} stroke="var(--color-hairline)" strokeWidth={1} strokeDasharray="3 3" />
          <line x1={xMin} y1={(yMin + yMax) / 2} x2={xMax} y2={(yMin + yMax) / 2} stroke="var(--color-hairline)" strokeWidth={1} strokeDasharray="3 3" />
          <line x1={xMin} y1={yMax} x2={xMax} y2={yMax} stroke="var(--color-hairline-strong)" strokeWidth={1} />

          {areaPathData && <path d={areaPathData} fill="url(#attendanceAreaGrad)" className="transition-all duration-500 ease-in-out" />}

          {pathData && (
            <path
              d={pathData}
              fill="none"
              stroke="var(--color-blue-600)"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="transition-all duration-500 ease-in-out"
            />
          )}

          {points.map((p, idx) => (
            <g key={idx} className="group/dot cursor-pointer">
              <circle
                cx={p.x}
                cy={p.y}
                r={4}
                fill="var(--color-surface)"
                stroke="var(--color-blue-600)"
                strokeWidth={2}
                className="transition-all duration-150 group-hover/dot:r-5 group-hover/dot:fill-blue-600"
              />
              <title>{p.date}: {p.rate}%</title>
            </g>
          ))}
        </svg>
      </div>

      <div className="flex justify-between text-2xs font-semibold text-ink-muted uppercase tracking-wider px-1 tabular-nums">
        {points.map((p, idx) => (
          <span key={idx} className="text-center">{p.date.split(',')[0]}</span>
        ))}
      </div>
    </div>
  );
}

export default function AdminDashboard({
  stats,
  calendarStatus,
  notices,
  user,
  navigate,
  title,
  setTitle,
  content,
  setContent,
  targetRoles,
  setTargetRoles,
  posting,
  handlePostNotice,
  isDispatchExpanded,
  setIsDispatchExpanded,
  editingNoticeId,
  resetNoticeForm,
  handleDeleteNotice,
  startEditingNotice,
}) {
  const ACTIVITY_FOLD_COUNT = 5;
  const SNAPSHOT_FOLD_COUNT = 5;
  const NOTICE_FOLD_COUNT = 4;

  const [isActivitiesExpanded, setIsActivitiesExpanded] = useState(false);
  const [activitiesFeed, setActivitiesFeed] = useState(stats?.activities || []);
  const [activitiesPage, setActivitiesPage] = useState(1);
  const [activitiesHasMore, setActivitiesHasMore] = useState((stats?.activities?.length || 0) >= 15);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [isSnapshotExpanded, setIsSnapshotExpanded] = useState(false);
  const [isNoticesExpanded, setIsNoticesExpanded] = useState(false);

  useEffect(() => {
    const initial = stats?.activities || [];
    setActivitiesFeed(initial);
    setActivitiesPage(1);
    setActivitiesHasMore(initial.length >= 15);
  }, [stats?.activities]);

  const loadMoreActivities = async () => {
    if (activitiesLoading || !activitiesHasMore) return;
    setActivitiesLoading(true);
    try {
      const nextPage = activitiesPage + 1;
      const res = await api.get('/dashboard/activities', { params: { page: nextPage, limit: 15 } });
      const { data: rows, pagination } = unwrapPaginated(res);
      setActivitiesFeed((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const merged = [...prev];
        for (const row of rows) {
          if (!seen.has(row.id)) {
            seen.add(row.id);
            merged.push(row);
          }
        }
        return merged;
      });
      setActivitiesPage(pagination?.page || nextPage);
      setActivitiesHasMore(
        pagination ? pagination.page < pagination.totalPages : rows.length >= 15
      );
    } catch (error) {
      console.error('Failed to load more activities:', error);
      // Keep `activitiesHasMore` as-is so the next scroll retries instead of
      // silently truncating the feed on a transient failure.
      toast.error('Couldn\'t load more activity. Scroll again to retry.');
    } finally {
      setActivitiesLoading(false);
    }
  };

  if (!stats) return null;

  const renderNoticeDispatchCard = () => (
    <div className="bg-surface border border-hairline rounded-2xl p-5" id="post-notice">
      <button
        type="button"
        className="w-full flex justify-between items-center cursor-pointer select-none bg-transparent border-0 p-0 text-left"
        onClick={() => setIsDispatchExpanded(!isDispatchExpanded)}
      >
        <h3 className="font-heading font-bold text-ink flex items-center gap-2 text-base">
          <Send className="w-4 h-4 text-blue-600" /> {editingNoticeId ? 'Edit Announcement' : 'Dispatch Announcement'}
        </h3>
        <span className="text-xs text-blue-700 font-semibold bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
          {isDispatchExpanded ? 'Collapse' : 'Compose'}
        </span>
      </button>
      {isDispatchExpanded && (
        <form onSubmit={handlePostNotice} className="space-y-3.5 mt-4">
          <input
            required
            type="text"
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Announcement Title"
            className="w-full border border-hairline rounded-xl px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none bg-surface-subtle transition-colors"
          />
          <textarea
            required
            rows="3"
            value={content}
            onChange={e => setContent(e.target.value)}
            placeholder="Write message contents..."
            className="w-full border border-hairline rounded-xl px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none bg-surface-subtle resize-none transition-colors"
          />
          <div className="space-y-1.5 pt-1">
            <label className="text-xs font-semibold text-ink-secondary">Target Audience</label>
            <div className="flex flex-wrap gap-2">
              {['TEACHER', 'STUDENT', 'ACCOUNTS'].map(role => (
                <label
                  key={role}
                  className={`cursor-pointer px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors flex items-center select-none ${
                    targetRoles.includes(role)
                      ? 'bg-blue-50 border-blue-200 text-blue-800'
                      : 'bg-surface border-hairline text-ink-muted hover:bg-surface-subtle'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="hidden"
                    checked={targetRoles.includes(role)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setTargetRoles([...targetRoles, role]);
                      } else {
                        setTargetRoles(targetRoles.filter(r => r !== role));
                      }
                    }}
                  />
                  {role === 'TEACHER' ? 'Teachers' : role === 'STUDENT' ? 'Students' : 'Accounts'}
                </label>
              ))}
            </div>
            <p className="text-2xs text-ink-muted">Leave all unchecked to notify everyone.</p>
          </div>
          <div className="flex gap-2 pt-1">
            <Button type="submit" loading={posting} className="flex-1">
              <Send className="w-3.5 h-3.5" /> {posting ? (editingNoticeId ? 'Updating...' : 'Dispatching...') : (editingNoticeId ? 'Update Notice' : 'Dispatch Announcement')}
            </Button>
            {editingNoticeId && (
              <Button variant="secondary" onClick={resetNoticeForm}>
                <X className="w-3.5 h-3.5" /> Cancel
              </Button>
            )}
          </div>
        </form>
      )}
    </div>
  );

  // New school onboarding state
  if (stats.isNewSchool) {
    const steps = [
      {
        title: 'Create Classes & Sections',
        desc: 'Define the academic structure and grade levels for your school classes.',
        actionLabel: 'Set Up Classes',
        path: '/academics',
        completed: stats.classCount > 0,
      },
      {
        title: 'Add or Import Teachers',
        desc: 'Create teacher profiles individually or bulk upload using spreadsheets.',
        actionLabel: 'Manage Teachers',
        path: '/admin/users',
        completed: stats.teacherCount > 0,
      },
      {
        title: 'Add or Import Students',
        desc: 'Register student accounts and assign them to specific classes and sections.',
        actionLabel: 'Manage Students',
        path: '/admin/users',
        completed: stats.studentCount > 0,
      },
      {
        title: 'Set Up Class Timetable',
        desc: 'Draft schedule entries connecting classes, subjects, teachers, and time slots.',
        actionLabel: 'Draft Timetable',
        path: '/timetable',
        completed: false,
      },
      {
        title: 'Post Your First Notice',
        desc: 'Publish an administrative announcement visible on all student and teacher panels.',
        actionLabel: 'Publish Notice',
        path: '#post-notice',
        completed: notices.length > 0,
      }
    ];

    return (
      <div className="space-y-6 max-w-5xl mx-auto">
        <div className="bg-surface border border-hairline rounded-2xl p-6 sm:p-7 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <Badge tone="primary" className="mb-2.5">Setup Mode</Badge>
            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-ink tracking-tight">
              {getGreeting()}, School Admin
            </h1>
            <p className="text-ink-muted text-sm mt-1">
              Welcome to <span className="text-blue-700 font-semibold">{user?.schoolName || 'Demo School'}</span>. Let's get your campus running.
            </p>
          </div>
          <div className="text-left md:text-right shrink-0">
            <div className="text-sm font-semibold text-ink">{getCurrentDateText()}</div>
            <div className="text-xs text-ink-muted mt-0.5">Initial Onboarding Checklist</div>
          </div>
        </div>

        <div className="bg-surface border border-hairline rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-5 border-b border-hairline pb-4">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center">
              <ListTodo className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-heading text-lg font-bold text-ink">Campus Setup Checklist</h2>
              <p className="text-xs text-ink-muted">Complete these core steps to fully activate your School Operations dashboard.</p>
            </div>
          </div>

          <div className="space-y-3">
            {steps.map((step, idx) => (
              <div key={idx} className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 bg-surface-subtle rounded-xl border border-hairline gap-4">
                <div className="flex items-start gap-3">
                  <div className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 border ${step.completed ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-surface border-hairline text-ink-muted'}`}>
                    {step.completed ? <Check className="w-3.5 h-3.5" /> : <span className="text-xs font-bold tabular-nums">{idx + 1}</span>}
                  </div>
                  <div>
                    <h3 className={`text-sm font-semibold ${step.completed ? 'text-ink-muted line-through' : 'text-ink'}`}>{step.title}</h3>
                    <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">{step.desc}</p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant={step.completed ? 'secondary' : 'primary'}
                  onClick={() => {
                    if (step.path.startsWith('#')) {
                      setIsDispatchExpanded(true);
                      setTimeout(() => {
                        const el = document.getElementById(step.path.substring(1));
                        if (el) el.scrollIntoView({ behavior: 'smooth' });
                      }, 50);
                    } else {
                      navigate(step.path);
                    }
                  }}
                >
                  {step.actionLabel} <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </div>

        {renderNoticeDispatchCard()}
      </div>
    );
  }

  const hasAttendanceData = stats.attendanceSnapshot && stats.attendanceSnapshot.filter(d => d.rate !== null).length > 0;
  const hasFinancialData = stats.financialSnapshot && (stats.financialSnapshot.feesCollected > 0 || stats.financialSnapshot.pendingFees > 0);
  const hasNotices = notices && notices.length > 0;
  const calTone =
    calendarStatus?.status === 'WORKING' ? 'success' :
    calendarStatus?.status === 'HOLIDAY' ? 'danger' : 'primary';

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <PushNotification />

      {/* Welcome Banner */}
      <div className="bg-surface border border-hairline rounded-2xl p-6 sm:p-7 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-ink tracking-tight">
            {getGreeting()}, {user?.name}
          </h1>
          <p className="text-ink-muted text-sm mt-1">
            Campus overview for <span className="text-blue-700 font-semibold">{user?.schoolName || 'Demo School'}</span>.
          </p>
        </div>
        <div className="text-left shrink-0 flex flex-col items-start md:items-end gap-1.5">
          {calendarStatus && (
            <Badge tone={calTone} dot>
              {calendarStatus.status === 'WORKING' ? 'Working Day' : calendarStatus.status}
              {calendarStatus.reason ? ` • ${calendarStatus.reason}` : ''}
            </Badge>
          )}
          <div className="text-sm font-semibold text-ink">{getCurrentDateText()}</div>
        </div>
      </div>

      {/* School Overview KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 tabular-nums">
        <div className="bg-surface p-4 rounded-2xl border border-hairline flex flex-col justify-between">
          <span className="text-xs font-semibold text-ink-muted">Students</span>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-heading text-2xl font-bold text-ink">{stats.studentCount.toLocaleString()}</span>
            <span className="text-xs text-ink-subtle font-medium">total</span>
          </div>
        </div>

        <div className="bg-surface p-4 rounded-2xl border border-hairline flex flex-col justify-between">
          <span className="text-xs font-semibold text-ink-muted">Teachers</span>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-heading text-2xl font-bold text-ink">{stats.teacherCount.toLocaleString()}</span>
            <span className="text-xs text-ink-subtle font-medium">total</span>
          </div>
        </div>

        <div className="bg-surface p-4 rounded-2xl border border-hairline flex flex-col justify-between">
          <span className="text-xs font-semibold text-ink-muted">Classes</span>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-heading text-2xl font-bold text-ink">{stats.classCount.toLocaleString()}</span>
            <span className="text-xs text-ink-subtle font-medium">grades</span>
          </div>
        </div>

        <div className="bg-surface p-4 rounded-2xl border border-hairline flex flex-col justify-between">
          <span className="text-xs font-semibold text-ink-muted">Attendance</span>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-heading text-2xl font-bold text-ink">
              {stats.attendanceTodayRate > 0 ? `${stats.attendanceTodayRate}%` : (stats.actionCenter.attendancePendingCount > 0 ? 'Pending' : '0%')}
            </span>
            <span className="text-xs text-emerald-700 font-semibold">today</span>
          </div>
        </div>

        <div className="bg-surface p-4 rounded-2xl border border-hairline flex flex-col justify-between">
          <span className="text-xs font-semibold text-emerald-700">Collected Fees</span>
          {stats.feesCollected === 0 && stats.pendingFees === 0 ? (
            <span className="text-xs font-medium text-ink-subtle mt-3.5">No fee records yet</span>
          ) : (
            <div className="mt-3 flex items-baseline gap-0.5">
              <span className="text-sm font-bold text-emerald-700">₹</span>
              <span className="font-heading text-xl font-bold text-emerald-700">
                {stats.feesCollected >= 100000
                  ? `${(stats.feesCollected / 100000).toFixed(2)}L`
                  : stats.feesCollected.toLocaleString('en-IN')}
              </span>
            </div>
          )}
        </div>

        <div className="bg-surface p-4 rounded-2xl border border-hairline flex flex-col justify-between">
          <span className="text-xs font-semibold text-amber-700">Pending Fees</span>
          {stats.feesCollected === 0 && stats.pendingFees === 0 ? (
            <span className="text-xs font-medium text-ink-subtle mt-3.5">No fee records yet</span>
          ) : (
            <div className="mt-3 flex items-baseline gap-0.5">
              <span className="text-sm font-bold text-amber-700">₹</span>
              <span className="font-heading text-xl font-bold text-amber-700">
                {stats.pendingFees >= 100000
                  ? `${(stats.pendingFees / 100000).toFixed(2)}L`
                  : stats.pendingFees.toLocaleString('en-IN')}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* School Operational Snapshot */}
      <div className="bg-surface border border-hairline rounded-2xl p-5">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-hairline pb-3.5 mb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4.5 h-4.5 text-blue-600" />
            <h2 className="font-heading text-base font-bold text-ink">School Operational Snapshot</h2>
          </div>
          {stats.schoolHealth.pendingActionsCount > 0 && (
            <Badge tone="warning">
              <AlertCircle className="w-3.5 h-3.5" /> {stats.schoolHealth.pendingActionsCount} Items Need Attention
            </Badge>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 tabular-nums">
          <div className="p-3 bg-surface-subtle rounded-xl border border-hairline flex flex-col justify-between">
            <span className="text-2xs uppercase tracking-wider text-ink-muted font-semibold">Students</span>
            <span className="text-xs font-bold text-ink mt-1.5">{stats.studentCount.toLocaleString()} active</span>
          </div>
          <div className="p-3 bg-surface-subtle rounded-xl border border-hairline flex flex-col justify-between">
            <span className="text-2xs uppercase tracking-wider text-ink-muted font-semibold">Teachers</span>
            <span className="text-xs font-bold text-ink mt-1.5">{stats.teacherCount.toLocaleString()} active</span>
          </div>
          <div className="p-3 bg-surface-subtle rounded-xl border border-hairline flex flex-col justify-between">
            <span className="text-2xs uppercase tracking-wider text-ink-muted font-semibold">Attendance</span>
            <span className={`text-xs font-bold mt-1.5 ${stats.attendanceTodayRate > 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
              {stats.schoolHealth.attendance}
            </span>
          </div>
          <div className="p-3 bg-surface-subtle rounded-xl border border-hairline flex flex-col justify-between">
            <span className="text-2xs uppercase tracking-wider text-ink-muted font-semibold">Fee Status</span>
            <span className={`text-xs font-bold mt-1.5 ${stats.feesCollected > 0 ? 'text-blue-700' : 'text-ink-muted'}`}>
              {stats.schoolHealth.fees}
            </span>
          </div>
          <div className="p-3 bg-surface-subtle rounded-xl border border-hairline flex flex-col justify-between col-span-2 sm:col-span-1">
            <span className="text-2xs uppercase tracking-wider text-ink-muted font-semibold">Last Import</span>
            <span className="text-xs font-semibold text-ink-secondary mt-1.5 truncate" title={stats.actionCenter.recentImportsText}>
              {stats.actionCenter.recentImportsText.replace('Imported ', '')}
            </span>
          </div>
        </div>
      </div>

      {/* Today's Action Center */}
      <div className="bg-surface border border-hairline rounded-2xl p-5">
        <h2 className="font-heading text-base font-bold text-ink border-b border-hairline pb-3.5 mb-4 flex items-center gap-2">
          <ListTodo className="w-4.5 h-4.5 text-blue-600" /> Today's Action Center
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
          <div className="bg-surface-subtle rounded-xl p-4 border border-hairline flex flex-col justify-between">
            <div>
              <span className="text-xs font-semibold text-ink-muted">Attendance Awaiting</span>
              <h4 className="font-heading text-2xl font-bold text-ink mt-1">{stats.actionCenter.attendancePendingCount}</h4>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                {stats.actionCenter.attendancePendingCount > 0
                  ? `${stats.actionCenter.attendancePendingCount} classes have not yet recorded attendance.`
                  : 'All classes completed.'}
              </p>
            </div>
            {stats.actionCenter.attendancePendingCount > 0 && (
              <button onClick={() => navigate('/attendance')} className="mt-4 text-xs font-semibold text-blue-700 hover:text-blue-800 flex items-center gap-1 bg-transparent border-0 cursor-pointer p-0">
                Mark Attendance <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="bg-surface-subtle rounded-xl p-4 border border-hairline flex flex-col justify-between">
            <div>
              <span className="text-xs font-semibold text-ink-muted">Pending Fee Records</span>
              <h4 className="font-heading text-2xl font-bold text-ink mt-1">{stats.actionCenter.pendingFeeRecordsCount}</h4>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                {stats.actionCenter.pendingFeeRecordsCount > 0
                  ? `${stats.actionCenter.pendingFeeRecordsCount} student fee invoices are awaiting collection.`
                  : 'All fees collected.'}
              </p>
            </div>
            {stats.actionCenter.pendingFeeRecordsCount > 0 && (
              <button onClick={() => navigate('/fees')} className="mt-4 text-xs font-semibold text-blue-700 hover:text-blue-800 flex items-center gap-1 bg-transparent border-0 cursor-pointer p-0">
                Manage Fees <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="bg-surface-subtle rounded-xl p-4 border border-hairline flex flex-col justify-between">
            <div>
              <span className="text-xs font-semibold text-ink-muted">Recent Notices</span>
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center mt-2">
                <Bell className="w-4 h-4" />
              </div>
              <p className="text-xs text-ink font-medium mt-3 leading-snug">
                {stats.actionCenter.recentNoticesText}
              </p>
            </div>
            <button
              onClick={() => {
                const el = document.getElementById('notices-sec');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              className="mt-4 text-xs font-semibold text-blue-700 hover:text-blue-800 flex items-center gap-1 bg-transparent border-0 cursor-pointer p-0"
            >
              View Notice Board <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="bg-surface-subtle rounded-xl p-4 border border-hairline flex flex-col justify-between">
            <div>
              <span className="text-xs font-semibold text-ink-muted">Import Status</span>
              <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center mt-2">
                <UploadCloud className="w-4 h-4" />
              </div>
              <p className="text-xs text-ink font-medium mt-3 leading-snug">
                {stats.actionCenter.recentImportsText}
              </p>
            </div>
            <button onClick={() => navigate('/admin/import')} className="mt-4 text-xs font-semibold text-amber-700 hover:text-amber-800 flex items-center gap-1 bg-transparent border-0 cursor-pointer p-0">
              Import Data Wizard <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Core Content: Split Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3 space-y-6">
          {/* Recent Activity Feed */}
          <div className="bg-surface border border-hairline rounded-2xl p-5">
            <h3 className="font-heading text-base font-bold text-ink border-b border-hairline pb-3.5 mb-5 flex items-center gap-2">
              <Activity className="w-4.5 h-4.5 text-blue-600" /> Recent Campus Activities
            </h3>
            {activitiesFeed.length === 0 ? (
              <div className="p-8 text-center text-ink-muted text-sm">
                No active operations logged today.
              </div>
            ) : (
              <>
                {isActivitiesExpanded ? (
                  <div
                    id="admin-activities-scroll"
                    className="max-h-96 overflow-y-auto custom-scrollbar pr-1.5"
                  >
                    <InfiniteScroll
                      dataLength={activitiesFeed.length}
                      next={loadMoreActivities}
                      hasMore={activitiesHasMore}
                      scrollableTarget="admin-activities-scroll"
                      loader={
                        <div className="py-3 text-center text-xs font-medium text-ink-muted">
                          Loading earlier activities...
                        </div>
                      }
                      endMessage={
                        activitiesFeed.length > ACTIVITY_FOLD_COUNT ? (
                          <div className="pt-3 text-center text-xs text-ink-subtle">
                            You have reached the beginning of logged campus activity.
                          </div>
                        ) : null
                      }
                    >
                      <div className="relative pl-6 space-y-5 border-l border-hairline ml-3">
                        {activitiesFeed.map((act) => (
                          <div key={act.id} className="relative group">
                            <div className={`absolute left-timeline-dot top-0.5 w-6.5 h-6.5 rounded-full border flex items-center justify-center transition-colors ${getActivityBg(act.type)}`}>
                              {getActivityIcon(act.type)}
                            </div>

                            <div className="flex justify-between items-start gap-4">
                              <p className="text-sm text-ink-secondary font-medium leading-relaxed">
                                {act.description}
                              </p>
                              <span className="text-xs font-medium text-ink-muted shrink-0 mt-0.5 tabular-nums">
                                {formatActivityTime(act.timestamp)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </InfiniteScroll>
                  </div>
                ) : (
                  <div className="relative pl-6 space-y-5 border-l border-hairline ml-3">
                    {activitiesFeed.slice(0, ACTIVITY_FOLD_COUNT).map((act) => (
                      <div key={act.id} className="relative group">
                        <div className={`absolute left-timeline-dot top-0.5 w-6.5 h-6.5 rounded-full border flex items-center justify-center transition-colors ${getActivityBg(act.type)}`}>
                          {getActivityIcon(act.type)}
                        </div>

                        <div className="flex justify-between items-start gap-4">
                          <p className="text-sm text-ink-secondary font-medium leading-relaxed">
                            {act.description}
                          </p>
                          <span className="text-xs font-medium text-ink-muted shrink-0 mt-0.5 tabular-nums">
                            {formatActivityTime(act.timestamp)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <FoldToggle
                  isExpanded={isActivitiesExpanded}
                  onToggle={() => setIsActivitiesExpanded((prev) => !prev)}
                  totalCount={activitiesFeed.length}
                  visibleCount={ACTIVITY_FOLD_COUNT}
                  noun="activities"
                  hasMore={activitiesHasMore}
                />
              </>
            )}
          </div>

          {/* Academic Snapshot */}
          <div className="bg-surface border border-hairline rounded-2xl p-5 flex flex-col">
            <h3 className="font-heading text-base font-bold text-ink border-b border-hairline pb-3.5 mb-4 flex items-center gap-2 shrink-0">
              <BookOpen className="w-4.5 h-4.5 text-blue-600" /> Student Class Distribution
            </h3>
            {stats.academicSnapshot.length === 0 ? (
              <div className="p-8 text-center text-ink-muted text-sm">
                No student enrollments registered yet.
              </div>
            ) : (
              <>
                <div className="space-y-3.5 tabular-nums">
                  {(() => {
                    const maxCount = Math.max(...stats.academicSnapshot.map(s => s.studentCount), 1);
                    const visibleSnapshot = isSnapshotExpanded
                      ? stats.academicSnapshot
                      : stats.academicSnapshot.slice(0, SNAPSHOT_FOLD_COUNT);
                    return visibleSnapshot.map((item, idx) => (
                      <div key={idx} className="space-y-1.5">
                        <div className="flex justify-between text-xs font-semibold text-ink">
                          <span>{item.className}</span>
                          <span className="text-ink-muted font-medium">{item.studentCount} student{item.studentCount > 1 ? 's' : ''}</span>
                        </div>
                        <div className="w-full h-2 bg-surface-muted rounded-full overflow-hidden">
                          <div
                            className="h-full bg-blue-600 rounded-full transition-all duration-500"
                            style={{ width: `${(item.studentCount / maxCount) * 100}%` }}
                          />
                        </div>
                      </div>
                    ));
                  })()}
                </div>
                <FoldToggle
                  isExpanded={isSnapshotExpanded}
                  onToggle={() => setIsSnapshotExpanded((prev) => !prev)}
                  totalCount={stats.academicSnapshot.length}
                  visibleCount={SNAPSHOT_FOLD_COUNT}
                  noun="classes"
                />
              </>
            )}
          </div>
        </div>

        <div className="lg:col-span-2 space-y-6">
          {hasAttendanceData && (
            <div className="bg-surface border border-hairline rounded-2xl p-5">
              <div className="flex justify-between items-center border-b border-hairline pb-3.5 mb-4">
                <h3 className="font-heading text-base font-bold text-ink flex items-center gap-2">
                  <Calendar className="w-4.5 h-4.5 text-blue-600" /> Attendance Trends
                </h3>
                <Badge tone="primary">7 Days</Badge>
              </div>
              <AttendanceTrendChart data={stats.attendanceSnapshot} />
            </div>
          )}

          {hasFinancialData && (
            <div className="bg-surface border border-hairline rounded-2xl p-5 tabular-nums">
              <h3 className="font-heading text-base font-bold text-ink border-b border-hairline pb-3.5 mb-4 flex items-center gap-2">
                <DollarSign className="w-4.5 h-4.5 text-emerald-600" /> Financial Operations
              </h3>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl text-center">
                    <span className="text-2xs font-bold uppercase text-emerald-800 tracking-wider">Collected</span>
                    <div className="font-heading text-lg font-bold text-emerald-800 mt-1">₹{stats.feesCollected.toLocaleString('en-IN')}</div>
                  </div>
                  <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl text-center">
                    <span className="text-2xs font-bold uppercase text-amber-800 tracking-wider">Pending</span>
                    <div className="font-heading text-lg font-bold text-amber-800 mt-1">₹{stats.pendingFees.toLocaleString('en-IN')}</div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold text-ink">
                    <span>Fee Collection Progress</span>
                    <span className="text-emerald-700">{stats.financialSnapshot.collectionRate}%</span>
                  </div>
                  <div className="w-full h-2.5 bg-surface-muted rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                      style={{ width: `${stats.financialSnapshot.collectionRate}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {renderNoticeDispatchCard()}
        </div>
      </div>

      {/* Notice Board */}
      {hasNotices && (
        <div className="bg-surface border border-hairline rounded-2xl p-5" id="notices-sec">
          <div className="flex justify-between items-center border-b border-hairline pb-3.5 mb-4">
            <h3 className="font-heading text-base font-bold text-ink flex items-center gap-2">
              <Bell className="w-4.5 h-4.5 text-blue-600" /> Published School Notices
            </h3>
            <span className="text-xs font-semibold text-ink-muted">All Announcements</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(isNoticesExpanded ? notices : notices.slice(0, NOTICE_FOLD_COUNT)).map((notice) => (
              <div key={notice.id} className="p-4 bg-surface-subtle border border-hairline rounded-xl hover:border-hairline-strong transition-colors flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-start gap-3">
                    <h4 className="font-heading text-sm font-bold text-ink leading-snug">{notice.title}</h4>
                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                      {notice.targetRoles?.length > 0 ? notice.targetRoles.map(role => (
                        <Badge key={role} tone="primary">
                          {role}{notice.targetRoles.length === 1 ? ' ONLY' : ''}
                        </Badge>
                      )) : (
                        <Badge tone="neutral">Everyone</Badge>
                      )}
                      {new Date(notice.updatedAt).getTime() - new Date(notice.createdAt).getTime() > 1000 && (
                        <Badge tone="neutral" title="This notice has been edited">Edited</Badge>
                      )}
                      {(user?.role === 'ADMIN' || user?.userId === notice.createdBy || user?.id === notice.createdBy) && (
                        <div className="flex items-center gap-1 ml-1">
                          <button onClick={() => startEditingNotice(notice)} className="p-1 text-ink-muted hover:text-blue-600 hover:bg-blue-50 rounded bg-transparent border-0 cursor-pointer" title="Edit">
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => handleDeleteNotice(notice.id)} className="p-1 text-ink-muted hover:text-red-600 hover:bg-red-50 rounded bg-transparent border-0 cursor-pointer" title="Delete">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-ink-secondary mt-2 whitespace-pre-wrap leading-relaxed line-clamp-4">
                    {notice.content}
                  </p>
                </div>

                <div className="flex items-center text-xs text-ink-muted font-medium pt-3 mt-3 border-t border-hairline">
                  <User className="w-3 h-3 mr-1" />
                  <span className="mr-3">{notice.author?.name}</span>
                  <Clock className="w-3 h-3 mr-1" />
                  <span className="tabular-nums">{new Date(notice.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
            ))}
          </div>
          <FoldToggle
            isExpanded={isNoticesExpanded}
            onToggle={() => setIsNoticesExpanded((prev) => !prev)}
            totalCount={notices.length}
            visibleCount={NOTICE_FOLD_COUNT}
            noun="notices"
          />
        </div>
      )}

      {/* Quick Actions Shortcut Dashboard */}
      <div className="bg-surface border border-hairline rounded-2xl p-5">
        <h3 className="font-heading text-base font-bold text-ink border-b border-hairline pb-3.5 mb-4 flex items-center gap-2">
          <Activity className="w-4.5 h-4.5 text-blue-600" /> Administrative Shortcuts
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <button onClick={() => navigate('/admin/users')} className="p-4 bg-surface-subtle border border-hairline rounded-xl hover:border-blue-300 hover:bg-blue-50/40 transition-colors flex flex-col items-center justify-center gap-2 text-center cursor-pointer">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center"><UserPlus className="w-4 h-4" /></div>
            <span className="text-xs font-semibold text-ink">Add Student</span>
          </button>
          <button onClick={() => navigate('/admin/users')} className="p-4 bg-surface-subtle border border-hairline rounded-xl hover:border-emerald-300 hover:bg-emerald-50/40 transition-colors flex flex-col items-center justify-center gap-2 text-center cursor-pointer">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center"><UserCheck className="w-4 h-4" /></div>
            <span className="text-xs font-semibold text-ink">Add Teacher</span>
          </button>
          <button
            onClick={() => {
              setIsDispatchExpanded(true);
              setTimeout(() => {
                const el = document.getElementById('post-notice');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }, 100);
            }}
            className="p-4 bg-surface-subtle border border-hairline rounded-xl hover:border-blue-300 hover:bg-blue-50/40 transition-colors flex flex-col items-center justify-center gap-2 text-center cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center"><Bell className="w-4 h-4" /></div>
            <span className="text-xs font-semibold text-ink">Create Notice</span>
          </button>
          <button onClick={() => navigate('/admin/import')} className="p-4 bg-surface-subtle border border-hairline rounded-xl hover:border-amber-300 hover:bg-amber-50/40 transition-colors flex flex-col items-center justify-center gap-2 text-center cursor-pointer">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center"><UploadCloud className="w-4 h-4" /></div>
            <span className="text-xs font-semibold text-ink">Import Data</span>
          </button>
          <button onClick={() => navigate('/academics')} className="p-4 bg-surface-subtle border border-hairline rounded-xl hover:border-blue-300 hover:bg-blue-50/40 transition-colors flex flex-col items-center justify-center gap-2 text-center cursor-pointer">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center"><BookOpen className="w-4 h-4" /></div>
            <span className="text-xs font-semibold text-ink">Manage Classes</span>
          </button>
          <button onClick={() => navigate('/timetable')} className="p-4 bg-surface-subtle border border-hairline rounded-xl hover:border-blue-300 hover:bg-blue-50/40 transition-colors flex flex-col items-center justify-center gap-2 text-center cursor-pointer">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center"><Calendar className="w-4 h-4" /></div>
            <span className="text-xs font-semibold text-ink">Manage Timetable</span>
          </button>
        </div>
      </div>
    </div>
  );
}
