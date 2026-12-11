import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import {
  resolveDashboardNoticeAudiencePayload,
  type AcademicCalendarStatusResponse,
  type AdminDashboardStats,
  type DashboardStatsResponse,
  type NoticeItem,
  type Role,
} from '@schoolchakra/shared';
import { Building2 } from 'lucide-react-native';
import { Badge, Button, Card, ConfirmDialog, Text } from '@/components/primitives';
import { AccountsDashboard } from '@/components/dashboard/AccountsDashboard';
import { AdminDashboard } from '@/components/dashboard/AdminDashboard';
import { FallbackDashboard } from '@/components/dashboard/FallbackDashboard';
import { GeneralDashboard } from '@/components/dashboard/GeneralDashboard';
import { apis } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';

function normalizeAdminStats(raw: DashboardStatsResponse): AdminDashboardStats {
  return {
    isNewSchool: Boolean(raw.isNewSchool),
    studentCount: Number(raw.studentCount ?? 0),
    teacherCount: Number(raw.teacherCount ?? 0),
    classCount: Number(raw.classCount ?? 0),
    attendanceTodayRate: Number(raw.attendanceTodayRate ?? 0),
    feesCollected: Number(raw.feesCollected ?? 0),
    pendingFees: Number(raw.pendingFees ?? 0),
    schoolHealth: raw.schoolHealth ?? {
      attendance: 'Pending Marking',
      fees: 'No Records',
      pendingActionsCount: 0,
    },
    actionCenter: raw.actionCenter ?? {
      attendancePendingCount: 0,
      pendingFeeRecordsCount: 0,
      recentNoticesText: 'No recent notices published',
      recentImportsText: 'No recent data imports',
    },
    academicSnapshot: Array.isArray(raw.academicSnapshot) ? raw.academicSnapshot : [],
    attendanceSnapshot: Array.isArray(raw.attendanceSnapshot) ? raw.attendanceSnapshot : [],
    financialSnapshot: raw.financialSnapshot ?? {
      feesCollected: Number(raw.feesCollected ?? 0),
      pendingFees: Number(raw.pendingFees ?? 0),
      collectionRate: 0,
    },
    activities: Array.isArray(raw.activities) ? raw.activities : [],
  };
}

export default function DashboardScreen() {
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);

  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [stats, setStats] = useState<DashboardStatsResponse | null>(null);
  const [calendarStatus, setCalendarStatus] =
    useState<AcademicCalendarStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Notice composer state
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [targetRoles, setTargetRoles] = useState<Role[]>([]);
  const [posting, setPosting] = useState(false);
  const [isDispatchExpanded, setIsDispatchExpanded] = useState(false);
  const [editingNoticeId, setEditingNoticeId] = useState<string | null>(null);

  // Delete dialog state
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchDashboardData = useCallback(async (isRefresh = false) => {
    if (!user || user.role === 'ACCOUNTS' || user.role === 'SUPER_ADMIN') {
      return;
    }

    if (isRefresh) setRefreshing(true);
    try {
      const [noticesRes, statsRes, calRes] = await Promise.all([
        apis.notices.list(),
        apis.dashboard.getStats().catch(() => null),
        apis.academicCalendar.getTodayStatus().catch(() => null),
      ]);
      setNotices(noticesRes.data);
      setStats(statsRes);
      setCalendarStatus(calRes?.data ?? null);
    } catch {
      if (!isRefresh) setStats(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user || user.role === 'ACCOUNTS' || user.role === 'SUPER_ADMIN') {
      return;
    }
    let active = true;
    void (async () => {
      try {
        const [noticesRes, statsRes, calRes] = await Promise.all([
          apis.notices.list(),
          apis.dashboard.getStats().catch(() => null),
          apis.academicCalendar.getTodayStatus().catch(() => null),
        ]);
        if (!active) return;
        setNotices(noticesRes.data);
        setStats(statsRes);
        setCalendarStatus(calRes?.data ?? null);
      } catch {
        if (active) setStats(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user]);

  const resetNoticeForm = () => {
    setEditingNoticeId(null);
    setTitle('');
    setContent('');
    setTargetRoles([]);
    setIsDispatchExpanded(false);
  };

  const handlePostNotice = async () => {
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();
    if (!trimmedTitle || !trimmedContent) return;

    setPosting(true);
    try {
      const payloadRoles = resolveDashboardNoticeAudiencePayload(targetRoles);
      if (editingNoticeId) {
        await apis.notices.update(editingNoticeId, {
          title: trimmedTitle,
          content: trimmedContent,
          targetRoles: payloadRoles,
        });
        triggerToast('Notice updated successfully', 'success');
      } else {
        await apis.notices.create({
          title: trimmedTitle,
          content: trimmedContent,
          targetRoles: payloadRoles,
        });
        triggerToast('Notice posted successfully', 'success');
      }
      resetNoticeForm();
      await fetchDashboardData(true);
    } catch {
      triggerToast(
        editingNoticeId ? 'Failed to update notice' : 'Failed to post notice',
        'error'
      );
    } finally {
      setPosting(false);
    }
  };

  const handleStartEditNotice = (notice: NoticeItem) => {
    setEditingNoticeId(notice.id);
    setTitle(notice.title);
    setContent(notice.content);
    setTargetRoles(notice.targetRoles ?? []);
    setIsDispatchExpanded(true);
  };

  const confirmDeleteNotice = async () => {
    if (!deleteConfirmId) return;
    setDeleting(true);
    try {
      await apis.notices.remove(deleteConfirmId);
      triggerToast('Notice deleted successfully', 'success');
      if (editingNoticeId === deleteConfirmId) {
        resetNoticeForm();
      }
      await fetchDashboardData(true);
    } catch {
      triggerToast('Failed to delete notice', 'error');
    } finally {
      setDeleting(false);
      setDeleteConfirmId(null);
    }
  };

  if (!user) return null;

  // Super Admin portal screen lives in Phase 5 (/super-admin)
  if (user.role === 'SUPER_ADMIN') {
    return (
      <View style={styles.centerContainer}>
        <Card style={{ width: '100%', maxWidth: 420, alignItems: 'center', paddingVertical: 28 }}>
          <View style={[styles.superIcon, { backgroundColor: theme.blue[50] }]}>
            <Building2 size={28} color={theme.blue[600]} />
          </View>
          <Badge label="SUPER_ADMIN" variant="brand" style={{ marginTop: 14, alignSelf: 'center' }} />
          <Text variant="h3" align="center" style={{ marginTop: 10 }}>
            Platform Super Admin
          </Text>
          <Text
            variant="bodySmall"
            color={theme.colors.gray[500]}
            align="center"
            style={{ marginTop: 8, marginBottom: 18 }}
          >
            Platform management screens (Schools, Plans, Billing, Bugs, Flags) are scheduled for
            Phase 5.
          </Text>
          <Button
            title="Open Super Admin Workspace"
            onPress={() => router.push('/super-admin' as never)}
          />
        </Card>
      </View>
    );
  }

  if (user.role === 'ACCOUNTS') {
    return <AccountsDashboard />;
  }

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={theme.blue[600]} />
      </View>
    );
  }

  if (!stats) {
    return <FallbackDashboard onRetry={() => fetchDashboardData()} />;
  }

  return (
    <View style={{ flex: 1 }}>
      {user.role === 'ADMIN' ? (
        <AdminDashboard
          stats={normalizeAdminStats(stats)}
          calendarStatus={calendarStatus}
          notices={notices}
          user={user}
          title={title}
          setTitle={setTitle}
          content={content}
          setContent={setContent}
          targetRoles={targetRoles}
          setTargetRoles={setTargetRoles}
          posting={posting}
          onPostNotice={handlePostNotice}
          isDispatchExpanded={isDispatchExpanded}
          setIsDispatchExpanded={setIsDispatchExpanded}
          editingNoticeId={editingNoticeId}
          resetNoticeForm={resetNoticeForm}
          onDeleteNotice={setDeleteConfirmId}
          onStartEditNotice={handleStartEditNotice}
          refreshing={refreshing}
          onRefresh={() => fetchDashboardData(true)}
        />
      ) : (
        <GeneralDashboard
          stats={stats}
          calendarStatus={calendarStatus}
          notices={notices}
          user={user}
          title={title}
          setTitle={setTitle}
          content={content}
          setContent={setContent}
          targetRoles={targetRoles}
          setTargetRoles={setTargetRoles}
          posting={posting}
          onPostNotice={handlePostNotice}
          editingNoticeId={editingNoticeId}
          resetNoticeForm={resetNoticeForm}
          onDeleteNotice={setDeleteConfirmId}
          onStartEditNotice={handleStartEditNotice}
          refreshing={refreshing}
          onRefresh={() => fetchDashboardData(true)}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteConfirmId)}
        title="Delete Notice"
        message="Are you sure you want to delete this notice? This action cannot be undone."
        confirmText="Yes, Delete"
        isLoading={deleting}
        onConfirm={confirmDeleteNotice}
        onCancel={() => setDeleteConfirmId(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
  },
  superIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
