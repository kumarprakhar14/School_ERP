import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {
  formatDateIST,
  toISTDateString,
  type AssignmentItem,
  type AssignmentSubmissionItem,
  type ClassSummary,
  type UploadFileInput,
} from '@schoolchakra/shared';
import { AlertCircle, BookOpen, Calendar, Check, FileText, Plus, Upload } from 'lucide-react-native';
import { Button, Card, Input, Modal, Select, Text } from '@/components/primitives';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { EmptyState } from '@/components/ui/EmptyState';
import { FoldToggle } from '@/components/ui/FoldToggle';
import { PageHeader } from '@/components/ui/PageHeader';
import { CardGridSkeleton } from '@/components/ui/Skeleton';
import { apis } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, screenLayout, spacing } from '@/theme/tokens';

const ASSIGNMENT_FOLD_COUNT = 6;
const SUBMISSION_FOLD_COUNT = 5;

export default function AssignmentsScreen() {
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);
  const canCreate = user?.role === 'TEACHER' || user?.role === 'ADMIN';

  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Create modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState(() => toISTDateString());
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [createFile, setCreateFile] = useState<UploadFileInput | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Student submit modal state
  const [submitAssignmentId, setSubmitAssignmentId] = useState<string | null>(null);
  const [submitUrl, setSubmitUrl] = useState('');
  const [submitFile, setSubmitFile] = useState<UploadFileInput | null>(null);

  // Lazy-loaded submissions state
  const [expandedAssignmentId, setExpandedAssignmentId] = useState<string | null>(null);
  const [submissionsMap, setSubmissionsMap] = useState<
    Record<string, AssignmentSubmissionItem[]>
  >({});
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [isAssignmentsExpanded, setIsAssignmentsExpanded] = useState(false);
  const [expandedSubmissionsLists, setExpandedSubmissionsLists] = useState<Record<string, boolean>>({});

  const loadAssignments = useCallback(
    async (isRefresh = false) => {
      if (!user) return;
      if (isRefresh) setRefreshing(true);
      try {
        const res = await apis.assignments.list();
        setAssignments(res.data ?? []);
        setLoadError(false);
        if (canCreate) {
          const cls = await apis.classes.list().catch(() => []);
          setClasses(cls);
        }
      } catch {
        setLoadError(true);
        triggerToast('Failed to load assignments', 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [canCreate, user]
  );

  useEffect(() => {
    if (!user) return;
    let active = true;
    void (async () => {
      try {
        const [assignRes, classRes] = await Promise.all([
          apis.assignments.list(),
          canCreate ? apis.classes.list().catch(() => []) : Promise.resolve([]),
        ]);
        if (!active) return;
        setAssignments(assignRes.data ?? []);
        setClasses(classRes);
        setLoadError(false);
      } catch {
        if (active) {
          setLoadError(true);
          triggerToast('Failed to load assignments', 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [canCreate, user]);

  const classOptions = useMemo(
    () => classes.map((c) => ({ label: `Class ${c.name}`, value: c.id })),
    [classes]
  );

  const sectionOptions = useMemo(() => {
    const cls = classes.find((c) => c.id === classId);
    return (cls?.sections ?? []).map((s) => ({ label: `Section ${s.name}`, value: s.id }));
  }, [classes, classId]);

  const pickDocument = async (onSelect: (file: UploadFileInput) => void) => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      onSelect({
        uri: asset.uri,
        name: asset.name || 'attachment',
        type: asset.mimeType || 'application/octet-stream',
      });
    } catch {
      triggerToast('Could not open file picker', 'error');
    }
  };

  const openExternalUrl = async (url?: string | null) => {
    if (!url) return;
    try {
      await Linking.openURL(url);
    } catch {
      triggerToast('Unable to open resource link', 'error');
    }
  };

  const handleToggleSubmissions = async (assignmentId: string) => {
    if (expandedAssignmentId === assignmentId) {
      setExpandedAssignmentId(null);
      return;
    }
    setExpandedAssignmentId(assignmentId);
    if (!submissionsMap[assignmentId]) {
      setLoadingSubmissions(true);
      try {
        const res = await apis.assignments.getSubmissions(assignmentId);
        setSubmissionsMap((prev) => ({ ...prev, [assignmentId]: res.data ?? [] }));
      } catch {
        triggerToast('Failed to load submissions', 'error');
      } finally {
        setLoadingSubmissions(false);
      }
    }
  };

  const handleCreateAssignment = async () => {
    if (!title.trim() || !description.trim() || !dueDate || !sectionId) {
      triggerToast('Please fill all required fields', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apis.assignments.create({
        title: title.trim(),
        description: description.trim(),
        dueDate,
        sectionId,
        file: createFile,
      });
      triggerToast('Assignment posted successfully', 'success');
      setShowAddModal(false);
      setTitle('');
      setDescription('');
      setDueDate(toISTDateString());
      setClassId('');
      setSectionId('');
      setCreateFile(null);
      await loadAssignments(true);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to post assignment';
      triggerToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitAssignment = async () => {
    if (!submitAssignmentId) return;
    if (!submitFile && !submitUrl.trim()) {
      triggerToast('Please attach a file or paste a URL', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apis.assignments.submit(submitAssignmentId, {
        file: submitFile,
        fileUrl: submitUrl.trim() || undefined,
      });
      triggerToast('Assignment submitted successfully', 'success');
      setSubmitAssignmentId(null);
      setSubmitFile(null);
      setSubmitUrl('');
      await loadAssignments(true);
    } catch {
      triggerToast('Failed to submit assignment', 'error');
    } finally {
      setSubmitting(false);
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
            onRefresh={() => loadAssignments(true)}
            colors={[theme.blue[600]]}
          />
        }
      >
        <PageHeader
          title="Assignments"
          subtitle="Track coursework, deadlines, and student submissions."
          actions={
            canCreate ? (
              <Button
                title="New"
                size="sm"
                leftIcon={<Plus size={15} color={theme.colors.white} />}
                onPress={() => setShowAddModal(true)}
              />
            ) : null
          }
        />

        {loading ? (
          <CardGridSkeleton count={4} />
        ) : loadError ? (
          <EmptyState
            icon={AlertCircle}
            variant="error"
            title="Couldn't load assignments"
            description="Check your connection and try again."
            onRetry={() => void loadAssignments()}
          />
        ) : assignments.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            variant="first-use"
            title="No assignments found"
            description={canCreate ? 'Tap "New" to post a class assignment.' : 'New classwork and homework will appear here.'}
          />
        ) : (
          <View>
            <View style={{ gap: theme.spacing[3.5] }}>
              {(isAssignmentsExpanded
                ? assignments
                : assignments.slice(0, ASSIGNMENT_FOLD_COUNT)
              ).map((assign) => {
              const subCount = assign._count?.submissions ?? 0;
              const isExpanded = expandedAssignmentId === assign.id;
              const subs = submissionsMap[assign.id] ?? [];
              const classLabel =
                assign.section?.class?.name || assign.class?.name || 'N/A';

              return (
                <Card key={assign.id}>
                  <Text variant="h3">{assign.title}</Text>
                  {assign.description ? (
                    <Text
                      variant="bodySmall"
                      color={theme.semantic.textSecondary}
                      style={{ marginTop: theme.spacing[1.5] }}
                      numberOfLines={3}
                    >
                      {assign.description}
                    </Text>
                  ) : null}

                  <View
                    style={[
                      styles.dueBar,
                      {
                        backgroundColor: theme.semantic.surfaceSubtle,
                        borderColor: theme.semantic.border,
                        borderRadius: theme.radii.md,
                      },
                    ]}
                  >
                    <Calendar size={15} color={theme.colors.indigo[600]} />
                    <Text
                      variant="caption"
                      weight="semibold"
                      color={theme.semantic.textSecondary}
                      style={{ marginLeft: theme.spacing[2] }}
                    >
                      Due: {formatDateIST(assign.dueDate, 'medium')}
                    </Text>
                  </View>

                  <View style={[styles.metaRow, { borderTopColor: theme.semantic.borderSubtle }]}>
                    <Text variant="caption" color={theme.semantic.textMuted} style={{ flex: 1 }}>
                      {assign.teacher?.name ? `By ${assign.teacher.name} • ` : ''}
                      Class {classLabel}
                      {assign.section?.name ? ` (${assign.section.name})` : ''}
                    </Text>
                    {assign.fileUrl ? (
                      <Pressable
                        onPress={() => openExternalUrl(assign.fileUrl)}
                        style={styles.resourceLink}
                      >
                        <FileText size={14} color={theme.blue[600]} />
                        <Text
                          variant="caption"
                          weight="bold"
                          color={theme.blue[600]}
                          style={{ marginLeft: theme.spacing[1] }}
                        >
                          View Resource
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>

                  {user.role === 'STUDENT' ? (
                    <View style={[styles.footerSection, { borderTopColor: theme.semantic.borderSubtle }]}>
                      {assign.submissions && assign.submissions.length > 0 ? (
                        <View
                          style={[
                            styles.submittedBadge,
                            { backgroundColor: theme.colors.emerald[50] },
                          ]}
                        >
                          <Check size={15} color={theme.colors.emerald[600]} />
                          <Text
                            variant="bodySmall"
                            weight="bold"
                            color={theme.colors.emerald[600]}
                            style={{ marginLeft: theme.spacing[1.5] }}
                          >
                            Submitted
                          </Text>
                        </View>
                      ) : (
                        <Button
                          title="Turn In Work"
                          size="sm"
                          variant="outline"
                          onPress={() => {
                            setSubmitFile(null);
                            setSubmitUrl('');
                            setSubmitAssignmentId(assign.id);
                          }}
                          fullWidth
                        />
                      )}
                    </View>
                  ) : (
                    <View style={[styles.footerSection, { borderTopColor: theme.semantic.borderSubtle }]}>
                      <View style={styles.submissionsHeader}>
                        <Text variant="bodySmall" weight="bold" color={theme.semantic.textSecondary}>
                          Submissions ({subCount})
                        </Text>
                        {subCount > 0 ? (
                          <Pressable onPress={() => handleToggleSubmissions(assign.id)} hitSlop={8}>
                            <Text variant="caption" weight="bold" color={theme.colors.indigo[600]}>
                              {isExpanded ? 'Hide Submissions' : 'View Submissions'}
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>

                      {subCount === 0 ? (
                        <Text variant="caption" color={theme.semantic.textSubtle} style={{ marginTop: theme.spacing[1.5] }}>
                          No submissions yet.
                        </Text>
                      ) : null}

                      {isExpanded ? (
                        <View style={{ marginTop: theme.spacing[2.5] }}>
                          {loadingSubmissions && !submissionsMap[assign.id] ? (
                            <ActivityIndicator size="small" color={theme.colors.indigo[600]} />
                          ) : subs.length === 0 ? (
                            <Text variant="caption" color={theme.semantic.textSubtle}>
                              No submissions yet.
                            </Text>
                          ) : (
                            <View>
                              <View style={{ gap: theme.spacing[2] }}>
                                {(expandedSubmissionsLists[assign.id]
                                  ? subs
                                  : subs.slice(0, SUBMISSION_FOLD_COUNT)
                                ).map((sub) => (
                                  <View
                                    key={sub.id}
                                    style={[
                                      styles.submissionRow,
                                      {
                                        backgroundColor: theme.semantic.surfaceSubtle,
                                        borderColor: theme.semantic.border,
                                      },
                                    ]}
                                  >
                                    <View style={{ flex: 1 }}>
                                      <Text variant="bodySmall" weight="bold">
                                        {sub.student?.name || 'Student'}
                                      </Text>
                                      <Text variant="caption" color={theme.semantic.textMuted}>
                                        {sub.student?.erpId || ''}
                                      </Text>
                                    </View>
                                    <Pressable
                                      onPress={() => openExternalUrl(sub.fileUrl)}
                                      style={[styles.viewPill, { backgroundColor: theme.blue[50] }]}
                                    >
                                      <FileText size={13} color={theme.blue[600]} />
                                      <Text
                                        variant="caption"
                                        weight="bold"
                                        color={theme.blue[600]}
                                        style={{ marginLeft: theme.spacing[1] }}
                                      >
                                        View
                                      </Text>
                                    </Pressable>
                                  </View>
                                ))}
                              </View>
                              <FoldToggle
                                isExpanded={Boolean(expandedSubmissionsLists[assign.id])}
                                onToggle={() =>
                                  setExpandedSubmissionsLists((prev) => ({
                                    ...prev,
                                    [assign.id]: !prev[assign.id],
                                  }))
                                }
                                totalCount={subs.length}
                                visibleCount={SUBMISSION_FOLD_COUNT}
                                noun="submissions"
                              />
                            </View>
                          )}
                        </View>
                      ) : null}
                    </View>
                  )}
                </Card>
              );
            })}
            </View>
            <FoldToggle
              isExpanded={isAssignmentsExpanded}
              onToggle={() => setIsAssignmentsExpanded((prev) => !prev)}
              totalCount={assignments.length}
              visibleCount={ASSIGNMENT_FOLD_COUNT}
              noun="assignments"
            />
          </View>
        )}
      </ScrollView>

      {/* New Assignment Modal */}
      <Modal
        visible={showAddModal}
        onClose={() => setShowAddModal(false)}
        title="New Assignment"
      >
        <View style={{ gap: theme.spacing[3] }}>
          <Input
            label="Title"
            required
            placeholder="Assignment title"
            value={title}
            onChangeText={setTitle}
          />
          <Input
            label="Instructions"
            required
            placeholder="Describe homework or tasks..."
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={3}
            style={{ minHeight: 80, textAlignVertical: 'top' }}
          />
          <DatePickerField
            label="Due Date"
            required
            value={dueDate}
            onChange={setDueDate}
          />
          <Select
            label="Class"
            placeholder="Select Class"
            value={classId}
            options={classOptions}
            onChange={(val) => {
              setClassId(val);
              setSectionId('');
            }}
          />
          <Select
            label="Section"
            placeholder="Select Section"
            value={sectionId}
            options={sectionOptions}
            disabled={!classId}
            onChange={setSectionId}
          />

          <Button
            title={createFile ? `Attached: ${createFile.name}` : 'Attach Resource File (Optional)'}
            variant="outline"
            size="sm"
            leftIcon={<Upload size={15} color={theme.blue[700]} />}
            onPress={() => pickDocument(setCreateFile)}
          />

          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={() => setShowAddModal(false)}
              style={{ flex: 1 }}
            />
            <Button
              title={submitting ? 'Posting...' : 'Post Assignment'}
              loading={submitting}
              disabled={submitting}
              onPress={handleCreateAssignment}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>

      {/* Student Submit Modal */}
      <Modal
        visible={Boolean(submitAssignmentId)}
        onClose={() => setSubmitAssignmentId(null)}
        title="Submit Assignment"
      >
        <View style={{ gap: theme.spacing[3] }}>
          <Input
            label="Resource URL (Optional)"
            placeholder="Paste URL (Google Drive, Docs, etc.)"
            value={submitUrl}
            onChangeText={setSubmitUrl}
            autoCapitalize="none"
            keyboardType="url"
          />

          <Text variant="caption" weight="bold" color={theme.semantic.textSubtle} align="center">
            OR
          </Text>

          <Button
            title={submitFile ? `Selected: ${submitFile.name}` : 'Choose File to Upload'}
            variant="outline"
            size="sm"
            leftIcon={<Upload size={15} color={theme.blue[700]} />}
            onPress={() => pickDocument(setSubmitFile)}
          />

          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={() => setSubmitAssignmentId(null)}
              style={{ flex: 1 }}
            />
            <Button
              title={submitting ? 'Submitting...' : 'Turn In'}
              loading={submitting}
              disabled={submitting}
              onPress={handleSubmitAssignment}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>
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
  dueBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing[2.5],
    borderWidth: 1,
    marginTop: spacing[3],
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing[3],
    marginTop: spacing[3],
    borderTopWidth: 1,
    gap: spacing[2],
  },
  resourceLink: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  footerSection: {
    paddingTop: spacing[3],
    marginTop: spacing[3],
    borderTopWidth: 1,
  },
  submittedBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1.5],
    borderRadius: radii.lg,
  },
  submissionsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  submissionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing[2.5],
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing[2],
  },
  viewPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing[2.5],
    paddingVertical: spacing[1.5],
    borderRadius: radii.md,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing[2.5],
    marginTop: spacing[1.5],
  },
});
