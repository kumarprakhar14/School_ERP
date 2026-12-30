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
  type AuthUser,
  type ClassSummary,
  type SectionSummary,
  type TimeTableEntryItem,
} from '@schoolchakra/shared';
import { AlertCircle, BookOpen, ChevronDown, ChevronRight, Edit3, Plus, Trash2, Users } from 'lucide-react-native';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
  Text,
} from '@/components/primitives';
import { FoldToggle } from '@/components/ui/FoldToggle';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { CardGridSkeleton } from '@/components/ui/Skeleton';
import { apis } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, screenLayout, spacing } from '@/theme/tokens';

const SUBJECT_FOLD_COUNT = 6;
const CLASS_FOLD_COUNT = 6;
const STUDENT_FOLD_COUNT = 8;

interface SectionStudentRow {
  id: string;
  userId: string;
  user?: AuthUser;
}

interface ClassWithTeachers extends ClassSummary {
  sections?: (SectionSummary & {
    _count?: { students?: number };
    teacherAssignments?: { teacher?: { user?: { id?: string } } }[];
  })[];
}

export default function AcademicsScreen() {
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'ADMIN';

  const [classes, setClasses] = useState<ClassWithTeachers[]>([]);
  const [timetable, setTimetable] = useState<TimeTableEntryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Expanded section student list
  const [expandedSectionId, setExpandedSectionId] = useState<string | null>(null);
  const [sectionStudents, setSectionStudents] = useState<SectionStudentRow[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [studentsError, setStudentsError] = useState(false);
  const [isSubjectsExpanded, setIsSubjectsExpanded] = useState(false);
  const [isClassesExpanded, setIsClassesExpanded] = useState(false);
  const [showAllSectionStudents, setShowAllSectionStudents] = useState(false);

  // Modals
  const [showAddClass, setShowAddClass] = useState(false);
  const [addSectionForClassId, setAddSectionForClassId] = useState<string | null>(null);
  const [editingClass, setEditingClass] = useState<ClassWithTeachers | null>(null);
  const [editingSection, setEditingSection] = useState<SectionSummary | null>(null);
  const [deleteSectionId, setDeleteSectionId] = useState<string | null>(null);

  const [classNameInput, setClassNameInput] = useState('');
  const [sectionNameInput, setSectionNameInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (!user) return;
      if (isRefresh) setRefreshing(true);
      try {
        if (user.role === 'STUDENT') {
          const tt = await apis.timetable.list();
          setTimetable(tt);
        } else {
          const cls = await apis.classes.list();
          setClasses(cls as ClassWithTeachers[]);
        }
        setLoadError(false);
      } catch {
        setLoadError(true);
        triggerToast(
          user.role === 'STUDENT' ? 'Failed to load subjects' : 'Failed to load classes',
          'error'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user]
  );

  useEffect(() => {
    if (!user) return;
    let active = true;
    void (async () => {
      try {
        if (user.role === 'STUDENT') {
          const tt = await apis.timetable.list();
          if (active) setTimetable(tt);
        } else {
          const cls = await apis.classes.list();
          if (active) setClasses(cls as ClassWithTeachers[]);
        }
        if (active) setLoadError(false);
      } catch {
        if (active) {
          setLoadError(true);
          triggerToast(
            user.role === 'STUDENT' ? 'Failed to load subjects' : 'Failed to load classes',
            'error'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user]);

  const studentSubjects = useMemo(() => {
    const map = new Map<string, { name: string; teachers: string[] }>();
    for (const entry of timetable) {
      const subjectId = entry.subject?.id;
      const subjectName = entry.subject?.name;
      if (!subjectId || !subjectName) continue;
      if (!map.has(subjectId)) {
        map.set(subjectId, { name: subjectName, teachers: [] });
      }
      const teacherName = entry.teacher?.user?.name;
      const current = map.get(subjectId)!;
      if (teacherName && !current.teachers.includes(teacherName)) {
        current.teachers.push(teacherName);
      }
    }
    return Array.from(map.entries()).map(([id, item]) => ({ id, ...item }));
  }, [timetable]);

  const visibleClasses = useMemo(() => {
    if (user?.role !== 'TEACHER') return classes;
    return classes
      .map((cls) => ({
        ...cls,
        sections: (cls.sections ?? []).filter((sec) =>
          sec.teacherAssignments?.some((ta) => ta.teacher?.user?.id === user.id)
        ),
      }))
      .filter((cls) => (cls.sections?.length ?? 0) > 0);
  }, [classes, user]);

  const fetchSectionStudents = useCallback(async (sectionId: string) => {
    setLoadingStudents(true);
    setStudentsError(false);
    try {
      const res = await apis.classes.getSectionStudents(sectionId);
      setSectionStudents(res.data ?? []);
      setStudentsError(false);
    } catch {
      setStudentsError(true);
      triggerToast('Failed to load students', 'error');
      setSectionStudents([]);
    } finally {
      setLoadingStudents(false);
    }
  }, []);

  const handleToggleSection = async (sectionId: string) => {
    if (expandedSectionId === sectionId) {
      setExpandedSectionId(null);
      return;
    }
    setExpandedSectionId(sectionId);
    setShowAllSectionStudents(false);
    setSectionStudents([]);
    await fetchSectionStudents(sectionId);
  };

  const handleCreateClass = async () => {
    const name = classNameInput.trim();
    if (!name) return;
    setSubmitting(true);
    try {
      await apis.classes.createClass(name);
      triggerToast('Class created successfully', 'success');
      setClassNameInput('');
      setShowAddClass(false);
      await loadData(true);
    } catch {
      triggerToast('Failed to create class', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSection = async () => {
    const name = sectionNameInput.trim();
    if (!addSectionForClassId || !name) return;
    setSubmitting(true);
    try {
      await apis.classes.createSection(addSectionForClassId, name);
      triggerToast('Section created successfully', 'success');
      setSectionNameInput('');
      setAddSectionForClassId(null);
      await loadData(true);
    } catch {
      triggerToast('Failed to create section', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateClass = async () => {
    const name = classNameInput.trim();
    if (!editingClass || !name) return;
    setSubmitting(true);
    try {
      await apis.classes.updateClass(editingClass.id, name);
      triggerToast('Class updated successfully', 'success');
      setClassNameInput('');
      setEditingClass(null);
      await loadData(true);
    } catch {
      triggerToast('Failed to update class', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateSection = async () => {
    const name = sectionNameInput.trim();
    if (!editingSection || !name) return;
    setSubmitting(true);
    try {
      await apis.classes.updateSection(editingSection.id, name);
      triggerToast('Section updated successfully', 'success');
      setSectionNameInput('');
      setEditingSection(null);
      await loadData(true);
    } catch {
      triggerToast('Failed to update section', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDeleteSection = async () => {
    if (!deleteSectionId) return;
    setSubmitting(true);
    try {
      await apis.classes.deleteSection(deleteSectionId);
      triggerToast('Section deleted successfully', 'success');
      if (expandedSectionId === deleteSectionId) {
        setExpandedSectionId(null);
      }
      await loadData(true);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to delete section';
      triggerToast(msg, 'error');
    } finally {
      setSubmitting(false);
      setDeleteSectionId(null);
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
            onRefresh={() => loadData(true)}
            colors={[theme.blue[600]]}
          />
        }
      >
        <PageHeader
          title="Academics"
          subtitle="Manage classes, sections, and assigned teachers."
          actions={
            isAdmin ? (
              <Button
                title="Add Class"
                size="sm"
                leftIcon={<Plus size={15} color={theme.colors.white} />}
                onPress={() => {
                  setClassNameInput('');
                  setShowAddClass(true);
                }}
              />
            ) : null
          }
        />

        {loading ? (
          <CardGridSkeleton count={6} />
        ) : loadError ? (
          <EmptyState
            icon={AlertCircle}
            variant="error"
            title={user.role === 'STUDENT' ? "Couldn't load your subjects" : "Couldn't load classes"}
            description="Check your connection and try again."
            onRetry={() => void loadData()}
          />
        ) : user.role === 'STUDENT' ? (
          studentSubjects.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              variant="first-use"
              title="No subjects assigned yet"
              description="Your subjects and teachers will appear once your timetable is published."
            />
          ) : (
            <View>
              <View style={{ gap: theme.spacing[3] }}>
                {(isSubjectsExpanded
                  ? studentSubjects
                  : studentSubjects.slice(0, SUBJECT_FOLD_COUNT)
                ).map((subject) => (
                  <Card key={subject.id}>
                    <View style={[styles.subjectIcon, { backgroundColor: theme.blue[50] }]}>
                      <BookOpen size={22} color={theme.blue[600]} />
                    </View>
                    <Text variant="h3" style={{ marginTop: theme.spacing[3] }}>
                      {subject.name}
                    </Text>
                    <View style={[styles.subjectFooter, { borderTopColor: theme.semantic.borderSubtle }]}>
                      <Users size={15} color={theme.semantic.textSubtle} style={{ marginTop: theme.spacing[0.5] }} />
                      <View style={{ flex: 1, marginLeft: theme.spacing[2] }}>
                        <Text
                          variant="caption"
                          weight="bold"
                          color={theme.semantic.textSubtle}
                          style={{ fontSize: theme.typography.sizes['2xs'] }}
                        >
                          ASSIGNED TEACHERS
                        </Text>
                        <Text variant="bodySmall" weight="medium" color={theme.semantic.textSecondary} style={{ marginTop: theme.spacing[0.5] }}>
                          {subject.teachers.length > 0 ? subject.teachers.join(', ') : 'TBA'}
                        </Text>
                      </View>
                    </View>
                  </Card>
                ))}
              </View>
              <FoldToggle
                isExpanded={isSubjectsExpanded}
                onToggle={() => setIsSubjectsExpanded((prev) => !prev)}
                totalCount={studentSubjects.length}
                visibleCount={SUBJECT_FOLD_COUNT}
                noun="subjects"
              />
            </View>
          )
        ) : visibleClasses.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            variant="first-use"
            title="No classes found"
            description={isAdmin ? 'Tap "Add Class" to get started.' : 'Classes will appear here once configured.'}
          />
        ) : (
          <View>
            <View style={{ gap: theme.spacing[3.5] }}>
              {(isClassesExpanded
                ? visibleClasses
                : visibleClasses.slice(0, CLASS_FOLD_COUNT)
              ).map((cls) => {
              const sections = cls.sections ?? [];
              return (
                <Card key={cls.id} padding={0} style={{ overflow: 'hidden' }}>
                  <View
                    style={[
                      styles.classHeader,
                      {
                        backgroundColor: theme.semantic.surfaceSubtle,
                        borderBottomColor: theme.semantic.borderSubtle,
                      },
                    ]}
                  >
                    <View style={styles.rowCenter}>
                      <Text variant="h3">Class {cls.name}</Text>
                      {isAdmin ? (
                        <Pressable
                          onPress={() => {
                            setClassNameInput(cls.name);
                            setEditingClass(cls);
                          }}
                          hitSlop={8}
                          style={{ marginLeft: theme.spacing[2.5] }}
                        >
                          <Text variant="caption" weight="bold" color={theme.blue[600]}>
                            Edit
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>

                    <Badge
                      label={`${sections.length} Section${sections.length === 1 ? '' : 's'}`}
                      variant="brand"
                    />
                  </View>

                  <View style={styles.sectionsBody}>
                    {sections.length === 0 ? (
                      <Text variant="caption" color={theme.semantic.textSubtle} align="center" style={{ paddingVertical: theme.spacing[3] }}>
                        No sections added yet.
                      </Text>
                    ) : (
                      sections.map((sec) => {
                        const isExpanded = expandedSectionId === sec.id;
                        return (
                          <View
                            key={sec.id}
                            style={[
                              styles.sectionBox,
                              {
                                borderColor: isExpanded ? theme.blue[200] : theme.semantic.border,
                                borderRadius: theme.radii.lg,
                              },
                            ]}
                          >
                            <Pressable
                              onPress={() => handleToggleSection(sec.id)}
                              style={[
                                styles.sectionRow,
                                isExpanded && { backgroundColor: theme.blue[50] },
                              ]}
                            >
                              <View style={[styles.rowCenter, { flex: 1 }]}>
                                <View
                                  style={[
                                    styles.sectionBadge,
                                    { backgroundColor: theme.semantic.surfaceMuted },
                                  ]}
                                >
                                  <Text variant="bodySmall" weight="bold" color={theme.semantic.textSecondary}>
                                    {sec.name}
                                  </Text>
                                </View>
                                <Text variant="bodySmall" weight="semibold" style={{ marginLeft: theme.spacing[2.5] }}>
                                  Section {sec.name}
                                </Text>
                              </View>

                              <View style={[styles.rowCenter, { gap: theme.spacing[2.5] }]}>
                                <View style={styles.rowCenter}>
                                  <Users size={13} color={theme.semantic.textSubtle} />
                                  <Text variant="caption" color={theme.semantic.textMuted} style={{ marginLeft: theme.spacing[1] }}>
                                    {sec._count?.students ?? 0}
                                  </Text>
                                </View>

                                {isAdmin ? (
                                  <View style={styles.rowCenter}>
                                    <Pressable
                                      onPress={() => {
                                        setSectionNameInput(sec.name);
                                        setEditingSection(sec);
                                      }}
                                      hitSlop={8}
                                      style={{ padding: theme.spacing[1] }}
                                    >
                                      <Edit3 size={15} color={theme.blue[600]} />
                                    </Pressable>
                                    <Pressable
                                      onPress={() => setDeleteSectionId(sec.id)}
                                      hitSlop={8}
                                      style={{ padding: theme.spacing[1], marginLeft: theme.spacing[1] }}
                                    >
                                      <Trash2 size={15} color={theme.colors.red[600]} />
                                    </Pressable>
                                  </View>
                                ) : null}

                                {isExpanded ? (
                                  <ChevronDown size={16} color={theme.semantic.textSubtle} />
                                ) : (
                                  <ChevronRight size={16} color={theme.semantic.textSubtle} />
                                )}
                              </View>
                            </Pressable>

                            {isExpanded ? (
                              <View
                                style={[
                                  styles.studentsDrawer,
                                  {
                                    backgroundColor: theme.semantic.surfaceSubtle,
                                    borderTopColor: theme.semantic.borderSubtle,
                                  },
                                ]}
                              >
                                {loadingStudents ? (
                                  <ActivityIndicator
                                    size="small"
                                    color={theme.blue[600]}
                                    style={{ marginVertical: theme.spacing[3] }}
                                  />
                                ) : studentsError ? (
                                  <View style={[styles.rowCenter, { paddingVertical: theme.spacing[2], justifyContent: 'center' }]}>
                                    <Text variant="caption" color={theme.colors.red[600]} style={{ flex: 1, textAlign: 'center' }}>
                                      Failed to load students.
                                    </Text>
                                    <Pressable
                                      onPress={() => expandedSectionId && void fetchSectionStudents(expandedSectionId)}
                                      accessibilityRole="button"
                                      hitSlop={8}
                                    >
                                      <Text variant="caption" weight="bold" color={theme.blue[700]}>
                                        Retry
                                      </Text>
                                    </Pressable>
                                  </View>
                                ) : sectionStudents.length === 0 ? (
                                  <Text variant="caption" color={theme.semantic.textMuted} align="center" style={{ paddingVertical: theme.spacing[2] }}>
                                    No students in this section.
                                  </Text>
                                ) : (
                                  <View>
                                    <View style={{ gap: theme.spacing[2] }}>
                                      {(showAllSectionStudents
                                        ? sectionStudents
                                        : sectionStudents.slice(0, STUDENT_FOLD_COUNT)
                                      ).map((stu) => (
                                        <View
                                          key={stu.id}
                                          style={[
                                            styles.studentRow,
                                            {
                                              backgroundColor: theme.semantic.surface,
                                              borderColor: theme.semantic.border,
                                            },
                                          ]}
                                        >
                                          <View style={[styles.rowCenter, { flex: 1 }]}>
                                            <View style={[styles.avatar, { backgroundColor: theme.blue[100] }]}>
                                              <Text variant="caption" weight="bold" color={theme.blue[600]}>
                                                {stu.user?.name?.charAt(0)?.toUpperCase() || 'S'}
                                              </Text>
                                            </View>
                                            <Text variant="bodySmall" weight="medium" style={{ marginLeft: theme.spacing[2.5] }}>
                                              {stu.user?.name || 'Student'}
                                            </Text>
                                          </View>
                                          <Badge label={stu.user?.erpId || '—'} variant="neutral" />
                                        </View>
                                      ))}
                                    </View>
                                    <FoldToggle
                                      isExpanded={showAllSectionStudents}
                                      onToggle={() => setShowAllSectionStudents((prev) => !prev)}
                                      totalCount={sectionStudents.length}
                                      visibleCount={STUDENT_FOLD_COUNT}
                                      noun="students"
                                    />
                                  </View>
                                )}
                              </View>
                            ) : null}
                          </View>
                        );
                      })
                    )}

                    {isAdmin ? (
                      <Button
                        title="Add Section"
                        size="sm"
                        variant="outline"
                        leftIcon={<Plus size={14} color={theme.blue[700]} />}
                        onPress={() => {
                          setSectionNameInput('');
                          setAddSectionForClassId(cls.id);
                        }}
                        fullWidth
                      />
                    ) : null}
                  </View>
                </Card>
              );
            })}
            </View>
            <FoldToggle
              isExpanded={isClassesExpanded}
              onToggle={() => setIsClassesExpanded((prev) => !prev)}
              totalCount={visibleClasses.length}
              visibleCount={CLASS_FOLD_COUNT}
              noun="classes"
            />
          </View>
        )}
      </ScrollView>

      {/* Add Class Modal */}
      <Modal visible={showAddClass} onClose={() => setShowAddClass(false)} title="Add New Class">
        <View style={{ gap: theme.spacing[3.5] }}>
          <Input
            label="Class Name"
            placeholder="e.g. 10, 11, XII"
            value={classNameInput}
            onChangeText={setClassNameInput}
          />
          <Button
            title="Create Class"
            loading={submitting}
            disabled={submitting || !classNameInput.trim()}
            onPress={handleCreateClass}
            fullWidth
          />
        </View>
      </Modal>

      {/* Add Section Modal */}
      <Modal
        visible={Boolean(addSectionForClassId)}
        onClose={() => setAddSectionForClassId(null)}
        title="Add Section"
      >
        <View style={{ gap: theme.spacing[3.5] }}>
          <Input
            label="Section Name"
            placeholder="e.g. A, B, Science"
            value={sectionNameInput}
            onChangeText={setSectionNameInput}
          />
          <Button
            title="Create Section"
            loading={submitting}
            disabled={submitting || !sectionNameInput.trim()}
            onPress={handleCreateSection}
            fullWidth
          />
        </View>
      </Modal>

      {/* Edit Class Modal */}
      <Modal
        visible={Boolean(editingClass)}
        onClose={() => setEditingClass(null)}
        title="Edit Class"
      >
        <View style={{ gap: theme.spacing[3.5] }}>
          <Input
            label="Class Name"
            value={classNameInput}
            onChangeText={setClassNameInput}
          />
          <Button
            title="Save Changes"
            loading={submitting}
            disabled={submitting || !classNameInput.trim()}
            onPress={handleUpdateClass}
            fullWidth
          />
        </View>
      </Modal>

      {/* Edit Section Modal */}
      <Modal
        visible={Boolean(editingSection)}
        onClose={() => setEditingSection(null)}
        title="Edit Section"
      >
        <View style={{ gap: theme.spacing[3.5] }}>
          <Input
            label="Section Name"
            value={sectionNameInput}
            onChangeText={setSectionNameInput}
          />
          <Button
            title="Save Changes"
            loading={submitting}
            disabled={submitting || !sectionNameInput.trim()}
            onPress={handleUpdateSection}
            fullWidth
          />
        </View>
      </Modal>

      {/* Delete Section Confirm */}
      <ConfirmDialog
        isOpen={Boolean(deleteSectionId)}
        title="Delete Section"
        message="Are you sure you want to delete this section? This will remove all students and timetable associated with it. This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        isLoading={submitting}
        onConfirm={confirmDeleteSection}
        onCancel={() => setDeleteSectionId(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    ...screenLayout.scrollContent,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2.5],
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
  loadingWrap: {
    paddingVertical: spacing[12],
    alignItems: 'center',
  },
  emptyCard: {
    paddingVertical: spacing[8],
    alignItems: 'center',
  },
  subjectIcon: {
    width: spacing[11],
    height: spacing[11],
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subjectFooter: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: spacing[3.5],
    paddingTop: spacing[3],
    borderTopWidth: 1,
  },
  classHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing[4],
    borderBottomWidth: 1,
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionsBody: {
    padding: spacing[3.5],
    gap: spacing[2.5],
  },
  sectionBox: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing[3],
  },
  sectionBadge: {
    width: spacing[7],
    height: spacing[7],
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  studentsDrawer: {
    padding: spacing[3],
    borderTopWidth: 1,
  },
  studentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing[2.5],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  avatar: {
    width: spacing[7],
    height: spacing[7],
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
