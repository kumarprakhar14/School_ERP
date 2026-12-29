import { useState } from 'react';
import {
  Bell, Send, User, Clock, CheckCircle, Calendar,
  FileText, Activity, ListTodo, Edit, Trash2, X
} from 'lucide-react';
import { AlertTriangle } from 'lucide-react';
import PushNotification from '../../components/PushNotification';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import EmptyState from '../../components/ui/EmptyState';
import FoldToggle from '../../components/ui/FoldToggle';
import { getGreeting } from './utils';

export default function GeneralDashboard({
  stats,
  calendarStatus,
  notices,
  noticesError,
  onRetryNotices,
  user,
  navigate,
  loading,
  title,
  setTitle,
  content,
  setContent,
  targetRoles,
  setTargetRoles,
  posting,
  handlePostNotice,
  editingNoticeId,
  resetNoticeForm,
  handleDeleteNotice,
  startEditingNotice,
}) {
  const NOTICE_FOLD_COUNT = 4;
  const [isNoticesExpanded, setIsNoticesExpanded] = useState(false);

  const renderStudentView = () => {
    if (!stats) return null;
    const attendanceTone =
      stats.attendanceStatus === 'PRESENT' ? 'success' :
      stats.attendanceStatus === 'ABSENT' ? 'danger' : 'neutral';

    return (
      <div className="bg-surface rounded-2xl p-5 border border-hairline">
        <h3 className="font-heading font-bold text-ink mb-4 flex items-center gap-2 text-base">
          <Activity className="w-4 h-4 text-blue-600" /> My Status
        </h3>
        <div className="space-y-3">
          <div className="flex justify-between items-center p-3.5 bg-surface-subtle rounded-xl border border-hairline">
            <span className="text-sm font-medium text-ink-secondary flex items-center">
              <Calendar className="w-4 h-4 mr-2 text-blue-600" /> Today's Attendance
            </span>
            <Badge tone={attendanceTone}>
              {stats.attendanceStatus?.replace('_', ' ') || 'PENDING'}
            </Badge>
          </div>
          <div className="flex justify-between items-center p-3.5 bg-surface-subtle rounded-xl border border-hairline">
            <span className="text-sm font-medium text-ink-secondary flex items-center">
              <FileText className="w-4 h-4 mr-2 text-amber-600" /> Pending Assignments
            </span>
            <span className="text-sm font-bold tabular-nums text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
              {stats.pendingAssignments || 0}
            </span>
          </div>
        </div>
      </div>
    );
  };

  const renderGeneralView = () => {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Feed / Notices */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-lg font-bold text-ink flex items-center gap-2">
              <Bell className="w-5 h-5 text-blue-600" /> Notice Board
            </h2>
            {notices.length > 0 && (
              <span className="text-xs font-semibold text-ink-muted tabular-nums">
                {notices.length} {notices.length === 1 ? 'announcement' : 'announcements'}
              </span>
            )}
          </div>

          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="bg-surface rounded-2xl p-5 border border-hairline animate-pulse space-y-3">
                  <div className="h-5 w-1/2 bg-surface-muted rounded" />
                  <div className="h-4 w-full bg-surface-muted rounded" />
                  <div className="h-4 w-2/3 bg-surface-muted rounded" />
                </div>
              ))}
            </div>
          ) : noticesError ? (
            <EmptyState
              variant="error"
              icon={AlertTriangle}
              title="Couldn't load announcements"
              description="This is usually temporary — check your connection and try again."
              onRetry={onRetryNotices}
            />
          ) : notices.length === 0 ? (
            <EmptyState
              variant="cleared"
              icon={CheckCircle}
              title="You're all caught up"
              description="No announcements have been published yet. New notices will appear here."
            />
          ) : (
            <div className="space-y-3.5">
              {(isNoticesExpanded ? notices : notices.slice(0, NOTICE_FOLD_COUNT)).map(notice => (
                <article
                  key={notice.id}
                  className="bg-surface rounded-2xl p-5 border border-hairline hover:border-hairline-strong transition-colors group"
                >
                  <div className="flex justify-between items-start gap-3 mb-2.5">
                    <h3 className="font-heading font-bold text-ink text-base sm:text-lg leading-snug">
                      {notice.title}
                    </h3>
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
                        <div className="flex items-center gap-1 ml-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={() => startEditingNotice(notice)}
                            className="p-1.5 text-ink-muted hover:text-blue-600 hover:bg-blue-50 rounded-lg bg-transparent border-0 cursor-pointer transition-colors"
                            title="Edit"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteNotice(notice.id)}
                            className="p-1.5 text-ink-muted hover:text-red-600 hover:bg-red-50 rounded-lg bg-transparent border-0 cursor-pointer transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  <p className="text-ink-secondary text-sm whitespace-pre-wrap leading-relaxed mb-4 max-w-[70ch]">
                    {notice.content}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted font-medium pt-3 border-t border-hairline">
                    <span className="inline-flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-ink-subtle" />
                      {notice.author?.name} ({notice.author?.role})
                    </span>
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-ink-subtle" />
                      {new Date(notice.createdAt).toLocaleDateString()} at {new Date(notice.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </article>
              ))}
              <FoldToggle
                isExpanded={isNoticesExpanded}
                onToggle={() => setIsNoticesExpanded((prev) => !prev)}
                totalCount={notices.length}
                visibleCount={NOTICE_FOLD_COUNT}
                noun="notices"
              />
            </div>
          )}
        </div>

        {/* Sidebar Column */}
        <div className="space-y-6">
          {user?.role === 'TEACHER' && (
            <div className="bg-surface rounded-2xl p-5 border border-hairline">
              <h3 className="font-heading font-bold text-ink mb-3.5 flex items-center gap-2 text-base">
                <ListTodo className="w-4 h-4 text-blue-600" /> Quick Actions
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => navigate('/attendance')}
                  className="p-3.5 bg-surface-subtle border border-hairline rounded-xl hover:border-blue-300 hover:bg-blue-50/40 transition-colors flex flex-col items-center justify-center gap-2 text-center cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Calendar className="w-4.5 h-4.5" />
                  </div>
                  <span className="text-xs font-semibold text-ink">Mark Attendance</span>
                </button>
                <button
                  onClick={() => navigate('/assignments')}
                  className="p-3.5 bg-surface-subtle border border-hairline rounded-xl hover:border-blue-300 hover:bg-blue-50/40 transition-colors flex flex-col items-center justify-center gap-2 text-center cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <FileText className="w-4.5 h-4.5" />
                  </div>
                  <span className="text-xs font-semibold text-ink">Post Assignment</span>
                </button>
              </div>
            </div>
          )}

          {user?.role === 'STUDENT' && renderStudentView()}

          {user?.role === 'TEACHER' && (
            <div className="bg-surface rounded-2xl p-5 border border-hairline">
              <h3 className="font-heading font-bold text-ink mb-4 flex items-center gap-2 text-base">
                <Send className="w-4 h-4 text-blue-600" /> {editingNoticeId ? 'Edit Announcement' : 'Post Announcement'}
              </h3>
              <form onSubmit={handlePostNotice} className="space-y-3">
                <input
                  required
                  type="text"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="Subject title"
                  className="w-full border border-hairline rounded-xl px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none bg-surface-subtle transition-colors"
                />
                <textarea
                  required
                  rows="3"
                  value={content}
                  onChange={e => setContent(e.target.value)}
                  placeholder="Write announcement details..."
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
                    {posting ? (editingNoticeId ? 'Updating...' : 'Posting...') : (editingNoticeId ? 'Update Notice' : 'Publish Notice')}
                  </Button>
                  {editingNoticeId && (
                    <Button variant="secondary" onClick={resetNoticeForm} aria-label="Cancel edit">
                      <X className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    );
  };

  const calTone =
    calendarStatus?.status === 'WORKING' ? 'success' :
    calendarStatus?.status === 'HOLIDAY' ? 'danger' : 'primary';

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <PushNotification />

      <div className="bg-surface border border-hairline rounded-2xl p-6 sm:p-7 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-ink tracking-tight">
            {getGreeting()}, {user?.name}
          </h1>
          <p className="text-ink-muted text-sm mt-1">
            Here is what's happening at <span className="text-blue-700 font-semibold">{user?.schoolName || 'your school'}</span> today.
          </p>
        </div>
        <div className="text-left md:text-right shrink-0 flex flex-col items-start md:items-end gap-1.5">
          {calendarStatus && (
            <Badge tone={calTone} dot>
              {calendarStatus.status === 'WORKING' ? 'Working Day' : calendarStatus.status}
              {calendarStatus.reason ? ` • ${calendarStatus.reason}` : ''}
            </Badge>
          )}
          <div className="text-sm font-semibold text-ink">
            {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </div>
        </div>
      </div>

      {renderGeneralView()}
    </div>
  );
}
