import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { router } from 'expo-router';
import type { AuthUser } from '@schoolchakra/shared';
import { AlertCircle, ShieldAlert, Star, Trash2, User } from 'lucide-react-native';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
  Text,
} from '@/components/primitives';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { apis } from '@/lib/api';
import { authStore, useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, screenLayout, spacing } from '@/theme/tokens';

export default function SuperAdminManagementScreen() {
  const theme = useTheme();
  const currentUser = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  const [admins, setAdmins] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNo, setPhoneNo] = useState('');
  const [password, setPassword] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<AuthUser | null>(null);
  const [primaryTarget, setPrimaryTarget] = useState<AuthUser | null>(null);

  const loadAdmins = useCallback(
    async (pageNum: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else if (pageNum === 1) setLoading(true);
      try {
        const res = await apis.users.list({
          role: 'SUPER_ADMIN',
          page: pageNum,
          limit: 20,
        });
        const rows = res.data ?? [];
        setAdmins((prev) => (append ? [...prev, ...rows] : rows));
        setPage(pageNum);
        setTotalPages(res.pagination?.totalPages ?? 1);

        if (currentUser) {
          const meRow = rows.find((a) => a.id === currentUser.id);
          if (meRow && currentUser.isPrimary !== meRow.isPrimary) {
            authStore.setState({ user: { ...currentUser, isPrimary: meRow.isPrimary } });
          }
        }
        setLoadError(false);
      } catch {
        setLoadError(true);
        triggerToast('Failed to load administrators', 'error');
      } finally {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [currentUser]
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await apis.users.list({
          role: 'SUPER_ADMIN',
          page: 1,
          limit: 20,
        });
        if (!active) return;
        const rows = res.data ?? [];
        setAdmins(rows);
        setPage(1);
        setTotalPages(res.pagination?.totalPages ?? 1);
        const me = authStore.getState().user;
        if (me) {
          const meRow = rows.find((a) => a.id === me.id);
          if (meRow && me.isPrimary !== meRow.isPrimary) {
            authStore.setState({ user: { ...me, isPrimary: meRow.isPrimary } });
          }
        }
        setLoadError(false);
      } catch {
        if (active) {
          setLoadError(true);
          triggerToast('Failed to load administrators', 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleAddSubmit = async () => {
    if (!name.trim() || !password.trim()) {
      triggerToast('Full Name and Password are required', 'error');
      return;
    }
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    const phoneRegex = /^\+?[\d\s\-\(\)]{7,20}$/;
    if (email.trim() && !emailRegex.test(email.trim())) {
      triggerToast('Invalid email address', 'error');
      return;
    }
    if (phoneNo.trim() && !phoneRegex.test(phoneNo.trim())) {
      triggerToast('Invalid phone number', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apis.users.create({
        name: name.trim(),
        email: email.trim() || undefined,
        phoneNo: phoneNo.trim() || undefined,
        password,
        role: 'SUPER_ADMIN',
      });
      triggerToast('Super Admin created successfully', 'success');
      setAddOpen(false);
      setName('');
      setEmail('');
      setPhoneNo('');
      setPassword('');
      await loadAdmins(1, false);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to create admin';
      triggerToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMakePrimary = async () => {
    if (!primaryTarget) return;
    setSubmitting(true);
    try {
      await apis.users.update(primaryTarget.id, { isPrimary: true });
      triggerToast(`${primaryTarget.name} is now the Primary Super Admin`, 'success');
      setPrimaryTarget(null);
      await loadAdmins(1, false);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to transfer primary status';
      triggerToast(msg, 'error');
      setPrimaryTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await apis.users.remove(deleteTarget.id);
      triggerToast('Administrator deleted successfully', 'success');
      const deletedSelf = deleteTarget.id === currentUser?.id;
      setDeleteTarget(null);
      if (deletedSelf) {
        await logout();
        router.replace('/login');
      } else {
        await loadAdmins(1, false);
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to delete administrator';
      triggerToast(msg, 'error');
      setDeleteTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadAdmins(1, false);
            }}
            colors={[theme.blue[600]]}
          />
        }
      >
        <PageHeader
          title="Super Administrators"
          subtitle="Manage global system administrators and root access."
          actions={
            <Button
              title="Add Admin"
              size="sm"
              leftIcon={<User size={15} color={theme.colors.white} />}
              onPress={() => setAddOpen(true)}
            />
          }
        />

        {loading ? (
          <TableSkeleton rows={4} columns={3} />
        ) : loadError ? (
          <EmptyState
            icon={AlertCircle}
            variant="error"
            title="Couldn't load administrators"
            description="Check your connection and try again."
            onRetry={() => void loadAdmins(1, false)}
          />
        ) : admins.length === 0 ? (
          <EmptyState
            icon={ShieldAlert}
            variant="first-use"
            title="No administrators found"
            description="Create a platform administrator to delegate management."
          />
        ) : (
          <View style={{ gap: theme.spacing[2.5] }}>
            {admins.map((admin) => {
              const isMe = admin.id === currentUser?.id;
              const amIPrimary = Boolean(currentUser?.isPrimary);
              return (
                <Card key={admin.id}>
                  <View style={styles.headerRow}>
                    <View style={styles.avatarAndName}>
                      <View
                        style={[
                          styles.avatarCircle,
                          {
                            backgroundColor: admin.isPrimary
                              ? theme.colors.amber[100]
                              : theme.colors.indigo[100],
                          },
                        ]}
                      >
                        <Text
                          variant="body"
                          weight="bold"
                          color={
                            admin.isPrimary
                              ? theme.colors.amber[700]
                              : theme.colors.indigo[600]
                          }
                        >
                          {admin.name.charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text variant="h4">
                          {admin.name} {isMe ? '(You)' : ''}
                        </Text>
                        <Text variant="caption" color={theme.semantic.textMuted}>
                          {admin.erpId}
                        </Text>
                      </View>
                    </View>

                    {!admin.isPrimary ? (
                      <Pressable
                        onPress={() => setDeleteTarget(admin)}
                        style={[styles.trashBtn, { backgroundColor: theme.colors.red[50] }]}
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${admin.name}`}
                      >
                        <Trash2 size={16} color={theme.colors.red[600]} />
                      </Pressable>
                    ) : null}
                  </View>

                  <View style={[styles.metaRow, { borderTopColor: theme.semantic.borderSubtle }]}>
                    <View style={styles.titleRow}>
                      {admin.isPrimary ? (
                        <View
                          style={[
                            styles.primaryBadge,
                            {
                              backgroundColor: theme.colors.amber[50],
                              borderColor: theme.colors.amber[200],
                            },
                          ]}
                        >
                          <Star size={12} color={theme.colors.amber[600]} />
                          <Text variant="caption" weight="bold" color={theme.colors.amber[700]}>
                            Primary
                          </Text>
                        </View>
                      ) : (
                        <Badge label="Regular" variant="neutral" />
                      )}
                      <Text variant="caption" color={theme.semantic.textSecondary}>
                        {admin.phoneNo || admin.email || 'No contact'}
                      </Text>
                    </View>

                    {amIPrimary && !admin.isPrimary ? (
                      <Button
                        title="Make Primary"
                        size="sm"
                        variant="secondary"
                        onPress={() => setPrimaryTarget(admin)}
                      />
                    ) : null}
                  </View>
                </Card>
              );
            })}

            {page < totalPages ? (
              <Button
                title={loadingMore ? 'Loading...' : 'Load More Admins'}
                variant="secondary"
                loading={loadingMore}
                onPress={() => void loadAdmins(page + 1, true)}
              />
            ) : null}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Super Admin"
        maxWidth={400}
      >
        <View style={{ gap: theme.spacing[3] }}>
          <Input label="Full Name" required value={name} onChangeText={setName} />
          <Input
            label="Email (Optional)"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <Input
            label="Phone No. (Optional)"
            keyboardType="phone-pad"
            value={phoneNo}
            onChangeText={setPhoneNo}
          />
          <Input
            label="Password"
            required
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={() => setAddOpen(false)}
              style={{ flex: 1 }}
            />
            <Button
              title={submitting ? 'Creating...' : 'Create'}
              loading={submitting}
              onPress={handleAddSubmit}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget?.id === currentUser?.id ? 'Delete Your Account' : 'Delete Administrator'
        }
        message={
          deleteTarget?.id === currentUser?.id
            ? 'WARNING: You are about to permanently delete YOUR OWN account. You will be logged out immediately.'
            : `Are you sure you want to delete ${deleteTarget?.name}? This action cannot be undone.`
        }
        confirmText="Yes, Delete"
        isLoading={submitting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(primaryTarget)}
        title="Transfer Primary Status"
        message={`Transfer Primary Super Admin status to ${primaryTarget?.name}? You will become a regular Super Admin immediately.`}
        confirmText="Yes, Transfer Status"
        isLoading={submitting}
        onConfirm={handleMakePrimary}
        onCancel={() => setPrimaryTarget(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...screenLayout.scrollContent,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2.5],
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  center: {
    paddingVertical: spacing[12],
    alignItems: 'center',
  },
  avatarAndName: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
  },
  avatarCircle: {
    width: spacing[10],
    height: spacing[10],
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trashBtn: {
    padding: spacing[2],
    borderRadius: radii.md,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: spacing[2.5],
    marginTop: spacing[2.5],
  },
  primaryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1],
    borderRadius: radii.full,
    borderWidth: 1,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing[2.5],
    marginTop: spacing[1],
  },
});
