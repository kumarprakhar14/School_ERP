import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { router } from 'expo-router';
import {
  buildInitialAttendanceRecords,
  computeAttendanceStats,
  getTeacherAttendanceSections,
  toAttendanceSubmitPayload,
  toISTDateString,
  type AcademicCalendarStatusResponse,
  type AttendanceStatus,
  type AuthUser,
  type ClassSummary,
  type TimeTableEntryItem,
} from '@schoolchakra/shared';
import { AlertCircle, Calendar, CheckCircle2, Search, Users, XCircle } from 'lucide-react-native';
import { Badge, Button, Card, ConfirmDialog, Select, Text } from '@/components/primitives';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { apis } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, screenLayout, spacing } from '@/theme/tokens';

interface SectionStudentRow {
  id: string;
  userId: string;
  user?: AuthUser;
}

export default function AttendanceScreen() {
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);
  const todayIST = useMemo(() => toISTDateString(), []);

  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [teacherTimetable, setTeacherTimetable] = useState<TimeTableEntryItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [date, setDate] = useState(todayIST);
  const [calendarStatus, setCalendarStatus] =
    useState<AcademicCalendarStatusResponse | null>(null);

  const [students, setStudents] = useState<SectionStudentRow[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<Record<string, AttendanceStatus>>({});
  const [loadingInit, setLoadingInit] = useState(true);
  const [initError, setInitError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [listError, setListError] = useState(false);
  const [listFetched, setListFetched] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);

  // Load initial classes + teacher timetable
  useEffect(() => {
    if (!user || user.role === 'STUDENT') {
      return;
    }
    let active = true;
    void (async () => {
      try {
        const requests: [Promise<ClassSummary[]>, Promise<TimeTableEntryItem[]>] = [
          apis.classes.list(),
          user.role === 'TEACHER' ? apis.timetable.list() : Promise.resolve([]),
        ];
        const [classRes, ttRes] = await Promise.all(requests);
        if (!active) return;
        setClasses(classRes);
        setTeacherTimetable(ttRes);
        setInitError(false);
      } catch {
        if (active) {
          setInitError(true);
          triggerToast('Failed to load classes', 'error');
        }
      } finally {
        if (active) setLoadingInit(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user, reloadKey]);

  // Fetch Academic Calendar status for chosen date
  useEffect(() => {
    if (!date || user?.role === 'STUDENT') return;
    let active = true;
    void (async () => {
      try {
        const res = await apis.academicCalendar.getStatusForDate(date);
        if (active) setCalendarStatus(res.data ?? null);
      } catch {
        if (active) setCalendarStatus(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [date, user?.role]);

  // Android hardware back button unsaved-changes guard
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (hasUnsavedChanges && !isLocked && !isSaved) {
        setShowLeaveConfirm(true);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [hasUnsavedChanges, isLocked, isSaved]);

  const teacherSections = useMemo(() => {
    if (user?.role !== 'TEACHER') return [];
    return getTeacherAttendanceSections({
      classes,
      teacherTimetable,
      teacherUserId: user.id,
      date,
    });
  }, [classes, date, teacherTimetable, user]);

  const selectedClassObj = useMemo(
    () => classes.find((c) => c.id === selectedClassId),
    [classes, selectedClassId]
  );

  const sectionOptions = useMemo(() => {
    return (selectedClassObj?.sections ?? []).map((sec) => ({
      label: sec.name,
      value: sec.id,
    }));
  }, [selectedClassObj]);

  const classOptions = useMemo(
    () => classes.map((c) => ({ label: `Class ${c.name}`, value: c.id })),
    [classes]
  );

  const teacherSectionOptions = useMemo(
    () => teacherSections.map((ts) => ({ label: ts.label, value: ts.sectionId })),
    [teacherSections]
  );

  const fetchStudentsAndAttendance = useCallback(async () => {
    if (!selectedClassId) return;
    const cls = classes.find((c) => c.id === selectedClassId);
    if (!cls) return;

    if (!selectedSectionId) {
      triggerToast(
        cls.sections && cls.sections.length > 0
          ? 'Please select a section for this class.'
          : 'This class has no sections configured.',
        'error'
      );
      return;
    }

    setLoadingList(true);
    try {
      const [studRes, attRes] = await Promise.all([
        apis.classes.getSectionStudents(selectedSectionId),
        apis.attendance.list({ sectionId: selectedSectionId, date }),
      ]);
      const targetStudents = studRes.data ?? [];
      setStudents(targetStudents);

      const initialized = buildInitialAttendanceRecords(targetStudents, attRes.data ?? []);
      setAttendanceRecords(initialized.records);
      setIsLocked(initialized.isLocked);
      setIsSaved(initialized.isSaved);
      setHasUnsavedChanges(false);
      setListError(false);
      setListFetched(true);
    } catch {
      setListError(true);
      triggerToast('Failed to fetch students or attendance', 'error');
    } finally {
      setLoadingList(false);
      setRefreshing(false);
    }
  }, [classes, date, selectedClassId, selectedSectionId]);

  const handleStateUpdate = async (
    action: 'lock' | 'unlock' | 'save',
    successMessage: string
  ) => {
    if (!selectedSectionId) {
      triggerToast('Please select a section first.', 'error');
      return;
    }
    try {
      const payload = { sectionId: selectedSectionId, date };
      if (action === 'lock') await apis.attendance.lock(payload);
      else if (action === 'unlock') await apis.attendance.unlock(payload);
      else await apis.attendance.finalizeSave(payload);

      triggerToast(successMessage, 'success');
      await fetchStudentsAndAttendance();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        `Failed to ${action} attendance`;
      triggerToast(msg, 'error');
    }
  };

  const handleSave = async (shouldLock = false) => {
    if (!selectedSectionId) {
      triggerToast('Please select a section first.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = toAttendanceSubmitPayload(selectedSectionId, date, attendanceRecords);
      await apis.attendance.saveDraft(payload);

      if (shouldLock) {
        await handleStateUpdate('lock', 'Attendance Locked!');
      } else {
        triggerToast('Attendance saved temporarily! Remember to lock it.', 'success');
        await fetchStudentsAndAttendance();
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to save attendance';
      triggerToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const markAll = (status: AttendanceStatus) => {
    if (isLocked || isSaved) return;
    const next: Record<string, AttendanceStatus> = {};
    for (const key of Object.keys(attendanceRecords)) {
      next[key] = status;
    }
    setAttendanceRecords(next);
    setHasUnsavedChanges(true);
  };

  const updateRecord = (studentId: string, status: AttendanceStatus) => {
    if (isLocked || isSaved) return;
    setAttendanceRecords((prev) => ({ ...prev, [studentId]: status }));
    setHasUnsavedChanges(true);
  };

  const stats = useMemo(() => computeAttendanceStats(attendanceRecords), [attendanceRecords]);

  if (!user) return null;

  if (user.role === 'STUDENT') {
    return (
      <EmptyState
        icon={Calendar}
        title="Student Attendance View Coming Soon"
        description="Your daily attendance summary is currently visible on your dashboard."
      />
    );
  }

  const readOnly = isLocked || isSaved;
  const fetchDisabled =
    !selectedClassId ||
    loadingList ||
    ((selectedClassObj?.sections?.length ?? 0) > 0 && !selectedSectionId);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              if (selectedSectionId) {
                setRefreshing(true);
                void fetchStudentsAndAttendance();
              }
            }}
            colors={[theme.blue[600]]}
          />
        }
      >
        <PageHeader
          title="Daily Attendance"
          subtitle="Select a class, section, and date to mark or finalize daily student attendance."
        />

        {/* Calendar Holiday/Vacation Notice */}
        {calendarStatus && calendarStatus.status !== 'WORKING' ? (
          <View
            style={[
              styles.calendarBanner,
              {
                backgroundColor:
                  calendarStatus.status === 'HOLIDAY'
                    ? theme.colors.red[50]
                    : theme.blue[50],
                borderColor:
                  calendarStatus.status === 'HOLIDAY'
                    ? theme.colors.red[200]
                    : theme.blue[200],
              },
            ]}
          >
            <Badge
              label={calendarStatus.status}
              variant={calendarStatus.status === 'HOLIDAY' ? 'danger' : 'brand'}
            />
            <Text variant="caption" weight="semibold" color={theme.semantic.textSecondary} style={{ marginTop: theme.spacing[1.5] }}>
              {calendarStatus.reason
                ? `Non-working day: ${calendarStatus.reason}`
                : `Marked as ${calendarStatus.status} in Academic Calendar.`}
            </Text>
          </View>
        ) : null}

        {/* Filters */}
        <Card>
          {loadingInit ? (
            <View style={{ paddingVertical: theme.spacing[5], alignItems: 'center' }}>
              <ActivityIndicator color={theme.blue[600]} />
            </View>
          ) : initError ? (
            <EmptyState
              icon={AlertCircle}
              variant="error"
              bare
              title="Couldn't load classes"
              description="Check your connection and try again."
              onRetry={() => setReloadKey((k) => k + 1)}
            />
          ) : (
            <View style={{ gap: theme.spacing[3.5] }}>
              {user.role === 'ADMIN' ? (
                <>
                  <Select
                    label="Class"
                    placeholder="Select Class"
                    value={selectedClassId}
                    options={classOptions}
                    onChange={(val) => {
                      setSelectedClassId(val);
                      setSelectedSectionId('');
                      setStudents([]);
                      setListFetched(false);
                      setListError(false);
                    }}
                  />
                  <Select
                    label="Section"
                    placeholder="Select Section"
                    value={selectedSectionId}
                    options={sectionOptions}
                    disabled={!selectedClassId}
                    onChange={(val) => {
                      setSelectedSectionId(val);
                      setStudents([]);
                      setListFetched(false);
                      setListError(false);
                    }}
                  />
                </>
              ) : (
                <Select
                  label="Assigned Classes"
                  placeholder={
                    teacherSectionOptions.length > 0
                      ? 'Select Assigned Section...'
                      : 'No classes assigned for selected weekday'
                  }
                  value={selectedSectionId}
                  options={teacherSectionOptions}
                  onChange={(secId) => {
                    setSelectedSectionId(secId);
                    const match = teacherSections.find((ts) => ts.sectionId === secId);
                    if (match) setSelectedClassId(match.classId);
                    setStudents([]);
                    setListFetched(false);
                    setListError(false);
                  }}
                />
              )}

              <DatePickerField
                label="Date"
                value={date}
                maxDate={todayIST}
                onChange={(nextDate) => {
                  setDate(nextDate);
                  setStudents([]);
                  setListFetched(false);
                  setListError(false);
                }}
              />

              <Button
                title={loadingList ? 'Loading...' : 'Fetch List'}
                onPress={fetchStudentsAndAttendance}
                loading={loadingList}
                disabled={fetchDisabled}
                leftIcon={<Search size={16} color={theme.colors.white} />}
                fullWidth
              />
            </View>
          )}
        </Card>

        {/* Student Attendance List */}
        {listError ? (
          <EmptyState
            icon={AlertCircle}
            variant="error"
            title="Couldn't load students or attendance"
            description="Check your connection and try again."
            onRetry={() => void fetchStudentsAndAttendance()}
          />
        ) : students.length > 0 ? (
          <Card padding={0} style={{ overflow: 'hidden' }}>
            <View
              style={[
                styles.listHeader,
                { backgroundColor: theme.semantic.surfaceSubtle, borderBottomColor: theme.semantic.borderSubtle },
              ]}
            >
              <View style={styles.titleStatusRow}>
                <Text variant="h3">Students ({students.length})</Text>
                {isSaved ? <Badge label="FINAL SAVED" variant="brand" /> : null}
                {isLocked && !isSaved ? <Badge label="LOCKED" variant="warning" /> : null}
              </View>

              <View style={styles.statsPillRow}>
                <Text variant="caption" weight="bold" color={theme.colors.emerald[700]}>
                  Present: {stats.present}
                </Text>
                <Text variant="caption" weight="bold" color={theme.colors.red[600]}>
                  Absent: {stats.absent}
                </Text>
                <Text variant="caption" weight="bold" color={theme.semantic.textSecondary}>
                  ({stats.presentPercentage}%)
                </Text>
              </View>

              <View style={styles.markAllRow}>
                <Button
                  title="Mark All Present"
                  size="sm"
                  variant="outline"
                  disabled={readOnly}
                  onPress={() => markAll('PRESENT')}
                  style={{ flex: 1 }}
                />
                <Button
                  title="Mark All Absent"
                  size="sm"
                  variant="secondary"
                  disabled={readOnly}
                  onPress={() => markAll('ABSENT')}
                  style={{ flex: 1 }}
                />
              </View>
            </View>

            <View>
              {students.map((student, idx) => {
                const status = attendanceRecords[student.userId] ?? 'PRESENT';
                const initial = student.user?.name?.charAt(0)?.toUpperCase() || 'S';

                return (
                  <View
                    key={student.userId}
                    style={[
                      styles.studentRow,
                      idx > 0 && { borderTopWidth: 1, borderTopColor: theme.semantic.borderSubtle },
                    ]}
                  >
                    <View style={styles.studentInfo}>
                      <View
                        style={[
                          styles.avatarCircle,
                          { backgroundColor: theme.semantic.surfaceMuted, borderColor: theme.semantic.border },
                        ]}
                      >
                        <Text variant="bodySmall" weight="bold" color={theme.semantic.textSecondary}>
                          {initial}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text variant="bodySmall" weight="bold">
                          {student.user?.name || 'Student'}
                        </Text>
                        <Text variant="caption" color={theme.semantic.textMuted}>
                          {student.user?.erpId || ''}
                        </Text>
                      </View>
                    </View>

                    <View
                      style={[
                        styles.segmentedWrap,
                        { backgroundColor: theme.semantic.surfaceMuted, borderRadius: theme.radii.lg },
                      ]}
                    >
                      <Pressable
                        disabled={readOnly}
                        onPress={() => updateRecord(student.userId, 'PRESENT')}
                        style={[
                          styles.segmentBtn,
                          status === 'PRESENT' && {
                            backgroundColor: theme.semantic.surface,
                            borderColor: theme.colors.emerald[200],
                            borderWidth: 1,
                          },
                          readOnly && { opacity: 0.65 },
                        ]}
                      >
                        <CheckCircle2
                          size={14}
                          color={
                            status === 'PRESENT'
                              ? theme.colors.emerald[600]
                              : theme.semantic.textSubtle
                          }
                        />
                        <Text
                          variant="caption"
                          weight="bold"
                          color={
                            status === 'PRESENT'
                              ? theme.colors.emerald[600]
                              : theme.semantic.textMuted
                          }
                          style={{ marginLeft: theme.spacing[1] }}
                        >
                          Present
                        </Text>
                      </Pressable>

                      <Pressable
                        disabled={readOnly}
                        onPress={() => updateRecord(student.userId, 'ABSENT')}
                        style={[
                          styles.segmentBtn,
                          status === 'ABSENT' && {
                            backgroundColor: theme.semantic.surface,
                            borderColor: theme.colors.red[200],
                            borderWidth: 1,
                          },
                          readOnly && { opacity: 0.65 },
                        ]}
                      >
                        <XCircle
                          size={14}
                          color={
                            status === 'ABSENT'
                              ? theme.colors.red[600]
                              : theme.semantic.textSubtle
                          }
                        />
                        <Text
                          variant="caption"
                          weight="bold"
                          color={
                            status === 'ABSENT'
                              ? theme.colors.red[600]
                              : theme.semantic.textMuted
                          }
                          style={{ marginLeft: theme.spacing[1] }}
                        >
                          Absent
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>

            {/* Save / Lock / Unlock / Finalize Actions */}
            <View
              style={[
                styles.footerBar,
                { backgroundColor: theme.semantic.surfaceSubtle, borderTopColor: theme.semantic.borderSubtle },
              ]}
            >
              {!isLocked && !isSaved ? (
                <>
                  <Button
                    title={saving ? 'Saving...' : 'Save Temp'}
                    variant="secondary"
                    loading={saving}
                    disabled={saving}
                    onPress={() => handleSave(false)}
                    style={{ flex: 1 }}
                  />
                  <Button
                    title="Lock Attendance"
                    variant="primary"
                    disabled={saving}
                    onPress={() => handleSave(true)}
                    style={{ flex: 1, backgroundColor: theme.colors.amber[600] }}
                  />
                </>
              ) : null}

              {isLocked && !isSaved ? (
                <>
                  <Button
                    title="Unlock"
                    variant="secondary"
                    onPress={() => handleStateUpdate('unlock', 'Attendance Unlocked!')}
                    style={{ flex: 1 }}
                  />
                  <Button
                    title="Final Save"
                    variant="primary"
                    onPress={() => handleStateUpdate('save', 'Attendance Finalized!')}
                    style={{ flex: 1 }}
                  />
                </>
              ) : null}

              {isSaved ? (
                <Button title="Permanently Saved" variant="secondary" disabled fullWidth />
              ) : null}
            </View>
          </Card>
        ) : listFetched ? (
          <EmptyState
            icon={Users}
            title="No students in this section"
            description="Add students to this section in Academics to mark attendance."
          />
        ) : null}
      </ScrollView>

      <ConfirmDialog
        isOpen={showLeaveConfirm}
        title="Unsaved Attendance"
        message="You have unsaved or unlocked attendance changes. Leave without saving?"
        confirmText="Leave"
        cancelText="Stay"
        variant="danger"
        onConfirm={() => {
          setShowLeaveConfirm(false);
          setHasUnsavedChanges(false);
          router.back();
        }}
        onCancel={() => setShowLeaveConfirm(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    ...screenLayout.scrollContent,
  },
  studentCard: {
    alignItems: 'center',
    paddingVertical: spacing[8],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
  },
  headerIcon: {
    width: spacing[10],
    height: spacing[10],
    borderRadius: radii.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarBanner: {
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  listHeader: {
    padding: spacing[3.5],
    borderBottomWidth: 1,
    gap: spacing[2.5],
  },
  titleStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing[2],
  },
  statsPillRow: {
    flexDirection: 'row',
    gap: spacing[3],
  },
  markAllRow: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  studentRow: {
    padding: spacing[3.5],
    gap: spacing[2.5],
  },
  studentInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
  },
  avatarCircle: {
    width: spacing[9],
    height: spacing[9],
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentedWrap: {
    flexDirection: 'row',
    padding: spacing[1],
    gap: spacing[1],
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing[2],
    borderRadius: radii.md,
  },
  footerBar: {
    flexDirection: 'row',
    padding: spacing[3.5],
    borderTopWidth: 1,
    gap: spacing[2.5],
  },
});
