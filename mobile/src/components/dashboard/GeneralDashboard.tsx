import React, { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { router } from 'expo-router';
import {
  getCurrentDateText,
  getGreeting,
  type AcademicCalendarStatusResponse,
  type AuthUser,
  type DashboardStatsResponse,
  type NoticeItem,
  type Role,
} from '@schoolchakra/shared';
import { Activity, Calendar, FileText, ListTodo } from 'lucide-react-native';
import { Badge, Card, Text } from '@/components/primitives';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, screenLayout, spacing } from '@/theme/tokens';
import { CalendarStatusPill, NoticeBoardCard, NoticeComposerCard } from './NoticeCards';

export interface GeneralDashboardProps {
  stats: DashboardStatsResponse;
  calendarStatus: AcademicCalendarStatusResponse | null;
  notices: NoticeItem[];
  user: AuthUser;
  title: string;
  setTitle: (v: string) => void;
  content: string;
  setContent: (v: string) => void;
  targetRoles: Role[];
  setTargetRoles: (roles: Role[]) => void;
  posting: boolean;
  onPostNotice: () => void;
  editingNoticeId: string | null;
  resetNoticeForm: () => void;
  onDeleteNotice: (id: string) => void;
  onStartEditNotice: (notice: NoticeItem) => void;
  refreshing: boolean;
  onRefresh: () => void;
}

export function GeneralDashboard({
  stats,
  calendarStatus,
  notices,
  user,
  title,
  setTitle,
  content,
  setContent,
  targetRoles,
  setTargetRoles,
  posting,
  onPostNotice,
  editingNoticeId,
  resetNoticeForm,
  onDeleteNotice,
  onStartEditNotice,
  refreshing,
  onRefresh,
}: GeneralDashboardProps) {
  const theme = useTheme();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [composerY, setComposerY] = useState(0);

  const handleEditNotice = (notice: NoticeItem) => {
    onStartEditNotice(notice);
    setTimeout(() => {
      scrollRef.current?.scrollTo({ y: Math.max(0, composerY - 12), animated: true });
    }, 120);
  };

  const attendanceBadgeVariant =
    stats.attendanceStatus === 'PRESENT'
      ? 'success'
      : stats.attendanceStatus === 'ABSENT'
        ? 'danger'
        : 'neutral';

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[theme.blue[600]]} />
        }
      >
        {/* Welcome Banner */}
        <Card padding={6}>
          <Text variant="h2">
            {getGreeting()}, {user.name}
          </Text>
          <Text variant="bodySmall" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[1] }}>
            Here is what&apos;s happening at{' '}
            <Text variant="bodySmall" weight="semibold" color={theme.blue[700]}>
              {user.schoolName || 'your school'}
            </Text>{' '}
            today.
          </Text>

          <View style={[styles.heroDateMeta, { borderTopColor: theme.semantic.borderSubtle }]}>
            <CalendarStatusPill calendarStatus={calendarStatus} compactOnBanner />
            <Text variant="bodySmall" weight="semibold" color={theme.semantic.textPrimary}>
              {getCurrentDateText()}
            </Text>
          </View>
        </Card>

        {/* STUDENT: My Status Card */}
        {user.role === 'STUDENT' ? (
          <Card>
            <View style={styles.rowCenter}>
              <Activity size={17} color={theme.blue[600]} />
              <Text variant="h4" style={{ marginLeft: theme.spacing[2] }}>My Status</Text>
            </View>
            <View style={{ gap: theme.spacing[2.5], marginTop: theme.spacing[3.5] }}>
              <View style={[styles.statusTile, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
                <View style={styles.rowCenter}>
                  <Calendar size={16} color={theme.blue[600]} />
                  <Text
                    variant="bodySmall"
                    weight="medium"
                    color={theme.semantic.textSecondary}
                    style={{ marginLeft: theme.spacing[2] }}
                  >
                    Today&apos;s Attendance
                  </Text>
                </View>
                <Badge
                  label={(stats.attendanceStatus || 'PENDING').replace(/_/g, ' ')}
                  variant={attendanceBadgeVariant}
                />
              </View>

              <Pressable
                onPress={() => router.push('/assignments' as never)}
                style={[styles.statusTile, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}
              >
                <View style={styles.rowCenter}>
                  <FileText size={16} color={theme.colors.amber[600]} />
                  <Text
                    variant="bodySmall"
                    weight="medium"
                    color={theme.semantic.textSecondary}
                    style={{ marginLeft: theme.spacing[2] }}
                  >
                    Pending Assignments
                  </Text>
                </View>
                <Badge
                  label={String(stats.pendingAssignments ?? 0)}
                  variant="warning"
                />
              </Pressable>
            </View>
          </Card>
        ) : null}

        {/* TEACHER: Quick Actions */}
        {user.role === 'TEACHER' ? (
          <Card>
            <View style={styles.rowCenter}>
              <ListTodo size={17} color={theme.blue[600]} />
              <Text variant="h4" style={{ marginLeft: theme.spacing[2] }}>Quick Actions</Text>
            </View>
            <View style={styles.shortcutRow}>
              <Pressable
                onPress={() => router.push('/attendance' as never)}
                style={({ pressed }) => [
                  styles.shortcutTile,
                  {
                    backgroundColor: theme.semantic.surfaceSubtle,
                    borderColor: theme.semantic.border,
                  },
                  pressed && { borderColor: theme.blue[300], backgroundColor: theme.blue[50] },
                ]}
              >
                <View style={[styles.shortcutBox, { backgroundColor: theme.blue[50] }]}>
                  <Calendar size={18} color={theme.blue[600]} />
                </View>
                <Text
                  variant="caption"
                  weight="semibold"
                  color={theme.semantic.textPrimary}
                  style={{ marginTop: theme.spacing[2] }}
                >
                  Mark Attendance
                </Text>
              </Pressable>

              <Pressable
                onPress={() => router.push('/assignments' as never)}
                style={({ pressed }) => [
                  styles.shortcutTile,
                  {
                    backgroundColor: theme.semantic.surfaceSubtle,
                    borderColor: theme.semantic.border,
                  },
                  pressed && { borderColor: theme.blue[300], backgroundColor: theme.blue[50] },
                ]}
              >
                <View style={[styles.shortcutBox, { backgroundColor: theme.blue[50] }]}>
                  <FileText size={18} color={theme.blue[600]} />
                </View>
                <Text
                  variant="caption"
                  weight="semibold"
                  color={theme.semantic.textPrimary}
                  style={{ marginTop: theme.spacing[2] }}
                >
                  Post Assignment
                </Text>
              </Pressable>
            </View>
          </Card>
        ) : null}

        {/* Notice Board */}
        <NoticeBoardCard
          notices={notices}
          user={user}
          onEdit={handleEditNotice}
          onDelete={onDeleteNotice}
          showEmptyCard
          headerTitle="Notice Board"
        />

        {/* TEACHER: Post Notice Composer */}
        {user.role === 'TEACHER' ? (
          <View onLayout={(e) => setComposerY(e.nativeEvent.layout.y)}>
            <NoticeComposerCard
              title={title}
              setTitle={setTitle}
              content={content}
              setContent={setContent}
              targetRoles={targetRoles}
              setTargetRoles={setTargetRoles}
              posting={posting}
              onSubmit={onPostNotice}
              editingNoticeId={editingNoticeId}
              onCancelEdit={resetNoticeForm}
              cardTitle="Post an Announcement"
              submitLabel="Publish Notice"
            />
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    ...screenLayout.scrollContent,
  },
  heroDateMeta: {
    marginTop: spacing[3],
    paddingTop: spacing[3],
    borderTopWidth: 1,
    gap: spacing[1],
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusTile: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing[3.5],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  shortcutRow: {
    flexDirection: 'row',
    gap: spacing[4],
    marginTop: spacing[4],
  },
  shortcutTile: {
    flex: 1,
    padding: spacing[3.5],
    borderRadius: radii.lg,
    borderWidth: 1,
    alignItems: 'center',
  },
  shortcutBox: {
    width: spacing[9],
    height: spacing[9],
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
