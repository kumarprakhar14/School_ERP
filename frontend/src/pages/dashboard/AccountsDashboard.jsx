import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import InfiniteScroll from 'react-infinite-scroll-component';
import api from '../../lib/api';
import { unwrapPaginated } from '../../lib/unwrapPaginated';
import useAuthStore from '../../store/authStore';
import { 
  DollarSign, AlertCircle, TrendingUp, CreditCard, Clock, 
  CheckCircle, ChevronRight, FileText, Bell, Activity, AlertTriangle, ListTodo
} from 'lucide-react';
import { toast } from 'sonner';
import ResponsiveTable from '../../components/ui/ResponsiveTable';
import PushNotification from '../../components/PushNotification';
import Badge from '../../components/ui/Badge';
import EmptyState from '../../components/ui/EmptyState';
import FoldToggle from '../../components/ui/FoldToggle';
import RoleGuideButton from '../../components/ui/RoleGuideButton';
import OnboardingChecklist from '../../components/dashboard/OnboardingChecklist';
import { DashboardSkeleton } from '../../components/ui/Skeleton';
import academicCalendarApi from '../../services/api/academicCalendar';

function CollectionTrendChart({ data }) {
  if (!data || data.length === 0) {
    // Quiet placeholder instead of a blank slot — absence of collections is
    // data, not a rendering gap.
    return <p className="text-2xs font-medium text-ink-subtle text-center w-full">No data</p>;
  }
  const max = Math.max(...data.map(d => d.amount));
  
  return (
    <div className="flex items-end justify-between h-12 w-full mt-2 gap-1">
      {data.map((week, idx) => {
        const height = max > 0 ? (week.amount / max) * 100 : 0;
        return (
          <div key={idx} className="relative flex-1 flex flex-col justify-end group">
            <div 
              className="bg-emerald-500 rounded-t-sm w-full transition-all duration-500 ease-in-out hover:bg-emerald-600"
              style={{ height: `${Math.max(5, height)}%` }}
            ></div>
            <div className="bg-ink text-white text-2xs py-1 px-2 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10 pointer-events-none tabular-nums">
              {week.name}: ₹{(week.amount / 100).toLocaleString('en-IN')}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function AccountsDashboard() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isNoticeOpen, setIsNoticeOpen] = useState(false);

  const fetchDashboardStats = async () => {
    try {
      const [response, calRes] = await Promise.all([
        api.get('/dashboard/accounts'),
        academicCalendarApi.getTodayStatus().catch(() => null)
      ]);
      setData({ ...response.data, calendarStatus: calRes?.data || null });
    } catch (error) {
      console.error('Failed to fetch accounts dashboard:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardStats();
  }, []);

  const ACTIVITY_FOLD_COUNT = 5;
  const [isActivitiesExpanded, setIsActivitiesExpanded] = useState(false);
  const [activitiesFeed, setActivitiesFeed] = useState([]);
  const [activitiesPage, setActivitiesPage] = useState(1);
  const [activitiesHasMore, setActivitiesHasMore] = useState(false);
  const [activitiesLoading, setActivitiesLoading] = useState(false);

  useEffect(() => {
    const initial = data?.recentActivity || [];
    setActivitiesFeed(initial);
    setActivitiesPage(1);
    setActivitiesHasMore(initial.length >= 15);
  }, [data?.recentActivity]);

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
      console.error('Failed to load more accounts activity:', error);
      // Keep `activitiesHasMore` as-is so the next scroll retries instead of
      // silently truncating the feed on a transient failure.
      toast.error('Couldn\'t load more activity. Scroll again to retry.');
    } finally {
      setActivitiesLoading(false);
    }
  };

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (!data) {
    return (
      <EmptyState
        variant="error"
        icon={AlertTriangle}
        title="Couldn't load your accounts dashboard"
        description="This is usually temporary — check your connection and try again."
        onRetry={fetchDashboardStats}
        className="min-h-empty-sm"
      />
    );
  }

  // First-use signal: nothing has been invoiced or collected yet, so the KPI grid
  // would only show zeros — guide the accounts officer instead.
  const isNewFeesSetup = (data.kpis?.totalCollected ?? 0) === 0 && (data.pendingInvoices?.length ?? 0) === 0;

  // Formatting helpers
  const formatMoney = (cents) => `₹${(cents / 100).toLocaleString('en-IN')}`;
  const formatMoneyCompact = (cents) => {
    const rupees = cents / 100;
    if (rupees >= 100000) return `₹${(rupees / 100000).toFixed(2)}L`;
    if (rupees >= 1000) return `₹${(rupees / 1000).toFixed(1)}K`;
    return `₹${rupees.toFixed(0)}`;
  };

  const getHealthColors = (status) => {
    switch (status) {
      case 'Healthy': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
      case 'Needs Attention': return 'bg-amber-100 text-amber-700 border-amber-200';
      case 'Critical': return 'bg-red-100 text-red-700 border-red-200';
      case 'Active': return 'bg-blue-100 text-blue-700 border-blue-200';
      default: return 'bg-surface-muted text-ink-secondary border-hairline';
    }
  };

  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  
  // Progress bar calculation for Collection Snapshot
  const snap = data.collectionSnapshot;
  const totalSnap = snap.paidAmount + snap.outstandingAmount + snap.overdueAmount;
  const paidPct = totalSnap > 0 ? (snap.paidAmount / totalSnap) * 100 : 0;
  const outPct = totalSnap > 0 ? (snap.outstandingAmount / totalSnap) * 100 : 0;
  const overPct = totalSnap > 0 ? (snap.overdueAmount / totalSnap) * 100 : 0;

  return (
    <div className="space-y-6 pb-12 max-w-6xl mx-auto">
      <PushNotification />

      {/* Welcome Banner */}
      <div className="bg-surface border border-hairline rounded-2xl p-6 sm:p-7 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-ink tracking-tight">
            Good {new Date().getHours() < 12 ? 'Morning' : new Date().getHours() < 17 ? 'Afternoon' : 'Evening'}, {user?.name || 'Accounts Officer'}
          </h1>
          <p className="text-ink-muted text-sm mt-1">
            Fee collection workspace for <span className="text-blue-700 font-semibold">{user?.schoolName || 'Demo School'}</span>.
          </p>
        </div>
        <div className="text-left shrink-0 flex flex-col items-start md:items-end gap-1.5">
          {data?.calendarStatus && (
            <Badge
              tone={
                data.calendarStatus.status === 'WORKING' ? 'success' :
                data.calendarStatus.status === 'HOLIDAY' ? 'danger' : 'primary'
              }
              dot
            >
              {data.calendarStatus.status === 'WORKING' ? 'Working Day' : data.calendarStatus.status}
              {data.calendarStatus.reason ? ` • ${data.calendarStatus.reason}` : ''}
            </Badge>
          )}
          <div className="text-sm font-semibold text-ink">{today}</div>
        </div>
      </div>

      {/* First-use onboarding: fee billing has not started at this school yet */}
      {isNewFeesSetup && (
        <>
          <OnboardingChecklist
            icon={ListTodo}
            title="Fees Setup Checklist"
            subtitle="Fee billing hasn't started at your school yet. Here's how to get collections running."
            steps={[
              {
                title: 'Students and classes are in place',
                desc: 'Your admin registers students and builds classes — fee invoicing needs them first.',
              },
              {
                title: 'Create or import fee invoices',
                desc: 'Generate invoices per student, or bulk-upload a fee sheet from the Fees workspace.',
                actionLabel: 'Open Fees',
                path: '/fees',
              },
              {
                title: 'Record payments and verify UPI proofs',
                desc: 'Log manual payments and approve UPI submissions from students.',
                actionLabel: 'Open Fees',
                path: '/fees',
              },
              {
                title: 'Run your first collection report',
                desc: 'Track collection rate, outstanding amounts, and defaulters over any period.',
                actionLabel: 'Open Reports',
                path: '/reports',
              },
            ]}
          />
          <div className="flex justify-center">
            <RoleGuideButton label="Open the Accounts Guide" />
          </div>
        </>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-surface rounded-2xl p-5 border border-hairline flex flex-col">
          <div className="flex justify-between items-start mb-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <TrendingUp className="w-4.5 h-4.5" />
            </div>
          </div>
          <p className="text-xs font-semibold text-ink-muted">Total Collected</p>
          <h3 className="font-heading text-2xl font-bold text-ink mt-1">{formatMoney(data.kpis.totalCollected)}</h3>
        </div>

        <div className="bg-surface rounded-2xl p-5 border border-hairline flex flex-col">
          <div className="flex justify-between items-start mb-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700">
              <Clock className="w-4.5 h-4.5" />
            </div>
          </div>
          <p className="text-xs font-semibold text-ink-muted">Total Outstanding</p>
          <h3 className="font-heading text-2xl font-bold text-ink mt-1">{formatMoney(data.kpis.totalOutstanding)}</h3>
        </div>

        <div className="bg-surface rounded-2xl p-5 border border-hairline flex flex-col">
          <div className="flex justify-between items-start mb-3">
            <div className="w-9 h-9 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center text-red-700">
              <AlertCircle className="w-4.5 h-4.5" />
            </div>
          </div>
          <p className="text-xs font-semibold text-ink-muted">Overdue Invoices</p>
          <h3 className="font-heading text-2xl font-bold text-ink mt-1">{data.kpis.overdueCount}</h3>
        </div>

        <div className="bg-surface rounded-2xl p-5 border border-hairline flex flex-col">
          <div className="flex justify-between items-start mb-1">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700">
              <CreditCard className="w-4.5 h-4.5" />
            </div>
            <span className="text-xs font-semibold text-ink-muted">This Month</span>
          </div>
          <div className="flex-1 flex flex-col justify-end">
            <p className="text-xs font-semibold text-ink-muted mt-3">Payments Received</p>
            <div className="flex items-end justify-between">
              <h3 className="font-heading text-2xl font-bold text-ink mt-1">{data.kpis.paymentsThisMonthCount}</h3>
              <div className="w-16">
                <CollectionTrendChart data={data.collectionTrend} />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Collection Health Status */}
            <div className="bg-surface rounded-2xl p-5 border border-hairline">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-heading text-base font-bold text-ink flex items-center">
                  <Activity className="w-4.5 h-4.5 mr-2 text-emerald-600" /> Collection Health
                </h2>
              </div>
              <div className="space-y-2.5">
                <div className="flex justify-between items-center p-3 rounded-xl bg-surface-subtle border border-hairline">
                  <span className="text-sm font-medium text-ink-secondary tabular-nums">Collection Rate ({data.health.collectionRate}%)</span>
                  <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${getHealthColors(data.health.collectionRateStatus)}`}>
                    {data.health.collectionRateStatus}
                  </span>
                </div>
                <div className="flex justify-between items-center p-3 rounded-xl bg-surface-subtle border border-hairline">
                  <span className="text-sm font-medium text-ink-secondary">Outstanding Invoices</span>
                  <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${getHealthColors(data.health.outstandingInvoicesStatus)}`}>
                    {data.health.outstandingInvoicesStatus}
                  </span>
                </div>
                <div className="flex justify-between items-center p-3 rounded-xl bg-surface-subtle border border-hairline">
                  <span className="text-sm font-medium text-ink-secondary">Recent Activity</span>
                  <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${getHealthColors(data.health.recentActivityStatus)}`}>
                    {data.health.recentActivityStatus}
                  </span>
                </div>
              </div>
            </div>

            {/* Today's Priorities */}
            <div className="bg-surface rounded-2xl p-5 border border-hairline">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-heading text-base font-bold text-ink flex items-center">
                  <CheckCircle className="w-4.5 h-4.5 mr-2 text-amber-600" /> Today's Priorities
                </h2>
              </div>
              <div className="space-y-2.5 tabular-nums">
                <button onClick={() => navigate('/fees')} className="w-full flex justify-between items-center p-3 rounded-xl bg-red-50/70 hover:bg-red-50 border border-red-200 transition-colors group text-left cursor-pointer">
                  <div className="flex items-center">
                    <div className="w-8 h-8 rounded-lg bg-surface flex items-center justify-center mr-3 text-red-700 font-bold border border-red-200">
                      {data.priorities.overdueInvoices}
                    </div>
                    <span className="text-sm font-semibold text-red-900">Overdue Invoices</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-red-600" />
                </button>
                <button onClick={() => navigate('/fees')} className="w-full flex justify-between items-center p-3 rounded-xl bg-amber-50/70 hover:bg-amber-50 border border-amber-200 transition-colors group text-left cursor-pointer">
                  <div className="flex items-center">
                    <div className="w-8 h-8 rounded-lg bg-surface flex items-center justify-center mr-3 text-amber-700 font-bold border border-amber-200">
                      {data.priorities.invoicesDueToday}
                    </div>
                    <span className="text-sm font-semibold text-amber-900">Invoices Due Today</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-amber-600" />
                </button>
                <button onClick={() => navigate('/fees')} className="w-full flex justify-between items-center p-3 rounded-xl bg-emerald-50/70 hover:bg-emerald-50 border border-emerald-200 transition-colors group text-left cursor-pointer">
                  <div className="flex items-center">
                    <div className="w-8 h-8 rounded-lg bg-surface flex items-center justify-center mr-3 text-emerald-700 font-bold border border-emerald-200">
                      {data.priorities.paymentsReceivedToday}
                    </div>
                    <span className="text-sm font-semibold text-emerald-900">Payments Received Today</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-emerald-600" />
                </button>
              </div>
            </div>
          </div>

          {/* Pending Invoice Overview */}
          <div className="bg-surface rounded-2xl border border-hairline overflow-hidden">
            <div className="px-5 py-4 border-b border-hairline flex justify-between items-center bg-surface-subtle">
              <h2 className="font-heading text-base font-bold text-ink">Pending Invoice Overview</h2>
              <button onClick={() => navigate('/fees')} className="text-xs font-semibold text-blue-700 hover:text-blue-800 flex items-center transition-colors cursor-pointer bg-transparent border-0">
                View All <ChevronRight className="w-4 h-4 ml-0.5" />
              </button>
            </div>
            {data.pendingInvoices.length > 0 ? (
              <div>
                <ResponsiveTable
                  data={data.pendingInvoices}
                  keyExtractor={(item) => item.id}
                  emptyMessage="No pending invoices at the moment."
                  emptyIcon={FileText}
                  columns={[
                    {
                      header: 'Student',
                      render: (inv) => (
                        <div>
                          <p className="font-semibold text-ink text-sm">{inv.studentName}</p>
                          <p className="text-xs text-ink-muted font-mono mt-0.5">{inv.erpId}</p>
                        </div>
                      )
                    },
                    {
                      header: 'Invoice Amount',
                      render: (inv) => (
                        <span className="font-mono font-medium text-ink-secondary text-sm tabular-nums">
                          {formatMoney(inv.totalAmount)}
                        </span>
                      )
                    },
                    {
                      header: 'Outstanding',
                      render: (inv) => (
                        <span className="font-mono font-bold text-ink text-sm tabular-nums">
                          {formatMoney(inv.outstandingAmount)}
                        </span>
                      )
                    },
                    {
                      header: 'Status',
                      render: (inv) => (
                        inv.isOverdue ? (
                          <Badge tone="danger">Overdue</Badge>
                        ) : (
                          <Badge tone="warning">Pending</Badge>
                        )
                      )
                    }
                  ]}
                  renderMobileCard={(inv) => (
                    <div className="bg-surface rounded-2xl border border-hairline p-4 space-y-3">
                      <div className="flex justify-between items-start border-b border-hairline pb-3">
                        <div>
                          <h3 className="font-semibold text-ink">{inv.studentName}</h3>
                          <p className="text-xs text-ink-muted font-mono">ID: {inv.erpId}</p>
                        </div>
                        <div>
                          {inv.isOverdue ? (
                            <Badge tone="danger">Overdue</Badge>
                          ) : (
                            <Badge tone="warning">Pending</Badge>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-sm tabular-nums">
                        <div><span className="text-ink-muted text-xs block">Invoice Amount</span><span className="font-mono font-medium text-ink-secondary">{formatMoney(inv.totalAmount)}</span></div>
                        <div><span className="text-ink-muted text-xs block">Outstanding</span><span className="font-mono font-bold text-ink">{formatMoney(inv.outstandingAmount)}</span></div>
                      </div>
                    </div>
                  )}
                />
              </div>
            ) : (
              <div className="p-8 text-center text-ink-muted text-sm">No pending invoices at the moment.</div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div className="space-y-6">
          {/* Quick Actions */}
          <div className="bg-surface rounded-2xl p-5 border border-hairline">
            <h2 className="font-heading text-base font-bold text-ink mb-4">Quick Actions</h2>
            <div className="grid grid-cols-2 gap-3">
              <button onClick={() => navigate('/fees')} className="flex flex-col items-center justify-center p-4 rounded-xl bg-surface-subtle border border-hairline hover:border-emerald-300 hover:bg-emerald-50/40 transition-colors cursor-pointer">
                <DollarSign className="w-5 h-5 text-emerald-600 mb-2" />
                <span className="text-xs font-semibold text-ink">Record Payment</span>
              </button>
              <button onClick={() => navigate('/fees')} className="flex flex-col items-center justify-center p-4 rounded-xl bg-surface-subtle border border-hairline hover:border-amber-300 hover:bg-amber-50/40 transition-colors cursor-pointer">
                <Clock className="w-5 h-5 text-amber-600 mb-2" />
                <span className="text-xs font-semibold text-ink text-center">View Outstanding</span>
              </button>
              <button onClick={() => navigate('/fees')} className="flex flex-col items-center justify-center p-4 rounded-xl bg-surface-subtle border border-hairline hover:border-blue-300 hover:bg-blue-50/40 transition-colors cursor-pointer">
                <FileText className="w-5 h-5 text-blue-600 mb-2" />
                <span className="text-xs font-semibold text-ink">Generate Invoice</span>
              </button>
              <button onClick={() => navigate('/reports')} className="flex flex-col items-center justify-center p-4 rounded-xl bg-surface-subtle border border-hairline hover:border-blue-300 hover:bg-blue-50/40 transition-colors cursor-pointer">
                <Activity className="w-5 h-5 text-blue-600 mb-2" />
                <span className="text-xs font-semibold text-ink">Fee Reports</span>
              </button>
            </div>
          </div>

          {/* Collection Snapshot */}
          <div className="bg-surface rounded-2xl p-5 border border-hairline tabular-nums">
            <h2 className="font-heading text-base font-bold text-ink mb-4">Collection Snapshot</h2>
            {totalSnap > 0 ? (
              <div className="space-y-5">
                <div className="h-2.5 w-full bg-surface-muted rounded-full overflow-hidden flex">
                  <div style={{ width: `${paidPct}%` }} className="bg-emerald-500 h-full" title={`Paid: ${formatMoney(snap.paidAmount)}`}></div>
                  <div style={{ width: `${outPct}%` }} className="bg-amber-400 h-full" title={`Outstanding: ${formatMoney(snap.outstandingAmount)}`}></div>
                  <div style={{ width: `${overPct}%` }} className="bg-red-500 h-full" title={`Overdue: ${formatMoney(snap.overdueAmount)}`}></div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="text-center">
                    <div className="flex items-center justify-center mb-1">
                      <div className="w-2 h-2 rounded-full bg-emerald-500 mr-1.5"></div>
                      <span className="text-xs text-ink-muted font-medium">Paid</span>
                    </div>
                    <p className="text-sm font-bold text-ink">{formatMoneyCompact(snap.paidAmount)}</p>
                  </div>
                  <div className="text-center">
                    <div className="flex items-center justify-center mb-1">
                      <div className="w-2 h-2 rounded-full bg-amber-400 mr-1.5"></div>
                      <span className="text-xs text-ink-muted font-medium">Pending</span>
                    </div>
                    <p className="text-sm font-bold text-ink">{formatMoneyCompact(snap.outstandingAmount)}</p>
                  </div>
                  <div className="text-center">
                    <div className="flex items-center justify-center mb-1">
                      <div className="w-2 h-2 rounded-full bg-red-500 mr-1.5"></div>
                      <span className="text-xs text-ink-muted font-medium">Overdue</span>
                    </div>
                    <p className="text-sm font-bold text-ink">{formatMoneyCompact(snap.overdueAmount)}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center text-sm text-ink-muted py-4">No collection data yet.</div>
            )}
          </div>

          {/* Notice Peek */}
          <div className="bg-surface rounded-2xl border border-hairline overflow-hidden">
            <button
              onClick={() => setIsNoticeOpen(!isNoticeOpen)}
              className="w-full px-5 py-4 flex items-center justify-between hover:bg-surface-subtle transition-colors cursor-pointer bg-transparent border-0"
            >
              <div className="flex items-center">
                <Bell className={`w-4.5 h-4.5 mr-2.5 ${data.notices.length > 0 ? 'text-blue-600' : 'text-ink-muted'}`} />
                <h2 className="font-heading text-base font-bold text-ink">Notices</h2>
              </div>
              <div className="flex items-center">
                {data.notices.length > 0 && !isNoticeOpen && (
                  <Badge tone="primary" className="mr-2.5 tabular-nums">{data.notices.length} New</Badge>
                )}
                <ChevronRight className={`w-4 h-4 text-ink-muted transition-transform duration-200 ${isNoticeOpen ? 'rotate-90' : ''}`} />
              </div>
            </button>

            <div className={`transition-all duration-200 ease-in-out ${isNoticeOpen ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'} overflow-hidden`}>
              <div className="px-5 pb-4 space-y-2.5 border-t border-hairline pt-3">
                {data.notices.length > 0 ? (
                  data.notices.map(notice => (
                    <div key={notice.id} className="p-3 bg-surface-subtle rounded-xl border border-hairline">
                      <p className="font-semibold text-sm text-ink">{notice.title}</p>
                      <p className="text-xs text-ink-muted mt-1">{new Date(notice.createdAt).toLocaleDateString()}</p>
                    </div>
                  ))
                ) : (
                  <div className="p-3 bg-surface-subtle rounded-xl border border-hairline text-center">
                    <p className="text-sm text-ink-muted">No recent notices published.</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Recent Financial Activity */}
          <div className="bg-surface rounded-2xl p-5 border border-hairline">
            <h2 className="font-heading text-base font-bold text-ink mb-4">Recent Activity</h2>
            {activitiesFeed.length > 0 ? (
              <>
                {isActivitiesExpanded ? (
                  <div
                    id="accounts-activities-scroll"
                    className="max-h-96 overflow-y-auto custom-scrollbar pr-1.5"
                  >
                    <InfiniteScroll
                      dataLength={activitiesFeed.length}
                      next={loadMoreActivities}
                      hasMore={activitiesHasMore}
                      scrollableTarget="accounts-activities-scroll"
                      loader={
                        <div className="py-3 text-center text-xs font-medium text-ink-muted">
                          Loading earlier activity...
                        </div>
                      }
                      endMessage={
                        activitiesFeed.length > ACTIVITY_FOLD_COUNT ? (
                          <div className="pt-3 text-center text-xs text-ink-subtle">
                            You have reached the beginning of recorded financial activity.
                          </div>
                        ) : null
                      }
                    >
                      <div className="space-y-4">
                        {activitiesFeed.map((activity, idx) => (
                          <div key={activity.id} className="flex relative">
                            {idx !== activitiesFeed.length - 1 && (
                              <div className="absolute left-4 top-8 bottom-timeline-tail w-px bg-hairline"></div>
                            )}
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 z-10 border border-hairline
                              ${activity.type === 'PAYMENT_RECEIVED' ? 'bg-emerald-50 text-emerald-700' :
                                activity.type === 'INVOICE_GENERATED' ? 'bg-blue-50 text-blue-700' :
                                'bg-surface-muted text-ink-secondary'}
                            `}>
                              {activity.type === 'PAYMENT_RECEIVED' && <DollarSign className="w-4 h-4" />}
                              {activity.type === 'INVOICE_GENERATED' && <FileText className="w-4 h-4" />}
                              {(activity.type === 'FEE_STRUCTURE_CREATED' || activity.type === 'FEE_STRUCTURE_UPDATED') && <Activity className="w-4 h-4" />}
                            </div>
                            <div className="ml-3 pb-1">
                              <p className="text-sm text-ink leading-snug">{activity.description}</p>
                              <p className="text-xs text-ink-muted mt-1">
                                {new Date(activity.timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </InfiniteScroll>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {activitiesFeed.slice(0, ACTIVITY_FOLD_COUNT).map((activity, idx, arr) => (
                      <div key={activity.id} className="flex relative">
                        {idx !== arr.length - 1 && (
                          <div className="absolute left-4 top-8 bottom-timeline-tail w-px bg-hairline"></div>
                        )}
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 z-10 border border-hairline
                          ${activity.type === 'PAYMENT_RECEIVED' ? 'bg-emerald-50 text-emerald-700' :
                            activity.type === 'INVOICE_GENERATED' ? 'bg-blue-50 text-blue-700' :
                            'bg-surface-muted text-ink-secondary'}
                        `}>
                          {activity.type === 'PAYMENT_RECEIVED' && <DollarSign className="w-4 h-4" />}
                          {activity.type === 'INVOICE_GENERATED' && <FileText className="w-4 h-4" />}
                          {(activity.type === 'FEE_STRUCTURE_CREATED' || activity.type === 'FEE_STRUCTURE_UPDATED') && <Activity className="w-4 h-4" />}
                        </div>
                        <div className="ml-3 pb-1">
                          <p className="text-sm text-ink leading-snug">{activity.description}</p>
                          <p className="text-xs text-ink-muted mt-1">
                            {new Date(activity.timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                          </p>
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
            ) : (
              <div className="text-center text-sm text-ink-muted py-4">No recent activity recorded.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
