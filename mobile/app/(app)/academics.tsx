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
import { BookOpen, ChevronDown, ChevronRight, Edit3, Plus, Trash2, Users } from 'lucide-react-native';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
  Text,
} from '@/components/primitives';
import { apis } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';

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
  const [refreshing, setRefreshing] = useState(false);

  // Expanded section student list
  const [expandedSectionId, setExpandedSectionId] = useState<string | null>(null);
  const [sectionStudents, setSectionStudents] = useState<SectionStudentRow[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);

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
      } catch {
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
      } catch {
        if (active) {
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

  const handleToggleSection = async (sectionId: string) => {
    if (expandedSectionId === sectionId) {
      setExpandedSectionId(null);
      return;
    }
    setExpandedSectionId(sectionId);
    setLoadingStudents(true);
    try {
      const res = await apis.classes.getSectionStudents(sectionId);
      setSectionStudents(res.data ?? []);
    } catch {
      triggerToast('Failed to load students', 'error');
      setSectionStudents([]);
    } finally {
      setLoadingStudents(false);
    }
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
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <View
              style={[
                styles.headerIcon,
                { backgroundColor: theme.blue[100], borderColor: theme.blue[200] },
              ]}
            >
              <BookOpen size={20} color={theme.blue[600]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="h2">Academics</Text>
              <Text variant="caption" color={theme.colors.gray[500]}>
                Manage classes, sections, and subjects
              </Text>
            </View>
          </View>

          {isAdmin ? (
            <Button
              title="Add Class"
              size="sm"
              variant="gradient"
              leftIcon={<Plus size={15} color={theme.colors.white} />}
              onPress={() => {
                setClassNameInput('');
                setShowAddClass(true);
              }}
            />
          ) : null}
        </View>

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={theme.blue[600]} />
          </View>
        ) : user.role === 'STUDENT' ? (
          studentSubjects.length === 0 ? (
            <Card style={styles.emptyCard}>
              <Text variant="bodySmall" color={theme.colors.gray[500]} align="center">
                No subjects or timetable assigned yet.
              </Text>
            </Card>
          ) : (
            <View style={{ gap: 12 }}>
              {studentSubjects.map((subject) => (
                <Card key={subject.id}>
                  <View style={[styles.subjectIcon, { backgroundColor: theme.blue[50] }]}>
                    <BookOpen size={22} color={theme.blue[600]} />
                  </View>
                  <Text variant="h3" style={{ marginTop: 12 }}>
                    {subject.name}
                  </Text>
                  <View style={[styles.subjectFooter, { borderTopColor: theme.colors.gray[100] }]}>
                    <Users size={15} color={theme.colors.gray[400]} style={{ marginTop: 2 }} />
                    <View style={{ flex: 1, marginLeft: 8 }}>
                      <Text variant="caption" weight="bold" color={theme.colors.gray[400]} style={{ fontSize: 10 }}>
                        ASSIGNED TEACHERS
                      </Text>
                      <Text variant="bodySmall" weight="medium" color={theme.colors.gray[700]} style={{ marginTop: 2 }}>
                        {subject.teachers.length > 0 ? subject.teachers.join(', ') : 'TBA'}
                      </Text>
                    </View>
                  </View>
                </Card>
              ))}
            </View>
          )
        ) : visibleClasses.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Text variant="bodySmall" color={theme.colors.gray[500]} align="center">
              No classes found. {isAdmin ? 'Tap "Add Class" to get started.' : ''}
            </Text>
          </Card>
        ) : (
          <View style={{ gap: 14 }}>
            {visibleClasses.map((cls) => {
              const sections = cls.sections ?? [];
              return (
                <Card key={cls.id} padding={0} style={{ overflow: 'hidden' }}>
                  <View
                    style={[
                      styles.classHeader,
                      {
                        backgroundColor: theme.colors.gray[50],
                        borderBottomColor: theme.colors.gray[100],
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
                          style={{ marginLeft: 10 }}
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
                      <Text variant="caption" color={theme.colors.gray[400]} align="center" style={{ paddingVertical: 12 }}>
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
                                borderColor: isExpanded ? theme.blue[200] : theme.colors.gray[100],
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
                                    { backgroundColor: theme.colors.gray[100] },
                                  ]}
                                >
                                  <Text variant="bodySmall" weight="bold" color={theme.colors.gray[700]}>
                                    {sec.name}
                                  </Text>
                                </View>
                                <Text variant="bodySmall" weight="semibold" style={{ marginLeft: 10 }}>
                                  Section {sec.name}
                                </Text>
                              </View>

                              <View style={[styles.rowCenter, { gap: 10 }]}>
                                <View style={styles.rowCenter}>
                                  <Users size={13} color={theme.colors.gray[400]} />
                                  <Text variant="caption" color={theme.colors.gray[500]} style={{ marginLeft: 4 }}>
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
                                      style={{ padding: 4 }}
                                    >
                                      <Edit3 size={15} color={theme.blue[600]} />
                                    </Pressable>
                                    <Pressable
                                      onPress={() => setDeleteSectionId(sec.id)}
                                      hitSlop={8}
                                      style={{ padding: 4, marginLeft: 4 }}
                                    >
                                      <Trash2 size={15} color={theme.colors.red[600]} />
                                    </Pressable>
                                  </View>
                                ) : null}

                                {isExpanded ? (
                                  <ChevronDown size={16} color={theme.colors.gray[400]} />
                                ) : (
                                  <ChevronRight size={16} color={theme.colors.gray[400]} />
                                )}
                              </View>
                            </Pressable>

                            {isExpanded ? (
                              <View
                                style={[
                                  styles.studentsDrawer,
                                  {
                                    backgroundColor: theme.colors.gray[50],
                                    borderTopColor: theme.colors.gray[100],
                                  },
                                ]}
                              >
                                {loadingStudents ? (
                                  <ActivityIndicator
                                    size="small"
                                    color={theme.blue[600]}
                                    style={{ marginVertical: 12 }}
                                  />
                                ) : sectionStudents.length === 0 ? (
                                  <Text variant="caption" color={theme.colors.gray[500]} align="center" style={{ paddingVertical: 8 }}>
                                    No students in this section.
                                  </Text>
                                ) : (
                                  <View style={{ gap: 8 }}>
                                    {sectionStudents.map((stu) => (
                                      <View
                                        key={stu.id}
                                        style={[
                                          styles.studentRow,
                                          {
                                            backgroundColor: theme.colors.white,
                                            borderColor: theme.colors.gray[100],
                                          },
                                        ]}
                                      >
                                        <View style={[styles.rowCenter, { flex: 1 }]}>
                                          <View style={[styles.avatar, { backgroundColor: theme.blue[100] }]}>
                                            <Text variant="caption" weight="bold" color={theme.blue[600]}>
                                              {stu.user?.name?.charAt(0)?.toUpperCase() || 'S'}
                                            </Text>
                                          </View>
                                          <Text variant="bodySmall" weight="medium" style={{ marginLeft: 10 }}>
                                            {stu.user?.name || 'Student'}
                                          </Text>
                                        </View>
                                        <Badge label={stu.user?.erpId || '—'} variant="neutral" />
                                      </View>
                                    ))}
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
        )}
      </ScrollView>

      {/* Add Class Modal */}
      <Modal visible={showAddClass} onClose={() => setShowAddClass(false)} title="Add New Class">
        <View style={{ gap: 14 }}>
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
        <View style={{ gap: 14 }}>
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
        <View style={{ gap: 14 }}>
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
        <View style={{ gap: 14 }}>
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
    paddingBottom: 28,
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingWrap: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  emptyCard: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  subjectIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subjectFooter: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  classHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionsBody: {
    padding: 14,
    gap: 10,
  },
  sectionBox: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
  },
  sectionBadge: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  studentsDrawer: {
    padding: 12,
    borderTopWidth: 1,
  },
  studentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
