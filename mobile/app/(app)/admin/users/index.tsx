import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { router } from 'expo-router';
import type { AuthUser, ClassSummary, Role } from '@schoolchakra/shared';
import { AlertCircle, Search, Star, User, UserPlus } from 'lucide-react-native';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
  Select,
  Text,
  type BadgeVariant,
} from '@/components/primitives';
import { apis } from '@/lib/api';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, screenLayout, spacing } from '@/theme/tokens';

const ROLE_FILTERS: { val: Role; label: string }[] = [
  { val: 'ADMIN', label: 'ADMIN' },
  { val: 'TEACHER', label: 'TEACHER' },
  { val: 'STUDENT', label: 'STUDENT' },
  { val: 'ACCOUNTS', label: 'ACCOUNTS' },
];

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}

function getRoleBadgeVariant(role: Role): BadgeVariant {
  switch (role) {
    case 'ADMIN':
      return 'brand';
    case 'TEACHER':
      return 'success';
    case 'ACCOUNTS':
      return 'warning';
    case 'STUDENT':
    default:
      return 'neutral';
  }
}

export default function UserManagementScreen() {
  const theme = useTheme();
  const currentUser = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const amIPrimary = Boolean(currentUser?.isPrimary);

  const [users, setUsers] = useState<AuthUser[]>([]);
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const [roleFilter, setRoleFilter] = useState<Role | ''>('');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounced(searchQuery, 450);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  // Add User modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [roleInput, setRoleInput] = useState<Role>('STUDENT');
  const [designationInput, setDesignationInput] = useState('');
  const [classIdInput, setClassIdInput] = useState('');
  const [sectionIdInput, setSectionIdInput] = useState('');
  const [teacherSectionIds, setTeacherSectionIds] = useState<string[]>([]);

  // Primary Admin transfer confirmation
  const [primaryCandidate, setPrimaryCandidate] = useState<AuthUser | null>(null);

  const fetchUsersPage = useCallback(
    async (targetPage: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else if (targetPage === 1) setLoading(true);
      try {
        const res = await apis.users.list({
          ...(roleFilter ? { role: roleFilter } : {}),
          ...(debouncedSearch.trim() ? { q: debouncedSearch.trim() } : {}),
          includeArchived: true,
          page: targetPage,
          limit: 20,
        });
        setUsers((prev) => (append ? [...prev, ...res.data] : res.data));
        setHasMore(targetPage < (res.pagination?.totalPages ?? 1));
        setPage(targetPage);
        setLoadError(false);
      } catch {
        setLoadError(true);
        triggerToast('Failed to load users', 'error');
      } finally {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [debouncedSearch, roleFilter]
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const cls = await apis.classes.list();
        if (active) setClasses(cls);
      } catch {
        // Non-blocking
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await apis.users.list({
          ...(roleFilter ? { role: roleFilter } : {}),
          ...(debouncedSearch.trim() ? { q: debouncedSearch.trim() } : {}),
          includeArchived: true,
          page: 1,
          limit: 20,
        });
        if (!active) return;
        setUsers(res.data);
        setHasMore(1 < (res.pagination?.totalPages ?? 1));
        setPage(1);
        setLoadError(false);
      } catch {
        if (active) {
          setLoadError(true);
          triggerToast('Failed to load users', 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [debouncedSearch, roleFilter]);

  const resetAddForm = () => {
    setNameInput('');
    setEmailInput('');
    setPhoneInput('');
    setPasswordInput('');
    setRoleInput('STUDENT');
    setDesignationInput('');
    setClassIdInput('');
    setSectionIdInput('');
    setTeacherSectionIds([]);
  };

  const handleCreateUser = async () => {
    if (!nameInput.trim()) {
      triggerToast('Full Name is required', 'error');
      return;
    }
    if (roleInput === 'STUDENT' && !sectionIdInput) {
      triggerToast('Please select Class and Section for the student', 'error');
      return;
    }
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    const phoneRegex = /^\+?[\d\s\-\(\)]{7,20}$/;
    if (emailInput.trim() && !emailRegex.test(emailInput.trim())) {
      triggerToast('Invalid email address', 'error');
      return;
    }
    if (phoneInput.trim() && !phoneRegex.test(phoneInput.trim())) {
      triggerToast('Invalid phone number', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apis.users.create({
        name: nameInput.trim(),
        email: emailInput.trim() || undefined,
        phoneNo: phoneInput.trim() || undefined,
        password: passwordInput.trim() || undefined,
        role: roleInput,
        profileData:
          roleInput === 'ADMIN'
            ? undefined
            : {
                ...(designationInput.trim() ? { designation: designationInput.trim() } : {}),
                ...(sectionIdInput ? { sectionId: sectionIdInput } : {}),
                ...(teacherSectionIds.length > 0
                  ? { assignedSectionIds: teacherSectionIds }
                  : {}),
              },
      });
      triggerToast(`User created! ERP ID is ${res.user.erpId}`, 'success');
      setShowAddModal(false);
      resetAddForm();
      await fetchUsersPage(1, false);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to create user';
      triggerToast(msg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLifecycleAction = async (
    userId: string,
    action: 'disable' | 'enable' | 'archive' | 'restore'
  ) => {
    try {
      if (action === 'disable') await apis.users.disable(userId);
      else if (action === 'enable') await apis.users.enable(userId);
      else if (action === 'archive') await apis.users.archive(userId);
      else await apis.users.restore(userId);

      triggerToast(`User ${action}d successfully`, 'success');
      setUsers((prev) =>
        prev.map((u) => {
          if (u.id !== userId) return u;
          if (action === 'disable') return { ...u, isActive: false };
          if (action === 'enable') return { ...u, isActive: true };
          if (action === 'archive') return { ...u, isArchived: true };
          return { ...u, isArchived: false };
        })
      );
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        `Failed to ${action} user`;
      triggerToast(msg, 'error');
    }
  };

  const confirmMakePrimary = async () => {
    if (!primaryCandidate || !currentUser) return;
    setIsSubmitting(true);
    try {
      await apis.users.update(primaryCandidate.id, { isPrimary: true });
      triggerToast(`${primaryCandidate.name} is now the primary Admin`, 'success');

      if (currentUser.id === primaryCandidate.id) {
        setUser({ ...currentUser, isPrimary: true });
      } else if (amIPrimary) {
        setUser({ ...currentUser, isPrimary: false });
      }
      setPrimaryCandidate(null);
      await fetchUsersPage(1, false);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to transfer primary status';
      triggerToast(msg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const classOptions = useMemo(
    () => classes.map((c) => ({ label: `Class ${c.name}`, value: c.id })),
    [classes]
  );

  const sectionOptions = useMemo(() => {
    const cls = classes.find((c) => c.id === classIdInput);
    return (cls?.sections ?? []).map((s) => ({ label: `Section ${s.name}`, value: s.id }));
  }, [classIdInput, classes]);

  const toggleTeacherSection = (secId: string) => {
    setTeacherSectionIds((prev) =>
      prev.includes(secId) ? prev.filter((id) => id !== secId) : [...prev, secId]
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void fetchUsersPage(1, false);
            }}
            colors={[theme.blue[600]]}
          />
        }
      >
        <PageHeader
          title="User Management"
          subtitle="Manage teachers, students, accounts staff, and administrators."
          actions={
            <Button
              title="Add User"
              size="sm"
              leftIcon={<UserPlus size={15} color={theme.colors.white} />}
              onPress={() => {
                resetAddForm();
                setShowAddModal(true);
              }}
            />
          }
        />

        <Card padding={3}>
          <Input
            placeholder="Search user or ERP ID..."
            value={searchQuery}
            onChangeText={setSearchQuery}
            leftIcon={<Search size={16} color={theme.semantic.textSubtle} />}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
            {ROLE_FILTERS.map((opt) => {
              const selected = roleFilter === opt.val;
              return (
                <Pressable
                  key={opt.val}
                  onPress={() => setRoleFilter(selected ? '' : opt.val)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: selected ? theme.blue[50] : theme.semantic.surface,
                      borderColor: selected ? theme.blue[200] : theme.semantic.border,
                    },
                  ]}
                >
                  <Text
                    variant="caption"
                    weight="bold"
                    color={selected ? theme.blue[700] : theme.semantic.textMuted}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Card>

        {loading && page === 1 ? (
          <TableSkeleton rows={6} columns={4} />
        ) : loadError ? (
          <EmptyState
            icon={AlertCircle}
            variant="error"
            title="Couldn't load users"
            description="Check your connection and try again."
            onRetry={() => void fetchUsersPage(1, false)}
          />
        ) : users.length === 0 ? (
          debouncedSearch.trim() || roleFilter ? (
            <EmptyState
              icon={Search}
              variant="no-results"
              title="No users found"
              description="No users match your current search or role filter."
              action={
                <Button
                  title="Clear search & filters"
                  size="sm"
                  variant="secondary"
                  onPress={() => {
                    setSearchQuery('');
                    setRoleFilter('');
                  }}
                />
              }
            />
          ) : (
            <EmptyState
              icon={UserPlus}
              variant="first-use"
              title="No users yet"
              description="Add students, teachers, accounts staff, and admins to get started."
            />
          )
        ) : (
          <View style={{ gap: theme.spacing[3] }}>
            {users.map((u) => {
              const designation = (u.teacherProfile as { designation?: string } | null | undefined)
                ?.designation;
              const detailText =
                u.role === 'TEACHER'
                  ? designation || 'Teacher'
                  : u.role === 'STUDENT'
                    ? 'Student Profile'
                    : u.role === 'ACCOUNTS'
                      ? 'Accounts Staff'
                      : 'Administrator';

              return (
                <Card
                  key={u.id}
                  padding={4}
                  onPress={() => router.push(`/admin/users/${u.id}` as never)}
                >
                  <View style={[styles.userTop, { borderBottomColor: theme.semantic.borderSubtle }]}>
                    <View style={[styles.rowCenter, { flex: 1 }]}>
                      <View style={[styles.avatar, { backgroundColor: theme.semantic.surfaceMuted, borderColor: theme.semantic.border }]}>
                        <User size={18} color={theme.semantic.textSecondary} />
                      </View>
                      <View style={{ flex: 1, marginLeft: theme.spacing[2.5] }}>
                        <Text variant="body" weight="bold">{u.name}</Text>
                        <View style={{ marginTop: theme.spacing[1] }}>
                          <Badge label={u.role} variant={getRoleBadgeVariant(u.role)} />
                        </View>
                      </View>
                    </View>

                    <Badge
                      label={
                        u.isArchived
                          ? 'Archived'
                          : u.isActive === false
                            ? 'Disabled'
                            : 'Active'
                      }
                      variant={
                        u.isArchived
                          ? 'neutral'
                          : u.isActive === false
                            ? 'danger'
                            : 'success'
                      }
                    />
                  </View>

                  <View style={[styles.metaBlock, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text variant="caption" color={theme.semantic.textMuted}>ERP ID</Text>
                      <Text variant="bodySmall" weight="semibold">{u.erpId}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text variant="caption" color={theme.semantic.textMuted}>Details</Text>
                      <Text variant="bodySmall" color={theme.semantic.textSecondary}>{detailText}</Text>
                    </View>
                  </View>

                  <View style={styles.actionsRow}>
                    {u.role === 'ADMIN' && u.isPrimary ? (
                      <View
                        style={[
                          styles.primaryTag,
                          { backgroundColor: theme.colors.amber[100], borderColor: theme.colors.amber[200] },
                        ]}
                      >
                        <Star size={13} color={theme.colors.amber[700]} />
                        <Text variant="caption" weight="bold" color={theme.colors.amber[800]} style={{ marginLeft: theme.spacing[1] }}>
                          Primary Admin
                        </Text>
                      </View>
                    ) : null}

                    {u.role === 'ADMIN' && !u.isPrimary && amIPrimary ? (
                      <Button
                        title="Make Primary"
                        size="sm"
                        variant="outline"
                        onPress={() => setPrimaryCandidate(u)}
                        style={{ flex: 1 }}
                      />
                    ) : null}

                    {!u.isPrimary ? (
                      <>
                        {u.isArchived ? (
                          <Button
                            title="Restore"
                            size="sm"
                            variant="secondary"
                            onPress={() => handleLifecycleAction(u.id, 'restore')}
                            style={{ flex: 1 }}
                          />
                        ) : (
                          <Button
                            title="Archive"
                            size="sm"
                            variant="secondary"
                            onPress={() => handleLifecycleAction(u.id, 'archive')}
                            style={{ flex: 1 }}
                          />
                        )}

                        {!u.isArchived ? (
                          u.isActive !== false ? (
                            <Button
                              title="Disable"
                              size="sm"
                              variant="danger"
                              onPress={() => handleLifecycleAction(u.id, 'disable')}
                              style={{ flex: 1 }}
                            />
                          ) : (
                            <Button
                              title="Enable"
                              size="sm"
                              onPress={() => handleLifecycleAction(u.id, 'enable')}
                              style={{ flex: 1, backgroundColor: theme.colors.emerald[600] }}
                            />
                          )
                        ) : null}
                      </>
                    ) : null}
                  </View>
                </Card>
              );
            })}

            {hasMore ? (
              <Button
                title={loadingMore ? 'Loading...' : 'Load More'}
                size="sm"
                variant="secondary"
                loading={loadingMore}
                disabled={loadingMore}
                onPress={() => fetchUsersPage(page + 1, true)}
                fullWidth
              />
            ) : null}
          </View>
        )}
      </ScrollView>

      {/* Add User Modal */}
      <Modal
        visible={showAddModal}
        onClose={() => setShowAddModal(false)}
        title="Add New User"
      >
        <View style={{ gap: theme.spacing[3] }}>
          <Input
            label="Full Name"
            required
            placeholder="John Doe"
            value={nameInput}
            onChangeText={setNameInput}
          />
          <Input
            label="Password"
            isPassword
            placeholder="(Default: password123)"
            value={passwordInput}
            onChangeText={setPasswordInput}
          />
          <Input
            label="Email (Optional)"
            keyboardType="email-address"
            placeholder="Email address"
            value={emailInput}
            onChangeText={setEmailInput}
          />
          <Input
            label="Phone No. (Optional)"
            keyboardType="phone-pad"
            placeholder="Phone number"
            value={phoneInput}
            onChangeText={setPhoneInput}
          />
          <Select
            label="Role"
            value={roleInput}
            options={[
              { label: 'Student', value: 'STUDENT' },
              { label: 'Teacher', value: 'TEACHER' },
              { label: 'Accounts', value: 'ACCOUNTS' },
              { label: 'Admin', value: 'ADMIN' },
            ]}
            onChange={(r) => setRoleInput(r as Role)}
          />

          {roleInput === 'TEACHER' ? (
            <View
              style={[
                styles.rolePanel,
                { backgroundColor: theme.colors.emerald[50], borderColor: theme.colors.emerald[100] },
              ]}
            >
              <Input
                label="Designation"
                placeholder="e.g. Science Teacher"
                value={designationInput}
                onChangeText={setDesignationInput}
              />
              <Text variant="label" style={{ marginTop: theme.spacing[1] }}>Assign Sections</Text>
              {classes.length === 0 ? (
                <Text variant="caption" color={theme.semantic.textSubtle}>No classes available</Text>
              ) : (
                <View style={{ gap: theme.spacing[2] }}>
                  {classes.map((cls) => (
                    <View key={cls.id}>
                      <Text variant="caption" weight="bold" color={theme.semantic.textMuted}>
                        CLASS {cls.name}
                      </Text>
                      <View style={styles.secChipsWrap}>
                        {(cls.sections ?? []).map((sec) => {
                          const selected = teacherSectionIds.includes(sec.id);
                          return (
                            <Pressable
                              key={sec.id}
                              onPress={() => toggleTeacherSection(sec.id)}
                              style={[
                                styles.secChip,
                                {
                                  backgroundColor: selected
                                    ? theme.colors.emerald[100]
                                    : theme.semantic.surface,
                                  borderColor: selected
                                    ? theme.colors.emerald[500]
                                    : theme.semantic.border,
                                },
                              ]}
                            >
                              <Text
                                variant="caption"
                                weight="semibold"
                                color={selected ? theme.colors.emerald[700] : theme.semantic.textSecondary}
                              >
                                Section {sec.name}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>
          ) : null}

          {roleInput === 'STUDENT' ? (
            <View
              style={[
                styles.rolePanel,
                { backgroundColor: theme.blue[50], borderColor: theme.blue[100] },
              ]}
            >
              <Select
                label="Class"
                placeholder="Select Class..."
                value={classIdInput}
                options={classOptions}
                onChange={(val) => {
                  setClassIdInput(val);
                  setSectionIdInput('');
                }}
              />
              <Select
                label="Section"
                placeholder="Select Section..."
                value={sectionIdInput}
                options={sectionOptions}
                disabled={!classIdInput}
                onChange={setSectionIdInput}
              />
            </View>
          ) : null}

          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={() => setShowAddModal(false)}
              style={{ flex: 1 }}
            />
            <Button
              title="Create User"
              loading={isSubmitting}
              disabled={isSubmitting}
              onPress={handleCreateUser}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(primaryCandidate)}
        title="Transfer Primary Admin"
        message={`Are you sure you want to make ${primaryCandidate?.name || ''} the Primary Admin? You will lose primary admin privileges.`}
        confirmText="Confirm Transfer"
        variant="primary"
        isLoading={isSubmitting}
        onConfirm={confirmMakePrimary}
        onCancel={() => setPrimaryCandidate(null)}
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
  chipsRow: {
    flexDirection: 'row',
    gap: spacing[2],
    marginTop: spacing[2.5],
  },
  filterChip: {
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1.5],
    borderRadius: radii.md,
    borderWidth: 1,
  },
  loadingWrap: {
    paddingVertical: spacing[12],
    alignItems: 'center',
  },
  emptyCard: {
    paddingVertical: spacing[8],
    alignItems: 'center',
  },
  userTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: spacing[2.5],
    borderBottomWidth: 1,
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: spacing[10],
    height: spacing[10],
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaBlock: {
    flexDirection: 'row',
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing[3],
    marginTop: spacing[2.5],
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
    marginTop: spacing[3],
  },
  primaryTag: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing[2],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  rolePanel: {
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing[2.5],
  },
  secChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[1.5],
    marginTop: spacing[1],
  },
  secChip: {
    paddingHorizontal: spacing[2.5],
    paddingVertical: spacing[1.5],
    borderRadius: radii.md,
    borderWidth: 1,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing[2.5],
    marginTop: spacing[1.5],
  },
});
