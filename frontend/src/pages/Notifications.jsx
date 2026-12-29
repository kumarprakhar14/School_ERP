import { useState, useEffect } from 'react';
import api from '../lib/api';
import { Bell, Clock, CheckCircle2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { resolveNotificationRoute } from '../lib/resolveNotificationRoute';
import useAuthStore from '../store/authStore';
import InfiniteScroll from 'react-infinite-scroll-component';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import { TableSkeleton } from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';

const groupNotifications = (notifications) => {
  const groups = {
    'Today': [],
    'Yesterday': [],
    'This Week': [],
    'Older': []
  };

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterdayStart = new Date(todayStart);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);
  const weekStart = new Date(todayStart);
  weekStart.setDate(weekStart.getDate() - 7);

  (Array.isArray(notifications) ? notifications : []).forEach(n => {
    const d = new Date(n.createdAt);
    if (d >= todayStart) {
      groups['Today'].push(n);
    } else if (d >= yesterdayStart) {
      groups['Yesterday'].push(n);
    } else if (d >= weekStart) {
      groups['This Week'].push(n);
    } else {
      groups['Older'].push(n);
    }
  });

  return groups;
};

export default function Notifications() {
  const { user } = useAuthStore();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [markingRead, setMarkingRead] = useState(false);
  const [error, setError] = useState(false);

  const fetchHistory = async (pageNum = 1) => {
    try {
      const res = await api.get(`/notifications?page=${pageNum}&limit=20`);
      const newNotifs = Array.isArray(res.data?.notifications) ? res.data.notifications : [];
      const totalPages = res.data?.pagination?.totalPages ?? 1;

      if (pageNum === 1) {
        setNotifications(newNotifs);
      } else {
        setNotifications(prev => [...prev, ...newNotifs]);
      }

      setHasMore(pageNum < totalPages);
      setError(false);
    } catch (err) {
      console.error('Failed to fetch notification history', err);
      setError(true);
      toast.error(err.response?.data?.message || 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory(page);
  }, [page]);

  const handleMarkAllRead = async () => {
    setMarkingRead(true);
    try {
      await api.put('/notifications/read');
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    } catch (error) {
      console.error('Failed to mark all as read', error);
      toast.error('Could not update notification');
    } finally {
      setMarkingRead(false);
    }
  };

  const grouped = groupNotifications(notifications);

  return (
    <div className="max-w-4xl mx-auto pb-8">
      <PageHeader
        backTo={-1}
        title="Notification Center"
        subtitle="Your recent alerts, notices, and campus reminders."
        actions={
          notifications.some(n => !n.isRead) && (
            <Button variant="secondary" onClick={handleMarkAllRead} loading={markingRead}>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              {markingRead ? 'Marking...' : 'Mark all as read'}
            </Button>
          )
        }
      />

      {loading && page === 1 ? (
        <TableSkeleton rows={5} columns={3} />
      ) : notifications.length === 0 ? (
        error ? (
          <EmptyState
            variant="error"
            icon={AlertTriangle}
            title="Couldn't load notifications"
            description="This is usually temporary — check your connection and try again."
            onRetry={() => fetchHistory(page)}
          />
        ) : (
          <EmptyState
            icon={Bell}
            title="It's quiet here"
            description="You don't have any notifications yet. New notices, assignments, and fee updates will appear here."
          />
        )
      ) : (
        <div className="bg-surface rounded-2xl border border-hairline overflow-hidden">
          <InfiniteScroll
            dataLength={notifications.length}
            next={() => setPage(p => p + 1)}
            hasMore={hasMore}
            scrollableTarget="app-scroll-container"
            loader={
              <div className="p-4 text-center text-xs font-semibold text-ink-muted border-t border-hairline">
                Loading older notifications...
              </div>
            }
            style={{ overflow: 'visible' }}
            className="divide-y divide-hairline/70"
          >
            {Object.entries(grouped).map(([label, items]) => {
              if (items.length === 0) return null;

              return (
                <div key={label} className="p-0">
                  <div className="px-5 py-2.5 bg-surface-subtle border-b border-hairline sticky top-0 z-10">
                    <h3 className="text-2xs font-bold uppercase tracking-wider text-ink-muted">{label}</h3>
                  </div>
                  <div className="divide-y divide-hairline/60">
                    {items.map(n => {
                      const route = resolveNotificationRoute(n.entityType, n.entityId, user?.role);
                      return (
                        <Link
                          key={n.id}
                          to={route}
                          onClick={async () => {
                            if (!n.isRead) {
                              try {
                                await api.put('/notifications/read', { ids: [n.id] });
                                setNotifications(prev =>
                                  prev.map(x => x.id === n.id ? { ...x, isRead: true } : x)
                                );
                              } catch (err) {
                                console.error('Failed to mark notification as read', err);
                                toast.error('Could not update notification');
                              }
                            }
                          }}
                          className={`px-5 py-4 transition-colors hover:bg-surface-subtle flex gap-4 items-start ${!n.isRead ? 'bg-blue-50/40' : ''}`}
                        >
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${!n.isRead ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-surface-muted border-hairline text-ink-muted'}`}>
                            <Bell className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-start gap-4">
                              <h4 className={`text-sm font-semibold mb-1 leading-snug ${!n.isRead ? 'text-ink' : 'text-ink-secondary'}`}>
                                {n.title}
                              </h4>
                              <div className="flex items-center shrink-0 text-xs font-medium text-ink-muted whitespace-nowrap tabular-nums">
                                <Clock className="w-3.5 h-3.5 mr-1 text-ink-subtle" />
                                {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </div>
                            </div>
                            <p className={`text-sm leading-relaxed ${!n.isRead ? 'text-ink-secondary' : 'text-ink-muted'}`}>
                              {n.body}
                            </p>
                            {!n.isRead && (
                              <Badge tone="primary" className="mt-2">New</Badge>
                            )}
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </InfiniteScroll>
        </div>
      )}
    </div>
  );
}
