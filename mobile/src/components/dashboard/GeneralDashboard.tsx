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
import { LinearGradient } from 'expo-linear-gradient';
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
import { overlays, radii, semanticColors, spacing } from '@/theme/tokens';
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
        {/* Welcome Gradient Banner */}
        <LinearGradient
          colors={[theme.blue[600], theme.colors.indigo[600]]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.heroCard, { borderRadius: theme.radii['2xl'] }]}
        >
          <View style={styles.rolePill}>
            <Text
              variant="caption"
              weight="bold"
              color={theme.colors.white}
              style={{ fontSize: theme.typography.sizes['2xs'] }}
            >
              {user.role} PORTAL
            </Text>
          </View>

          <Text variant="h2" color={theme.colors.white} style={{ marginTop: theme.spacing[2.5] }}>
            {getGreeting()}, {user.name}!
          </Text>
          <Text variant="bodySmall" color={theme.overlays.whiteMuted} style={{ marginTop: theme.spacing[1] }}>
            Here is what&apos;s happening at {user.schoolName || 'your school'} today.
          </Text>

          <View style={styles.heroDateMeta}>
            <CalendarStatusPill calendarStatus={calendarStatus} compactOnBanner />
            <Text variant="caption" weight="bold" color={theme.overlays.whiteBright}>
              {getCurrentDateText()}
            </Text>
          </View>
        </LinearGradient>

        {/* STUDENT: My Status Card */}
        {user.role === 'STUDENT' ? (
          <Card>
            <View style={styles.rowCenter}>
              <Activity size={17} color={theme.blue[500]} />
              <Text variant="body" weight="bold" style={{ marginLeft: theme.spacing[2] }}>My Status</Text>
            </View>
            <View style={{ gap: theme.spacing[2.5], marginTop: theme.spacing[3.5] }}>
              <View style={[styles.statusTile, { backgroundColor: theme.blue[50], borderColor: theme.blue[100] }]}>
                <View style={styles.rowCenter}>
                  <Calendar size={16} color={theme.blue[500]} />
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
                style={[styles.statusTile, { backgroundColor: theme.colors.amber[50], borderColor: theme.colors.amber[100] }]}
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

        {/* TEACHER: Shortcuts */}
        {user.role === 'TEACHER' ? (
          <Card>
            <View style={styles.rowCenter}>
              <ListTodo size={17} color={theme.blue[500]} />
              <Text variant="body" weight="bold" style={{ marginLeft: theme.spacing[2] }}>Teacher Shortcuts</Text>
            </View>
            <View style={styles.shortcutRow}>
              <Pressable
                onPress={() => router.push('/attendance' as never)}
                style={[styles.shortcutTile, { borderColor: theme.semantic.border }]}
              >
                <View style={[styles.shortcutCircle, { backgroundColor: theme.blue[50] }]}>
                  <Calendar size={18} color={theme.blue[600]} />
                </View>
                <Text
                  variant="caption"
                  weight="bold"
                  color={theme.semantic.textSecondary}
                  style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes['2xs'] }}
                >
                  MARK ATTENDANCE
                </Text>
              </Pressable>

              <Pressable
                onPress={() => router.push('/assignments' as never)}
                style={[styles.shortcutTile, { borderColor: theme.semantic.border }]}
              >
                <View style={[styles.shortcutCircle, { backgroundColor: theme.colors.indigo[50] }]}>
                  <FileText size={18} color={theme.colors.indigo[600]} />
                </View>
                <Text
                  variant="caption"
                  weight="bold"
                  color={theme.semantic.textSecondary}
                  style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes['2xs'] }}
                >
                  POST ASSIGNMENT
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
    paddingBottom: spacing[7],
    gap: spacing[4],
  },
  heroCard: {
    padding: spacing[5],
  },
  rolePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing[2.5],
    paddingVertical: spacing[0.5],
    borderRadius: radii.md,
    backgroundColor: overlays.glassPill,
    borderWidth: 1,
    borderColor: overlays.glassPill,
  },
  heroDateMeta: {
    marginTop: spacing[3.5],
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
    gap: spacing[2.5],
    marginTop: spacing[3.5],
  },
  shortcutTile: {
    flex: 1,
    padding: spacing[3.5],
    borderRadius: radii.lg,
    borderWidth: 1,
    alignItems: 'center',
    backgroundColor: semanticColors.surface,
  },
  shortcutCircle: {
    width: spacing[9],
    height: spacing[9],
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
