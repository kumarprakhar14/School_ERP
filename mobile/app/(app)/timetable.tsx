import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  buildTimetableGrid,
  DAY_SHORT_LABELS,
  formatTimetableConflictMessage,
  SCHOOL_DAYS,
  type AuthUser,
  type ClassSummary,
  type DayOfWeek,
  type PeriodItem,
  type SubjectItem,
  type TimeTableEntryItem,
} from '@schoolchakra/shared';
import {
  BookOpen,
  Calendar,
  Clock,
  Edit3,
  GraduationCap,
  Plus,
  Trash2,
  User,
  Users,
} from 'lucide-react-native';
import {
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
  Select,
  Text,
} from '@/components/primitives';
import { apis } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, semanticColors, spacing } from '@/theme/tokens';

type ViewMode = 'class' | 'teacher';
type LayoutMode = 'day' | 'grid';

function getTeacherProfileId(user: AuthUser): string | undefined {
  const tp = user.teacherProfile as { id?: unknown } | null | undefined;
  return typeof tp?.id === 'string' ? tp.id : undefined;
}

export default function TimeTableScreen() {
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'ADMIN';

  const [timetable, setTimetable] = useState<TimeTableEntryItem[]>([]);
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [periods, setPeriods] = useState<PeriodItem[]>([]);
  const [teachers, setTeachers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [viewMode, setViewMode] = useState<ViewMode>('class');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('day');
  const [activeDay, setActiveDay] = useState<DayOfWeek>('MONDAY');

  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [selectedTeacherId, setSelectedTeacherId] = useState('');

  // Cell editor modal
  const [editingCell, setEditingCell] = useState<{
    day: DayOfWeek;
    period: PeriodItem;
    entry: TimeTableEntryItem | null;
  } | null>(null);
  const [cellSubjectId, setCellSubjectId] = useState('');
  const [cellTeacherId, setCellTeacherId] = useState('');
  const [cellSaving, setCellSaving] = useState(false);

  // Subject / Period modals
  const [showSubjectModal, setShowSubjectModal] = useState(false);
  const [subjectName, setSubjectName] = useState('');
  const [subjectCode, setSubjectCode] = useState('');

  const [showPeriodModal, setShowPeriodModal] = useState(false);
  const [editingPeriod, setEditingPeriod] = useState<PeriodItem | null>(null);
  const [periodName, setPeriodName] = useState('');
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [submittingMeta, setSubmittingMeta] = useState(false);

  // Delete entry confirm
  const [deleteEntryId, setDeleteEntryId] = useState<string | null>(null);

  const loadMetadata = useCallback(async () => {
    if (!user) return;
    try {
      if (isAdmin) {
        const [cls, subs, pers, tea] = await Promise.all([
          apis.classes.list(),
          apis.timetable.getSubjects(),
          apis.timetable.getPeriods(),
          apis.users.list({ role: 'TEACHER' }),
        ]);
        setClasses(cls);
        setSubjects(subs);
        setPeriods(pers);
        setTeachers(tea.data ?? []);
      } else {
        const pers = await apis.timetable.getPeriods();
        setPeriods(pers);
      }
    } catch {
      triggerToast('Failed to load timetable configuration', 'error');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void (async () => {
      try {
        if (isAdmin) {
          const [cls, subs, pers, tea] = await Promise.all([
            apis.classes.list(),
            apis.timetable.getSubjects(),
            apis.timetable.getPeriods(),
            apis.users.list({ role: 'TEACHER' }),
          ]);
          if (!active) return;
          setClasses(cls);
          setSubjects(subs);
          setPeriods(pers);
          setTeachers(tea.data ?? []);
        } else {
          const pers = await apis.timetable.getPeriods();
          if (active) setPeriods(pers);
        }
      } catch {
        if (active) triggerToast('Failed to load timetable configuration', 'error');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isAdmin, user]);

  const fetchTimetable = useCallback(
    async (isRefresh = false) => {
      if (!user) return;
      if (isAdmin) {
        if (viewMode === 'class' && !selectedClassId) {
          setTimetable([]);
          setRefreshing(false);
          return;
        }
        if (viewMode === 'teacher' && !selectedTeacherId) {
          setTimetable([]);
          setRefreshing(false);
          return;
        }
      }
      if (isRefresh) setRefreshing(true);
      try {
        const params =
          !isAdmin
            ? undefined
            : viewMode === 'class'
              ? { classId: selectedClassId, sectionId: selectedSectionId || undefined }
              : { teacherId: selectedTeacherId };
        const entries = await apis.timetable.list(params);
        setTimetable(entries);
      } catch {
        triggerToast('Failed to load timetable', 'error');
      } finally {
        setRefreshing(false);
      }
    },
    [isAdmin, selectedClassId, selectedSectionId, selectedTeacherId, user, viewMode]
  );

  useEffect(() => {
    if (!user) return;
    if (isAdmin) {
      if (viewMode === 'class' && !selectedClassId) {
        return;
      }
      if (viewMode === 'teacher' && !selectedTeacherId) {
        return;
      }
    }
    let active = true;
    void (async () => {
      try {
        const params =
          !isAdmin
            ? undefined
            : viewMode === 'class'
              ? { classId: selectedClassId, sectionId: selectedSectionId || undefined }
              : { teacherId: selectedTeacherId };
        const entries = await apis.timetable.list(params);
        if (active) setTimetable(entries);
      } catch {
        if (active) triggerToast('Failed to load timetable', 'error');
      }
    })();
    return () => {
      active = false;
    };
  }, [isAdmin, selectedClassId, selectedSectionId, selectedTeacherId, user, viewMode]);

  const grid = useMemo(
    () => buildTimetableGrid(periods, timetable, SCHOOL_DAYS),
    [periods, timetable]
  );

  const canEdit = Boolean(isAdmin && viewMode === 'class' && selectedClassId && selectedSectionId);
  const hasSelection = viewMode === 'class' ? Boolean(selectedClassId) : Boolean(selectedTeacherId);

  const classOptions = useMemo(
    () => classes.map((c) => ({ label: `Class ${c.name}`, value: c.id })),
    [classes]
  );

  const sectionOptions = useMemo(() => {
    const cls = classes.find((c) => c.id === selectedClassId);
    return (cls?.sections ?? []).map((s) => ({ label: `Section ${s.name}`, value: s.id }));
  }, [classes, selectedClassId]);

  const teacherOptions = useMemo(
    () =>
      teachers
        .map((t) => {
          const tpId = getTeacherProfileId(t);
          return tpId ? { label: t.name, value: tpId } : null;
        })
        .filter((x): x is { label: string; value: string } => Boolean(x)),
    [teachers]
  );

  const subjectOptions = useMemo(
    () => subjects.map((s) => ({ label: s.code ? `${s.name} (${s.code})` : s.name, value: s.id })),
    [subjects]
  );

  const selectedTeacherName = useMemo(() => {
    if (!selectedTeacherId) return null;
    return teacherOptions.find((t) => t.value === selectedTeacherId)?.label ?? null;
  }, [selectedTeacherId, teacherOptions]);

  const handleCellPress = (day: DayOfWeek, period: PeriodItem, entry: TimeTableEntryItem | null) => {
    if (!canEdit) return;
    setEditingCell({ day, period, entry });
    setCellSubjectId(entry?.subjectId || '');
    setCellTeacherId(entry?.teacherId || '');
  };

  const handleSaveCell = async () => {
    if (!editingCell || !cellSubjectId || !cellTeacherId) return;
    setCellSaving(true);
    try {
      if (editingCell.entry) {
        await apis.timetable.deleteEntry(editingCell.entry.id);
      }
      await apis.timetable.createEntry({
        classId: selectedClassId,
        sectionId: selectedSectionId,
        subjectId: cellSubjectId,
        teacherId: cellTeacherId,
        periodId: editingCell.period.id,
        dayOfWeek: editingCell.day,
      });
      triggerToast(editingCell.entry ? 'Entry updated' : 'Entry added', 'success');
      setEditingCell(null);
      await fetchTimetable(true);
    } catch (err: unknown) {
      const resp = (err as { response?: { status?: number; data?: { message?: string } } })?.response;
      const teacherName = teacherOptions.find((t) => t.value === cellTeacherId)?.label;
      const msg = formatTimetableConflictMessage({
        statusCode: resp?.status,
        serverMessage: resp?.data?.message,
        day: editingCell.day,
        periodName: editingCell.period.name,
        teacherName,
      });
      triggerToast(msg, 'error');
    } finally {
      setCellSaving(false);
    }
  };

  const handleCreateSubject = async () => {
    if (!subjectName.trim()) return;
    setSubmittingMeta(true);
    try {
      await apis.timetable.createSubject({
        name: subjectName.trim(),
        code: subjectCode.trim() || undefined,
      });
      triggerToast('Subject created', 'success');
      setSubjectName('');
      setSubjectCode('');
      setShowSubjectModal(false);
      await loadMetadata();
    } catch {
      triggerToast('Failed to create subject', 'error');
    } finally {
      setSubmittingMeta(false);
    }
  };

  const handleSavePeriod = async () => {
    if (!periodName.trim() || !periodStart.trim() || !periodEnd.trim()) return;
    setSubmittingMeta(true);
    try {
      if (editingPeriod) {
        await apis.timetable.updatePeriod(editingPeriod.id, {
          name: periodName.trim(),
          startTime: periodStart.trim(),
          endTime: periodEnd.trim(),
        });
        triggerToast('Period updated', 'success');
      } else {
        await apis.timetable.createPeriod({
          name: periodName.trim(),
          startTime: periodStart.trim(),
          endTime: periodEnd.trim(),
        });
        triggerToast('Period created', 'success');
      }
      setShowPeriodModal(false);
      setEditingPeriod(null);
      setPeriodName('');
      setPeriodStart('');
      setPeriodEnd('');
      await loadMetadata();
    } catch {
      triggerToast(editingPeriod ? 'Failed to update period' : 'Failed to create period', 'error');
    } finally {
      setSubmittingMeta(false);
    }
  };

  const confirmDeleteEntry = async () => {
    if (!deleteEntryId) return;
    try {
      await apis.timetable.deleteEntry(deleteEntryId);
      triggerToast('Entry deleted successfully', 'success');
      await fetchTimetable(true);
    } catch {
      triggerToast('Failed to delete entry', 'error');
    } finally {
      setDeleteEntryId(null);
    }
  };

  if (!user) return null;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void loadMetadata();
              void fetchTimetable(true);
            }}
            colors={[theme.blue[600]]}
          />
        }
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <View
              style={[
                styles.headerIcon,
                { backgroundColor: theme.colors.indigo[100], borderColor: theme.colors.indigo[100] },
              ]}
            >
              <Calendar size={20} color={theme.colors.indigo[600]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="h2">Time Table</Text>
              <Text variant="caption" color={theme.semantic.textMuted}>
                {canEdit ? 'Tap any period card or cell to edit' : 'Manage and view class schedules'}
              </Text>
            </View>
          </View>
        </View>

        {isAdmin ? (
          <View style={styles.adminButtonsRow}>
            <Button
              title="Subject"
              size="sm"
              variant="secondary"
              leftIcon={<Plus size={14} color={theme.semantic.textSecondary} />}
              onPress={() => {
                setSubjectName('');
                setSubjectCode('');
                setShowSubjectModal(true);
              }}
              style={{ flex: 1 }}
            />
            <Button
              title="Period"
              size="sm"
              variant="secondary"
              leftIcon={<Plus size={14} color={theme.semantic.textSecondary} />}
              onPress={() => {
                setEditingPeriod(null);
                setPeriodName('');
                setPeriodStart('');
                setPeriodEnd('');
                setShowPeriodModal(true);
              }}
              style={{ flex: 1 }}
            />
          </View>
        ) : null}

        {/* Admin Mode Switch & Filters */}
        {isAdmin ? (
          <Card>
            <View style={[styles.segmented, { backgroundColor: theme.semantic.surfaceMuted }]}>
              <Pressable
                onPress={() => {
                  if (viewMode !== 'class') {
                    setViewMode('class');
                    setTimetable([]);
                  }
                }}
                style={[styles.segTab, viewMode === 'class' && styles.segTabActive]}
              >
                <GraduationCap
                  size={15}
                  color={viewMode === 'class' ? theme.semantic.textPrimary : theme.semantic.textMuted}
                />
                <Text
                  variant="bodySmall"
                  weight="semibold"
                  color={viewMode === 'class' ? theme.semantic.textPrimary : theme.semantic.textMuted}
                  style={{ marginLeft: theme.spacing[1.5] }}
                >
                  Class View
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  if (viewMode !== 'teacher') {
                    setViewMode('teacher');
                    setTimetable([]);
                  }
                }}
                style={[styles.segTab, viewMode === 'teacher' && styles.segTabActive]}
              >
                <Users
                  size={15}
                  color={viewMode === 'teacher' ? theme.semantic.textPrimary : theme.semantic.textMuted}
                />
                <Text
                  variant="bodySmall"
                  weight="semibold"
                  color={viewMode === 'teacher' ? theme.semantic.textPrimary : theme.semantic.textMuted}
                  style={{ marginLeft: theme.spacing[1.5] }}
                >
                  Teacher View
                </Text>
              </Pressable>
            </View>

            <View style={{ gap: theme.spacing[3], marginTop: theme.spacing[3.5] }}>
              {viewMode === 'class' ? (
                <>
                  <Select
                    label="Class"
                    placeholder="Select Class..."
                    value={selectedClassId}
                    options={classOptions}
                    onChange={(val) => {
                      setSelectedClassId(val);
                      setSelectedSectionId('');
                    }}
                  />
                  <Select
                    label="Section"
                    placeholder="Select Section..."
                    value={selectedSectionId}
                    options={sectionOptions}
                    disabled={!selectedClassId}
                    onChange={setSelectedSectionId}
                  />
                  {canEdit ? (
                    <View style={[styles.tipBar, { backgroundColor: theme.blue[50], borderColor: theme.blue[100] }]}>
                      <Edit3 size={14} color={theme.blue[600]} />
                      <Text variant="caption" weight="semibold" color={theme.blue[700]} style={{ marginLeft: theme.spacing[1.5] }}>
                        Tap any slot to assign or edit subject and teacher
                      </Text>
                    </View>
                  ) : null}
                </>
              ) : (
                <>
                  <Select
                    label="Teacher"
                    placeholder="Select Teacher..."
                    searchable
                    value={selectedTeacherId}
                    options={teacherOptions}
                    onChange={setSelectedTeacherId}
                  />
                  {selectedTeacherName ? (
                    <View
                      style={[
                        styles.tipBar,
                        { backgroundColor: theme.colors.purple[100], borderColor: theme.colors.purple[200] },
                      ]}
                    >
                      <User size={14} color={theme.colors.purple[600]} />
                      <Text
                        variant="caption"
                        weight="semibold"
                        color={theme.colors.purple[700]}
                        style={{ marginLeft: theme.spacing[1.5] }}
                      >
                        {selectedTeacherName}&apos;s schedule
                      </Text>
                    </View>
                  ) : null}
                </>
              )}
            </View>
          </Card>
        ) : null}

        {/* Layout Mode Toggle (Day Cards vs Matrix Grid) */}
        <View style={styles.layoutRow}>
          <Text variant="caption" weight="bold" color={theme.semantic.textMuted}>
            LAYOUT
          </Text>
          <View style={[styles.layoutToggle, { backgroundColor: theme.semantic.surfaceMuted }]}>
            <Pressable
              onPress={() => setLayoutMode('day')}
              style={[styles.layoutBtn, layoutMode === 'day' && styles.layoutBtnActive]}
            >
              <Text
                variant="caption"
                weight="bold"
                color={layoutMode === 'day' ? theme.blue[600] : theme.semantic.textMuted}
              >
                Day View
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setLayoutMode('grid')}
              style={[styles.layoutBtn, layoutMode === 'grid' && styles.layoutBtnActive]}
            >
              <Text
                variant="caption"
                weight="bold"
                color={layoutMode === 'grid' ? theme.blue[600] : theme.semantic.textMuted}
              >
                Week Grid
              </Text>
            </Pressable>
          </View>
        </View>

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={theme.blue[600]} />
          </View>
        ) : !hasSelection && isAdmin ? (
          <Card style={styles.emptyCard}>
            <Text variant="bodySmall" color={theme.semantic.textMuted} align="center">
              {viewMode === 'class'
                ? 'Please select a class to view or manage the timetable.'
                : 'Please select a teacher to view their schedule.'}
            </Text>
          </Card>
        ) : grid.periods.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Text variant="bodySmall" color={theme.semantic.textMuted} align="center">
              No periods configured yet.
            </Text>
          </Card>
        ) : layoutMode === 'day' ? (
          <View style={{ gap: theme.spacing[3] }}>
            {/* Day chips */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayTabs}>
              {grid.days.map((day) => {
                const selected = day === activeDay;
                return (
                  <Pressable
                    key={day}
                    onPress={() => setActiveDay(day)}
                    style={[
                      styles.dayChip,
                      {
                        backgroundColor: selected ? theme.blue[600] : theme.semantic.surface,
                        borderColor: selected ? theme.blue[600] : theme.semantic.border,
                      },
                    ]}
                  >
                    <Text
                      variant="bodySmall"
                      weight="bold"
                      color={selected ? theme.colors.white : theme.semantic.textSecondary}
                    >
                      {DAY_SHORT_LABELS[day]}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {grid.periods.map((period) => {
              const entry = grid.getCell(activeDay, period.id);
              const teacherViewCell = viewMode === 'teacher';

              return (
                <Card key={period.id} padding={4}>
                  <View style={styles.periodCardHeader}>
                    <View style={styles.rowCenter}>
                      <Clock size={14} color={theme.semantic.textSubtle} />
                      <Text variant="bodySmall" weight="bold" style={{ marginLeft: theme.spacing[1.5] }}>
                        {period.name}
                      </Text>
                    </View>
                    <View style={styles.rowCenter}>
                      <Text variant="caption" color={theme.semantic.textMuted}>
                        {period.startTime} - {period.endTime}
                      </Text>
                      {isAdmin ? (
                        <Pressable
                          onPress={() => {
                            setEditingPeriod(period);
                            setPeriodName(period.name);
                            setPeriodStart(period.startTime);
                            setPeriodEnd(period.endTime);
                            setShowPeriodModal(true);
                          }}
                          hitSlop={8}
                          style={{ marginLeft: theme.spacing[2] }}
                        >
                          <Edit3 size={14} color={theme.blue[600]} />
                        </Pressable>
                      ) : null}
                    </View>
                  </View>

                  <Pressable
                    disabled={!canEdit}
                    onPress={() => handleCellPress(activeDay, period, entry)}
                    style={[
                      styles.slotBox,
                      entry
                        ? {
                            backgroundColor: teacherViewCell ? theme.colors.purple[50] : theme.blue[50],
                            borderColor: teacherViewCell ? theme.colors.purple[200] : theme.blue[100],
                          }
                        : {
                            backgroundColor: theme.semantic.surfaceSubtle,
                            borderColor: theme.semantic.border,
                            borderStyle: 'dashed',
                          },
                    ]}
                  >
                    {entry ? (
                      <View>
                        <Text
                          variant="body"
                          weight="bold"
                          color={teacherViewCell ? theme.colors.purple[900] : theme.blue[900]}
                        >
                          {teacherViewCell
                            ? `${entry.class?.name ?? ''}${entry.section ? ` - ${entry.section.name}` : ''}`
                            : entry.subject?.name || 'Subject'}
                        </Text>

                        {teacherViewCell ? (
                          <View style={[styles.rowCenter, { marginTop: theme.spacing[1] }]}>
                            <BookOpen size={13} color={theme.semantic.textMuted} />
                            <Text variant="caption" color={theme.semantic.textSecondary} style={{ marginLeft: theme.spacing[1] }}>
                              {entry.subject?.name}
                            </Text>
                          </View>
                        ) : (
                          <View style={{ gap: theme.spacing[0.5], marginTop: theme.spacing[1] }}>
                            {user.role !== 'TEACHER' && entry.teacher?.user?.name ? (
                              <View style={styles.rowCenter}>
                                <User size={13} color={theme.semantic.textMuted} />
                                <Text variant="caption" color={theme.semantic.textSecondary} style={{ marginLeft: theme.spacing[1] }}>
                                  {entry.teacher.user.name}
                                </Text>
                              </View>
                            ) : null}
                            {user.role !== 'STUDENT' && entry.class?.name ? (
                              <View style={styles.rowCenter}>
                                <BookOpen size={13} color={theme.semantic.textMuted} />
                                <Text variant="caption" color={theme.semantic.textSecondary} style={{ marginLeft: theme.spacing[1] }}>
                                  {entry.class.name}
                                  {entry.section ? ` - ${entry.section.name}` : ''}
                                </Text>
                              </View>
                            ) : null}
                          </View>
                        )}
                      </View>
                    ) : (
                      <Text
                        variant="caption"
                        weight="semibold"
                        color={canEdit ? theme.blue[600] : theme.semantic.textSubtle}
                        align="center"
                      >
                        {canEdit ? '+ Assign Slot' : 'Free'}
                      </Text>
                    )}
                  </Pressable>
                </Card>
              );
            })}
          </View>
        ) : (
          /* Horizontal Scroll Week Matrix Grid */
          <Card padding={0} style={{ overflow: 'hidden' }}>
            <ScrollView horizontal showsHorizontalScrollIndicator>
              <View>
                <View style={[styles.matrixRow, { backgroundColor: theme.semantic.surfaceSubtle, borderBottomWidth: 1, borderBottomColor: theme.semantic.border }]}>
                  <View style={[styles.matrixPeriodCell, styles.matrixCellBorder, { borderRightColor: theme.semantic.border }]}>
                    <Text variant="caption" weight="bold" color={theme.semantic.textSecondary}>PERIOD</Text>
                  </View>
                  {grid.days.map((day) => (
                    <View key={day} style={[styles.matrixDayCell, styles.matrixCellBorder, { borderRightColor: theme.semantic.border }]}>
                      <Text variant="caption" weight="bold" color={theme.semantic.textSecondary} align="center">
                        {DAY_SHORT_LABELS[day].toUpperCase()}
                      </Text>
                    </View>
                  ))}
                </View>

                {grid.periods.map((period) => (
                  <View key={period.id} style={[styles.matrixRow, { borderBottomWidth: 1, borderBottomColor: theme.semantic.borderSubtle }]}>
                    <View style={[styles.matrixPeriodCell, styles.matrixCellBorder, { borderRightColor: theme.semantic.border }]}>
                      <Text variant="caption" weight="bold">{period.name}</Text>
                      <Text
                        variant="caption"
                        color={theme.semantic.textMuted}
                        style={{ fontSize: theme.typography.sizes['2xs'] }}
                      >
                        {period.startTime}-{period.endTime}
                      </Text>
                    </View>
                    {grid.days.map((day) => {
                      const entry = grid.getCell(day, period.id);
                      return (
                        <Pressable
                          key={`${period.id}-${day}`}
                          disabled={!canEdit}
                          onPress={() => handleCellPress(day, period, entry)}
                          style={[
                            styles.matrixDayCell,
                            styles.matrixCellBorder,
                            {
                              borderRightColor: theme.semantic.borderSubtle,
                              backgroundColor: entry ? theme.blue[50] : theme.semantic.surface,
                            },
                          ]}
                        >
                          {entry ? (
                            <View>
                              <Text variant="caption" weight="bold" color={theme.blue[900]} numberOfLines={1}>
                                {viewMode === 'teacher'
                                  ? `${entry.class?.name ?? ''}-${entry.section?.name ?? ''}`
                                  : entry.subject?.name}
                              </Text>
                              <Text
                                variant="caption"
                                color={theme.semantic.textSecondary}
                                style={{ fontSize: theme.typography.sizes['2xs'] }}
                                numberOfLines={1}
                              >
                                {viewMode === 'teacher'
                                  ? entry.subject?.name
                                  : entry.teacher?.user?.name}
                              </Text>
                            </View>
                          ) : (
                            <Text
                              variant="caption"
                              color={theme.semantic.textSubtle}
                              align="center"
                              style={{ fontSize: theme.typography.sizes['2xs'] }}
                            >
                              {canEdit ? '+' : 'Free'}
                            </Text>
                          )}
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>
            </ScrollView>
          </Card>
        )}
      </ScrollView>

      {/* Edit Timetable Cell Modal */}
      <Modal
        visible={Boolean(editingCell)}
        onClose={() => setEditingCell(null)}
        title={
          editingCell
            ? `${DAY_SHORT_LABELS[editingCell.day]} · ${editingCell.period.name}`
            : 'Edit Slot'
        }
      >
        <View style={{ gap: theme.spacing[3.5] }}>
          <Select
            label="Subject"
            placeholder="Select Subject..."
            searchable
            value={cellSubjectId}
            options={subjectOptions}
            onChange={setCellSubjectId}
          />
          <Select
            label="Teacher"
            placeholder="Select Teacher..."
            searchable
            value={cellTeacherId}
            options={teacherOptions}
            onChange={setCellTeacherId}
          />
          <View style={styles.modalActions}>
            <Button
              title={editingCell?.entry ? 'Update' : 'Save'}
              loading={cellSaving}
              disabled={!cellSubjectId || !cellTeacherId || cellSaving}
              onPress={handleSaveCell}
              style={{ flex: 1 }}
            />
            {editingCell?.entry ? (
              <Button
                title="Delete"
                variant="danger"
                onPress={() => {
                  const id = editingCell.entry?.id;
                  setEditingCell(null);
                  if (id) setDeleteEntryId(id);
                }}
                leftIcon={<Trash2 size={15} color={theme.colors.white} />}
              />
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Add Subject Modal */}
      <Modal
        visible={showSubjectModal}
        onClose={() => setShowSubjectModal(false)}
        title="Add Subject"
      >
        <View style={{ gap: theme.spacing[3.5] }}>
          <Input
            label="Subject Name"
            placeholder="e.g. Mathematics"
            value={subjectName}
            onChangeText={setSubjectName}
          />
          <Input
            label="Subject Code (Optional)"
            placeholder="e.g. MAT101"
            value={subjectCode}
            onChangeText={setSubjectCode}
          />
          <Button
            title="Create Subject"
            loading={submittingMeta}
            disabled={!subjectName.trim() || submittingMeta}
            onPress={handleCreateSubject}
            fullWidth
          />
        </View>
      </Modal>

      {/* Add / Edit Period Modal */}
      <Modal
        visible={showPeriodModal}
        onClose={() => {
          setShowPeriodModal(false);
          setEditingPeriod(null);
        }}
        title={editingPeriod ? 'Edit Period' : 'Add Period'}
      >
        <View style={{ gap: theme.spacing[3.5] }}>
          <Input
            label="Period Name"
            placeholder="e.g. Period 1, Lunch Break"
            value={periodName}
            onChangeText={setPeriodName}
          />
          <View style={styles.timeInputsRow}>
            <Input
              label="Start Time (HH:MM)"
              placeholder="09:00"
              value={periodStart}
              onChangeText={setPeriodStart}
              containerStyle={{ flex: 1 }}
            />
            <Input
              label="End Time (HH:MM)"
              placeholder="09:45"
              value={periodEnd}
              onChangeText={setPeriodEnd}
              containerStyle={{ flex: 1 }}
            />
          </View>
          <Button
            title={editingPeriod ? 'Save Changes' : 'Create Period'}
            loading={submittingMeta}
            disabled={!periodName.trim() || !periodStart.trim() || !periodEnd.trim() || submittingMeta}
            onPress={handleSavePeriod}
            fullWidth
          />
        </View>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteEntryId)}
        title="Delete Entry"
        message="Are you sure you want to delete this timetable entry?"
        confirmText="Delete"
        cancelText="Cancel"
        onConfirm={confirmDeleteEntry}
        onCancel={() => setDeleteEntryId(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: spacing[7],
    gap: spacing[4],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    flex: 1,
  },
  headerIcon: {
    width: spacing[10],
    height: spacing[10],
    borderRadius: radii.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminButtonsRow: {
    flexDirection: 'row',
    gap: spacing[2.5],
  },
  segmented: {
    flexDirection: 'row',
    padding: spacing[1],
    borderRadius: radii.lg,
    gap: spacing[1],
  },
  segTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing[2],
    borderRadius: radii.md,
  },
  segTabActive: {
    backgroundColor: semanticColors.surface,
  },
  tipBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing[2.5],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  layoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  layoutToggle: {
    flexDirection: 'row',
    padding: spacing[1],
    borderRadius: radii.lg,
    gap: spacing[1],
  },
  layoutBtn: {
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1.5],
    borderRadius: radii.md,
  },
  layoutBtnActive: {
    backgroundColor: semanticColors.surface,
  },
  loadingWrap: {
    paddingVertical: spacing[12],
    alignItems: 'center',
  },
  emptyCard: {
    paddingVertical: spacing[8],
    alignItems: 'center',
  },
  dayTabs: {
    gap: spacing[2],
    paddingVertical: spacing[0.5],
  },
  dayChip: {
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  periodCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing[2.5],
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  slotBox: {
    padding: spacing[3.5],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  matrixRow: {
    flexDirection: 'row',
  },
  matrixPeriodCell: {
    width: 100,
    padding: spacing[2.5],
    justifyContent: 'center',
  },
  matrixDayCell: {
    width: 118,
    padding: spacing[2.5],
    justifyContent: 'center',
  },
  matrixCellBorder: {
    borderRightWidth: 1,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing[2.5],
    marginTop: spacing[1],
  },
  timeInputsRow: {
    flexDirection: 'row',
    gap: spacing[2.5],
  },
});
