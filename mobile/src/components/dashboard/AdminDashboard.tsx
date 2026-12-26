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
  formatActivityTime,
  formatINR,
  formatINRCompact,
  getCurrentDateText,
  getGreeting,
  type AcademicCalendarStatusResponse,
  type AdminDashboardStats,
  type AuthUser,
  type NoticeItem,
  type Role,
} from '@schoolchakra/shared';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Bell,
  BookOpen,
  Calendar,
  CalendarCheck,
  Check,
  Database,
  DollarSign,
  ListTodo,
  ShieldCheck,
  UploadCloud,
  UserCheck,
  UserPlus,
  XCircle,
  Clock,
} from 'lucide-react-native';
import { Badge, Button, Card, Text } from '@/components/primitives';
import { FoldToggle } from '@/components/ui/FoldToggle';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, screenLayout, spacing, typography } from '@/theme/tokens';
import { AttendanceTrendChart } from './Charts';
import { CalendarStatusPill, NoticeBoardCard, NoticeComposerCard } from './NoticeCards';

const ACTIVITY_FOLD_COUNT = 5;
const SNAPSHOT_FOLD_COUNT = 5;

export interface AdminDashboardProps {
  stats: AdminDashboardStats;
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
  isDispatchExpanded: boolean;
  setIsDispatchExpanded: (v: boolean) => void;
  editingNoticeId: string | null;
  resetNoticeForm: () => void;
  onDeleteNotice: (id: string) => void;
  onStartEditNotice: (notice: NoticeItem) => void;
  refreshing: boolean;
  onRefresh: () => void;
}

export function AdminDashboard({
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
  isDispatchExpanded,
  setIsDispatchExpanded,
  editingNoticeId,
  resetNoticeForm,
  onDeleteNotice,
  onStartEditNotice,
  refreshing,
  onRefresh,
}: AdminDashboardProps) {
  const theme = useTheme();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [postNoticeY, setPostNoticeY] = useState(0);
  const [noticesSecY, setNoticesSecY] = useState(0);
  const [isSnapshotExpanded, setIsSnapshotExpanded] = useState(false);
  const [isActivitiesExpanded, setIsActivitiesExpanded] = useState(false);

  const scrollToNoticeComposer = () => {
    setIsDispatchExpanded(true);
    setTimeout(() => {
      scrollRef.current?.scrollTo({ y: Math.max(0, postNoticeY - 12), animated: true });
    }, 120);
  };

  const scrollToNotices = () => {
    scrollRef.current?.scrollTo({ y: Math.max(0, noticesSecY - 12), animated: true });
  };

  // New-school onboarding checklist state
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
      },
    ];

    return (
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[theme.blue[600]]} />
        }
      >
        <Card padding={6}>
          <Badge label="Setup Mode" variant="brand" />
          <Text variant="h2" style={{ marginTop: theme.spacing[2.5] }}>
            {getGreeting()}, School Admin!
          </Text>
          <Text variant="bodySmall" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[1] }}>
            Welcome to {user.schoolName || 'Demo School'}. Let&apos;s get your campus running.
          </Text>
          <View style={{ marginTop: theme.spacing[3] }}>
            <Text variant="bodySmall" weight="bold">
              {getCurrentDateText()}
            </Text>
            <Text variant="caption" color={theme.semantic.textSubtle}>
              Initial Onboarding Checklist
            </Text>
          </View>
        </Card>

        <Card>
          <View style={[styles.sectionHeader, { borderBottomColor: theme.semantic.borderSubtle }]}>
            <View style={[styles.iconCircle, { backgroundColor: theme.blue[50] }]}>
              <ListTodo size={18} color={theme.blue[600]} />
            </View>
            <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
              <Text variant="body" weight="bold">Campus Setup Checklist</Text>
              <Text variant="caption" color={theme.semantic.textSubtle}>
                Complete these core steps to activate your School Operations dashboard.
              </Text>
            </View>
          </View>

          <View style={{ gap: theme.spacing[3] }}>
            {steps.map((step, idx) => (
              <View
                key={idx}
                style={[
                  styles.onboardItem,
                  {
                    backgroundColor: theme.semantic.surfaceSubtle,
                    borderColor: theme.semantic.border,
                    borderRadius: theme.radii.xl,
                  },
                ]}
              >
                <View style={styles.onboardLeft}>
                  <View
                    style={[
                      styles.stepBadge,
                      {
                        backgroundColor: step.completed
                          ? theme.colors.emerald[100]
                          : theme.semantic.surface,
                        borderColor: step.completed
                          ? theme.colors.emerald[200]
                          : theme.semantic.border,
                      },
                    ]}
                  >
                    {step.completed ? (
                      <Check size={13} color={theme.colors.emerald[700]} />
                    ) : (
                      <Text variant="caption" weight="bold" color={theme.semantic.textMuted}>
                        {idx + 1}
                      </Text>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      variant="bodySmall"
                      weight="bold"
                      color={step.completed ? theme.semantic.textMuted : theme.semantic.textPrimary}
                      style={step.completed ? { textDecorationLine: 'line-through' } : undefined}
                    >
                      {step.title}
                    </Text>
                    <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[0.5] }}>
                      {step.desc}
                    </Text>
                  </View>
                </View>

                <Button
                  title={step.actionLabel}
                  size="sm"
                  variant={step.completed ? 'secondary' : 'primary'}
                  rightIcon={
                    <ArrowRight
                      size={13}
                      color={step.completed ? theme.semantic.textSecondary : theme.colors.white}
                    />
                  }
                  onPress={() => {
                    if (step.path.startsWith('#')) {
                      scrollToNoticeComposer();
                    } else {
                      router.push(step.path as never);
                    }
                  }}
                />
              </View>
            ))}
          </View>
        </Card>

        <View onLayout={(e) => setPostNoticeY(e.nativeEvent.layout.y)}>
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
            collapsible
            isExpanded={isDispatchExpanded}
            onToggleExpand={() => setIsDispatchExpanded(!isDispatchExpanded)}
          />
        </View>
      </ScrollView>
    );
  }

  const hasAttendanceData =
    stats.attendanceSnapshot.filter((d) => d.rate !== null).length > 0;
  const hasFinancialData =
    stats.financialSnapshot.feesCollected > 0 || stats.financialSnapshot.pendingFees > 0;
  const maxClassCount = Math.max(...stats.academicSnapshot.map((s) => s.studentCount), 1);

  const renderActivityIcon = (type: string) => {
    switch (type) {
      case 'STUDENT_ADDED':
        return { bg: theme.blue[50], border: theme.blue[100], icon: <UserPlus size={14} color={theme.blue[600]} /> };
      case 'TEACHER_ADDED':
        return { bg: theme.colors.emerald[50], border: theme.colors.emerald[100], icon: <UserCheck size={14} color={theme.colors.emerald[600]} /> };
      case 'NOTICE_PUBLISHED':
        return { bg: theme.colors.purple[100], border: theme.colors.purple[200], icon: <Bell size={14} color={theme.colors.purple[600]} /> };
      case 'FEE_PAID':
      case 'PAYMENT_RECEIVED':
        return { bg: theme.colors.indigo[50], border: theme.colors.indigo[100], icon: <DollarSign size={14} color={theme.colors.indigo[600]} /> };
      case 'PAYMENT_PENDING':
        return { bg: theme.colors.amber[50], border: theme.colors.amber[100], icon: <Clock size={14} color={theme.colors.amber[600]} /> };
      case 'PAYMENT_REJECTED':
        return { bg: theme.colors.red[50], border: theme.colors.red[100], icon: <XCircle size={14} color={theme.colors.red[600]} /> };
      case 'ATTENDANCE_SUBMITTED':
        return { bg: theme.colors.sky[100], border: theme.colors.sky[200], icon: <CalendarCheck size={14} color={theme.colors.sky[600]} /> };
      case 'IMPORT_COMPLETED':
        return { bg: theme.colors.amber[50], border: theme.colors.amber[100], icon: <Database size={14} color={theme.colors.amber[600]} /> };
      default:
        return { bg: theme.semantic.surfaceSubtle, border: theme.semantic.border, icon: <Activity size={14} color={theme.semantic.textMuted} /> };
    }
  };

  const shortcuts = [
    { label: 'Add Student', path: '/admin/users', bg: theme.blue[50], icon: <UserPlus size={18} color={theme.blue[600]} /> },
    { label: 'Add Teacher', path: '/admin/users', bg: theme.colors.emerald[50], icon: <UserCheck size={18} color={theme.colors.emerald[600]} /> },
    { label: 'Create Notice', path: '#post-notice', bg: theme.colors.purple[100], icon: <Bell size={18} color={theme.colors.purple[600]} /> },
    { label: 'Import Data', path: '/admin/import', bg: theme.colors.amber[50], icon: <UploadCloud size={18} color={theme.colors.amber[600]} /> },
    { label: 'Manage Classes', path: '/academics', bg: theme.colors.indigo[50], icon: <BookOpen size={18} color={theme.colors.indigo[600]} /> },
    { label: 'Manage Timetable', path: '/timetable', bg: theme.colors.sky[100], icon: <Calendar size={18} color={theme.colors.sky[600]} /> },
  ];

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
        {/* SECTION 1: Welcome Banner */}
        <Card padding={6}>
          <View style={styles.bannerTop}>
            <View style={{ flex: 1 }}>
              <Text variant="h2">
                {getGreeting()}, {user.name}
              </Text>
              <Text variant="bodySmall" color={theme.semantic.textMuted} weight="semibold" style={{ marginTop: theme.spacing[1] }}>
                Welcome back to{' '}
                <Text variant="bodySmall" weight="bold" color={theme.blue[600]}>
                  {user.schoolName || 'Demo School'}
                </Text>
                .
              </Text>
            </View>
          </View>
          <View style={[styles.bannerMeta, { borderTopColor: theme.semantic.borderSubtle }]}>
            <CalendarStatusPill calendarStatus={calendarStatus} />
            <Text variant="bodySmall" weight="bold">
              {getCurrentDateText()}
            </Text>
            <Text variant="caption" color={theme.semantic.textSubtle}>
              Active Campus Monitoring
            </Text>
          </View>
        </Card>

        {/* SECTION 2: School Overview KPI Grid */}
        <View style={styles.kpiGrid}>
          <Card padding={4} style={styles.kpiCard}>
            <Text variant="caption" weight="bold" color={theme.semantic.textSubtle} style={styles.kpiLabel}>
              STUDENTS
            </Text>
            <View style={styles.kpiValRow}>
              <Text variant="h2">{stats.studentCount}</Text>
              <Text variant="caption" color={theme.semantic.textSubtle}> total</Text>
            </View>
          </Card>

          <Card padding={4} style={styles.kpiCard}>
            <Text variant="caption" weight="bold" color={theme.semantic.textSubtle} style={styles.kpiLabel}>
              TEACHERS
            </Text>
            <View style={styles.kpiValRow}>
              <Text variant="h2">{stats.teacherCount}</Text>
              <Text variant="caption" color={theme.semantic.textSubtle}> total</Text>
            </View>
          </Card>

          <Card padding={4} style={styles.kpiCard}>
            <Text variant="caption" weight="bold" color={theme.semantic.textSubtle} style={styles.kpiLabel}>
              CLASSES
            </Text>
            <View style={styles.kpiValRow}>
              <Text variant="h2">{stats.classCount}</Text>
              <Text variant="caption" color={theme.semantic.textSubtle}> grades</Text>
            </View>
          </Card>

          <Card padding={4} style={styles.kpiCard}>
            <Text variant="caption" weight="bold" color={theme.semantic.textSubtle} style={styles.kpiLabel}>
              ATTENDANCE
            </Text>
            <View style={styles.kpiValRow}>
              <Text variant="h2">
                {stats.attendanceTodayRate > 0
                  ? `${stats.attendanceTodayRate}%`
                  : stats.actionCenter.attendancePendingCount > 0
                    ? 'Pending'
                    : '0%'}
              </Text>
              <Text variant="caption" weight="bold" color={theme.colors.emerald[600]}> today</Text>
            </View>
          </Card>

          <Card padding={4} style={styles.kpiCard}>
            <Text variant="caption" weight="bold" color={theme.colors.emerald[600]} style={styles.kpiLabel}>
              COLLECTED FEES
            </Text>
            {stats.feesCollected === 0 && stats.pendingFees === 0 ? (
              <Text variant="caption" weight="bold" color={theme.semantic.textSubtle} style={{ marginTop: theme.spacing[2.5] }}>
                no fee records yet
              </Text>
            ) : (
              <Text variant="h3" color={theme.colors.emerald[600]} style={{ marginTop: theme.spacing[2] }}>
                {formatINRCompact(stats.feesCollected, { fromPaise: true })}
              </Text>
            )}
          </Card>

          <Card padding={4} style={styles.kpiCard}>
            <Text variant="caption" weight="bold" color={theme.colors.amber[600]} style={styles.kpiLabel}>
              PENDING FEES
            </Text>
            {stats.feesCollected === 0 && stats.pendingFees === 0 ? (
              <Text variant="caption" weight="bold" color={theme.semantic.textSubtle} style={{ marginTop: theme.spacing[2.5] }}>
                no fee records yet
              </Text>
            ) : (
              <Text variant="h3" color={theme.colors.amber[600]} style={{ marginTop: theme.spacing[2] }}>
                {formatINRCompact(stats.pendingFees, { fromPaise: true })}
              </Text>
            )}
          </Card>
        </View>

        {/* SECTION: School Operational Snapshot */}
        <Card>
          <View style={[styles.cardHeaderRow, { borderBottomColor: theme.semantic.borderSubtle }]}>
            <View style={styles.rowCenter}>
              <ShieldCheck size={18} color={theme.blue[600]} />
              <Text variant="body" weight="bold" style={{ marginLeft: theme.spacing[2] }}>
                School Operational Snapshot
              </Text>
            </View>
            {stats.schoolHealth.pendingActionsCount > 0 ? (
              <View style={{ marginTop: theme.spacing[2] }}>
                <Badge
                  label={`${stats.schoolHealth.pendingActionsCount} Items Need Attention`}
                  variant="warning"
                />
              </View>
            ) : null}
          </View>

          <View style={styles.snapshotGrid}>
            <View style={[styles.snapshotTile, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
              <Text variant="caption" weight="bold" color={theme.semantic.textSubtle} style={styles.kpiLabel}>STUDENTS</Text>
              <Text variant="caption" weight="bold" style={{ marginTop: theme.spacing[1] }}>{stats.studentCount} active</Text>
            </View>
            <View style={[styles.snapshotTile, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
              <Text variant="caption" weight="bold" color={theme.semantic.textSubtle} style={styles.kpiLabel}>TEACHERS</Text>
              <Text variant="caption" weight="bold" style={{ marginTop: theme.spacing[1] }}>{stats.teacherCount} active</Text>
            </View>
            <View style={[styles.snapshotTile, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
              <Text variant="caption" weight="bold" color={theme.semantic.textSubtle} style={styles.kpiLabel}>ATTENDANCE</Text>
              <Text
                variant="caption"
                weight="bold"
                color={stats.attendanceTodayRate > 0 ? theme.colors.emerald[600] : theme.colors.amber[600]}
                style={{ marginTop: theme.spacing[1] }}
              >
                {stats.schoolHealth.attendance}
              </Text>
            </View>
            <View style={[styles.snapshotTile, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
              <Text variant="caption" weight="bold" color={theme.semantic.textSubtle} style={styles.kpiLabel}>FEE STATUS</Text>
              <Text
                variant="caption"
                weight="bold"
                color={stats.feesCollected > 0 ? theme.colors.indigo[600] : theme.semantic.textMuted}
                style={{ marginTop: theme.spacing[1] }}
              >
                {stats.schoolHealth.fees}
              </Text>
            </View>
            <View style={[styles.snapshotTileFull, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
              <Text variant="caption" weight="bold" color={theme.semantic.textSubtle} style={styles.kpiLabel}>LAST IMPORT</Text>
              <Text variant="caption" weight="bold" color={theme.semantic.textSecondary} style={{ marginTop: theme.spacing[1] }} numberOfLines={1}>
                {stats.actionCenter.recentImportsText.replace('Imported ', '')}
              </Text>
            </View>
          </View>
        </Card>

        {/* SECTION 3: Today's Action Center */}
        <Card>
          <View style={[styles.cardHeaderRow, { borderBottomColor: theme.semantic.borderSubtle }]}>
            <View style={styles.rowCenter}>
              <ListTodo size={18} color={theme.colors.indigo[600]} />
              <Text variant="body" weight="bold" style={{ marginLeft: theme.spacing[2] }}>Today&apos;s Action Center</Text>
            </View>
          </View>

          <View style={styles.actionGrid}>
            <View style={[styles.actionTile, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
              <Text variant="caption" weight="bold" color={theme.semantic.textSubtle} style={styles.kpiLabel}>
                ATTENDANCE AWAITING
              </Text>
              <Text variant="h2" style={{ marginTop: theme.spacing[1] }}>
                {stats.actionCenter.attendancePendingCount}
              </Text>
              <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[1] }}>
                {stats.actionCenter.attendancePendingCount > 0
                  ? `${stats.actionCenter.attendancePendingCount} classes have not yet recorded attendance.`
                  : 'All classes completed.'}
              </Text>
              {stats.actionCenter.attendancePendingCount > 0 ? (
                <Pressable onPress={() => router.push('/attendance' as never)} style={styles.inlineLink}>
                  <Text variant="caption" weight="bold" color={theme.blue[600]}>Mark Attendance </Text>
                  <ArrowRight size={13} color={theme.blue[600]} />
                </Pressable>
              ) : null}
            </View>

            <View style={[styles.actionTile, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
              <Text variant="caption" weight="bold" color={theme.semantic.textSubtle} style={styles.kpiLabel}>
                PENDING FEE RECORDS
              </Text>
              <Text variant="h2" style={{ marginTop: theme.spacing[1] }}>
                {stats.actionCenter.pendingFeeRecordsCount}
              </Text>
              <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[1] }}>
                {stats.actionCenter.pendingFeeRecordsCount > 0
                  ? `${stats.actionCenter.pendingFeeRecordsCount} student fee invoices awaiting collection.`
                  : 'All fees collected.'}
              </Text>
              {stats.actionCenter.pendingFeeRecordsCount > 0 ? (
                <Pressable onPress={() => router.push('/fees' as never)} style={styles.inlineLink}>
                  <Text variant="caption" weight="bold" color={theme.colors.indigo[600]}>Manage Fees </Text>
                  <ArrowRight size={13} color={theme.colors.indigo[600]} />
                </Pressable>
              ) : null}
            </View>

            <View style={[styles.actionTile, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
              <Text variant="caption" weight="bold" color={theme.semantic.textSubtle} style={styles.kpiLabel}>
                RECENT NOTICES
              </Text>
              <View style={[styles.smallRoundIcon, { backgroundColor: theme.colors.purple[100], borderColor: theme.colors.purple[200] }]}>
                <Bell size={15} color={theme.colors.purple[600]} />
              </View>
              <Text variant="caption" weight="semibold" color={theme.semantic.textSecondary} style={{ marginTop: theme.spacing[2] }}>
                {stats.actionCenter.recentNoticesText}
              </Text>
              <Pressable onPress={scrollToNotices} style={styles.inlineLink}>
                <Text variant="caption" weight="bold" color={theme.colors.purple[600]}>View Notice Board </Text>
                <ArrowRight size={13} color={theme.colors.purple[600]} />
              </Pressable>
            </View>

            <View style={[styles.actionTile, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
              <Text variant="caption" weight="bold" color={theme.semantic.textSubtle} style={styles.kpiLabel}>
                IMPORT STATUS
              </Text>
              <View style={[styles.smallRoundIcon, { backgroundColor: theme.colors.amber[50], borderColor: theme.colors.amber[100] }]}>
                <UploadCloud size={15} color={theme.colors.amber[600]} />
              </View>
              <Text variant="caption" weight="semibold" color={theme.semantic.textSecondary} style={{ marginTop: theme.spacing[2] }}>
                {stats.actionCenter.recentImportsText}
              </Text>
              <Pressable onPress={() => router.push('/admin/import' as never)} style={styles.inlineLink}>
                <Text variant="caption" weight="bold" color={theme.colors.amber[600]}>Import Data Wizard </Text>
                <ArrowRight size={13} color={theme.colors.amber[600]} />
              </Pressable>
            </View>
          </View>
        </Card>

        {/* SECTION 6: Attendance Snapshot (7 Days) */}
        {hasAttendanceData ? (
          <Card>
            <View style={[styles.boardRow, { borderBottomColor: theme.semantic.borderSubtle }]}>
              <View style={styles.rowCenter}>
                <Calendar size={18} color={theme.blue[600]} />
                <Text variant="body" weight="bold" style={{ marginLeft: theme.spacing[2] }}>Attendance Trends</Text>
              </View>
              <Text variant="caption" weight="bold" color={theme.blue[600]} style={{ fontSize: theme.typography.sizes['2xs'] }}>
                7 DAYS
              </Text>
            </View>
            <AttendanceTrendChart data={stats.attendanceSnapshot} />
          </Card>
        ) : null}

        {/* SECTION 7: Financial Operations */}
        {hasFinancialData ? (
          <Card>
            <View style={[styles.cardHeaderRow, { borderBottomColor: theme.semantic.borderSubtle }]}>
              <View style={styles.rowCenter}>
                <DollarSign size={18} color={theme.colors.emerald[600]} />
                <Text variant="body" weight="bold" style={{ marginLeft: theme.spacing[2] }}>Financial Operations</Text>
              </View>
            </View>

            <View style={styles.finSplitRow}>
              <View style={[styles.finStatBox, { backgroundColor: theme.colors.emerald[50], borderColor: theme.colors.emerald[100] }]}>
                <Text variant="caption" weight="bold" color={theme.colors.emerald[700]} style={styles.kpiLabel}>COLLECTED</Text>
                <Text variant="h3" color={theme.colors.emerald[600]} style={{ marginTop: theme.spacing[1] }}>
                  {formatINR(stats.feesCollected, { fromPaise: true, decimals: 0 })}
                </Text>
              </View>
              <View style={[styles.finStatBox, { backgroundColor: theme.colors.amber[50], borderColor: theme.colors.amber[100] }]}>
                <Text variant="caption" weight="bold" color={theme.colors.amber[700]} style={styles.kpiLabel}>PENDING</Text>
                <Text variant="h3" color={theme.colors.amber[600]} style={{ marginTop: theme.spacing[1] }}>
                  {formatINR(stats.pendingFees, { fromPaise: true, decimals: 0 })}
                </Text>
              </View>
            </View>

            <View style={{ marginTop: theme.spacing[3.5] }}>
              <View style={styles.progressLabelRow}>
                <Text variant="caption" weight="bold" color={theme.semantic.textSecondary}>Fee Collection Progress</Text>
                <Text variant="caption" weight="bold" color={theme.colors.emerald[600]}>
                  {stats.financialSnapshot.collectionRate}%
                </Text>
              </View>
              <View style={[styles.progressTrack, { backgroundColor: theme.semantic.surfaceMuted }]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      backgroundColor: theme.colors.emerald[500],
                      width: `${Math.min(100, Math.max(0, stats.financialSnapshot.collectionRate))}%`,
                    },
                  ]}
                />
              </View>
            </View>
          </Card>
        ) : null}

        {/* SECTION 5: Student Class Distribution */}
        <Card>
          <View style={[styles.cardHeaderRow, { borderBottomColor: theme.semantic.borderSubtle }]}>
            <View style={styles.rowCenter}>
              <BookOpen size={18} color={theme.colors.indigo[600]} />
              <Text variant="body" weight="bold" style={{ marginLeft: theme.spacing[2] }}>Student Class Distribution</Text>
            </View>
          </View>
          {stats.academicSnapshot.length === 0 ? (
            <Text variant="caption" color={theme.semantic.textSubtle} align="center" style={{ paddingVertical: theme.spacing[5] }}>
              No student enrollments registered yet.
            </Text>
          ) : (
            <View>
              <View style={{ gap: theme.spacing[3] }}>
                {(isSnapshotExpanded
                  ? stats.academicSnapshot
                  : stats.academicSnapshot.slice(0, SNAPSHOT_FOLD_COUNT)
                ).map((item, idx) => (
                  <View key={`${item.className}-${idx}`} style={{ gap: theme.spacing[1] }}>
                    <View style={styles.progressLabelRow}>
                      <Text variant="caption" weight="bold" color={theme.semantic.textSecondary}>
                        {item.className}
                      </Text>
                      <Text variant="caption" color={theme.semantic.textSubtle}>
                        {item.studentCount} student{item.studentCount === 1 ? '' : 's'}
                      </Text>
                    </View>
                    <View style={[styles.progressTrack, { height: theme.spacing[2], backgroundColor: theme.semantic.surfaceMuted }]}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            backgroundColor: theme.blue[500],
                            width: `${(item.studentCount / maxClassCount) * 100}%`,
                          },
                        ]}
                      />
                    </View>
                  </View>
                ))}
              </View>
              <FoldToggle
                isExpanded={isSnapshotExpanded}
                onToggle={() => setIsSnapshotExpanded((prev) => !prev)}
                totalCount={stats.academicSnapshot.length}
                visibleCount={SNAPSHOT_FOLD_COUNT}
                noun="classes"
              />
            </View>
          )}
        </Card>

        {/* SECTION 4: Recent Campus Activities */}
        <Card>
          <View style={[styles.cardHeaderRow, { borderBottomColor: theme.semantic.borderSubtle }]}>
            <View style={styles.rowCenter}>
              <Activity size={18} color={theme.blue[600]} />
              <Text variant="body" weight="bold" style={{ marginLeft: theme.spacing[2] }}>Recent Campus Activities</Text>
            </View>
          </View>
          {stats.activities.length === 0 ? (
            <Text variant="caption" color={theme.semantic.textSubtle} align="center" style={{ paddingVertical: theme.spacing[5] }}>
              No active operations logged today.
            </Text>
          ) : (
            <View>
              <View style={{ gap: theme.spacing[3.5] }}>
                {(isActivitiesExpanded
                  ? stats.activities
                  : stats.activities.slice(0, ACTIVITY_FOLD_COUNT)
                ).map((act) => {
                  const iconMeta = renderActivityIcon(act.type);
                  return (
                    <View key={act.id} style={styles.timelineRow}>
                      <View
                        style={[
                          styles.timelineDot,
                          { backgroundColor: iconMeta.bg, borderColor: iconMeta.border },
                        ]}
                      >
                        {iconMeta.icon}
                      </View>
                      <View style={{ flex: 1, marginLeft: theme.spacing[2.5] }}>
                        <Text
                          variant="caption"
                          weight="semibold"
                          color={theme.semantic.textSecondary}
                          style={{ lineHeight: theme.typography.lineHeights.sm }}
                        >
                          {act.description}
                        </Text>
                        <Text
                          variant="caption"
                          color={theme.semantic.textSubtle}
                          style={{ fontSize: theme.typography.sizes['2xs'], marginTop: theme.spacing[0.5] }}
                        >
                          {formatActivityTime(act.timestamp)}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
              <FoldToggle
                isExpanded={isActivitiesExpanded}
                onToggle={() => setIsActivitiesExpanded((prev) => !prev)}
                totalCount={stats.activities.length}
                visibleCount={ACTIVITY_FOLD_COUNT}
                noun="activities"
              />
            </View>
          )}
        </Card>

        {/* Notice Composer */}
        <View onLayout={(e) => setPostNoticeY(e.nativeEvent.layout.y)}>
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
            collapsible
            isExpanded={isDispatchExpanded}
            onToggleExpand={() => setIsDispatchExpanded(!isDispatchExpanded)}
          />
        </View>

        {/* SECTION 8: Published School Notices */}
        <View onLayout={(e) => setNoticesSecY(e.nativeEvent.layout.y)}>
          <NoticeBoardCard
            notices={notices}
            user={user}
            onEdit={onStartEditNotice}
            onDelete={onDeleteNotice}
            showEmptyCard={false}
          />
        </View>

        {/* SECTION 9: Administrative Shortcuts */}
        <Card>
          <View style={[styles.cardHeaderRow, { borderBottomColor: theme.semantic.borderSubtle }]}>
            <View style={styles.rowCenter}>
              <AlertCircle size={18} color={theme.blue[600]} />
              <Text variant="body" weight="bold" style={{ marginLeft: theme.spacing[2] }}>Administrative Shortcuts</Text>
            </View>
          </View>
          <View style={styles.shortcutGrid}>
            {shortcuts.map((item) => (
              <Pressable
                key={item.label}
                onPress={() => {
                  if (item.path === '#post-notice') scrollToNoticeComposer();
                  else router.push(item.path as never);
                }}
                style={({ pressed }) => [
                  styles.shortcutTile,
                  {
                    backgroundColor: theme.semantic.surface,
                    borderColor: theme.semantic.border,
                    borderRadius: theme.radii.xl,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <View style={[styles.shortcutCircle, { backgroundColor: item.bg }]}>
                  {item.icon}
                </View>
                <Text
                  variant="caption"
                  weight="bold"
                  color={theme.semantic.textSecondary}
                  align="center"
                  style={{ fontSize: theme.typography.sizes['2xs'], marginTop: theme.spacing[2] }}
                >
                  {item.label.toUpperCase()}
                </Text>
              </Pressable>
            ))}
          </View>
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    ...screenLayout.scrollContent,
  },
  bannerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bannerMeta: {
    marginTop: spacing[3],
    paddingTop: spacing[3],
    borderTopWidth: 1,
  },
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
  kpiLabel: {
    fontSize: typography.sizes['2xs'],
    letterSpacing: typography.trackingNumeric.wide,
  },
  kpiValRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: spacing[2],
  },
  cardHeaderRow: {
    paddingBottom: spacing[4],
    marginBottom: spacing[4],
    borderBottomWidth: 1,
  },
  boardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: spacing[4],
    marginBottom: spacing[4],
    borderBottomWidth: 1,
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  snapshotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2.5],
  },
  snapshotTile: {
    width: '48.3%',
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  snapshotTileFull: {
    width: '100%',
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  actionGrid: {
    gap: spacing[2.5],
  },
  actionTile: {
    padding: spacing[3.5],
    borderRadius: radii.xl,
    borderWidth: 1,
  },
  inlineLink: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing[2.5],
    alignSelf: 'flex-start',
  },
  smallRoundIcon: {
    width: spacing[7],
    height: spacing[7],
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing[1.5],
  },
  finSplitRow: {
    flexDirection: 'row',
    gap: spacing[2.5],
  },
  finStatBox: {
    flex: 1,
    padding: spacing[3],
    borderRadius: radii.xl,
    borderWidth: 1,
    alignItems: 'center',
  },
  progressLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressTrack: {
    width: '100%',
    height: spacing[2.5],
    borderRadius: radii.full,
    overflow: 'hidden',
    marginTop: spacing[1.5],
  },
  progressFill: {
    height: '100%',
    borderRadius: radii.full,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  timelineDot: {
    width: spacing[7],
    height: spacing[7],
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing[0.5],
  },
  shortcutGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2.5],
  },
  shortcutTile: {
    width: '48.3%',
    paddingVertical: spacing[3.5],
    paddingHorizontal: spacing[2.5],
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutCircle: {
    width: spacing[9],
    height: spacing[9],
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: spacing[3],
    marginBottom: spacing[3.5],
    borderBottomWidth: 1,
  },
  iconCircle: {
    width: spacing[10],
    height: spacing[10],
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  onboardItem: {
    padding: spacing[3.5],
    borderWidth: 1,
    gap: spacing[3],
  },
  onboardLeft: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[2.5],
  },
  stepBadge: {
    width: spacing[6],
    height: spacing[6],
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing[0.5],
  },
});
