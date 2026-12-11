import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  formatDateIST,
  toISTDateString,
  type AuthUser,
  type SchoolItem,
} from '@schoolchakra/shared';
import {
  Activity,
  ArrowLeft,
  Building2,
  Calendar,
  CreditCard,
  Edit2,
  Save,
  Settings,
  Shield,
  Trash2,
  User,
  Users,
} from 'lucide-react-native';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
  Text,
} from '@/components/primitives';
import { SchoolBillingTab } from '@/components/super-admin/SchoolBillingTab';
import { SchoolSubscriptionTab } from '@/components/super-admin/SchoolSubscriptionTab';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';

type TabKey = 'overview' | 'subscription' | 'billing';

export default function SchoolDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();

  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [school, setSchool] = useState<SchoolItem | null>(null);
  const [admins, setAdmins] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [adminsPage, setAdminsPage] = useState(1);
  const [adminsTotalPages, setAdminsTotalPages] = useState(1);
  const [loadingMoreAdmins, setLoadingMoreAdmins] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [schoolName, setSchoolName] = useState('');
  const [schoolValidUntil, setSchoolValidUntil] = useState('');
  const [schoolThemeColor, setSchoolThemeColor] = useState('#3b82f6');
  const [schoolDesc, setSchoolDesc] = useState('');
  const [editSchoolOpen, setEditSchoolOpen] = useState(false);

  const [adminModalMode, setAdminModalMode] = useState<'add' | 'edit' | null>(null);
  const [selectedAdmin, setSelectedAdmin] = useState<AuthUser | null>(null);
  const [adminName, setAdminName] = useState('');
  const [adminContact, setAdminContact] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [deleteAdminTarget, setDeleteAdminTarget] = useState<AuthUser | null>(null);
  const [deleteSchoolConfirm, setDeleteSchoolConfirm] = useState(false);

  const fetchSchoolDetails = useCallback(async () => {
    if (!id) return;
    try {
      const data = await apis.schools.getById(id);
      setSchool(data);
      setSchoolName(data.name || '');
      setSchoolValidUntil(data.validUntil ? toISTDateString(data.validUntil) : '');
      setSchoolThemeColor(data.settings?.themeColor || '#3b82f6');
      setSchoolDesc(data.settings?.description || '');
    } catch {
      triggerToast('Failed to load school details', 'error');
      router.replace('/super-admin/schools');
    }
  }, [id]);

  const fetchAdmins = useCallback(
    async (pageNum: number, append: boolean) => {
      if (!id) return;
      if (append) setLoadingMoreAdmins(true);
      try {
        const res = await apis.users.list({
          schoolId: id,
          role: 'ADMIN',
          page: pageNum,
          limit: 20,
        });
        setAdmins((prev) => (append ? [...prev, ...(res.data ?? [])] : (res.data ?? [])));
        setAdminsPage(pageNum);
        setAdminsTotalPages(res.pagination?.totalPages ?? 1);
      } catch {
        // Non-blocking
      } finally {
        setLoadingMoreAdmins(false);
      }
    },
    [id]
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    await Promise.all([fetchSchoolDetails(), fetchAdmins(1, false)]);
    setLoading(false);
    setRefreshing(false);
  }, [fetchAdmins, fetchSchoolDetails]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    void (async () => {
      try {
        const [data, adminsRes] = await Promise.all([
          apis.schools.getById(id),
          apis.users.list({ schoolId: id, role: 'ADMIN', page: 1, limit: 20 }),
        ]);
        if (!active) return;
        setSchool(data);
        setSchoolName(data.name || '');
        setSchoolValidUntil(data.validUntil ? toISTDateString(data.validUntil) : '');
        setSchoolThemeColor(data.settings?.themeColor || '#3b82f6');
        setSchoolDesc(data.settings?.description || '');
        setAdmins(adminsRes.data ?? []);
        setAdminsPage(1);
        setAdminsTotalPages(adminsRes.pagination?.totalPages ?? 1);
        setNowMs(Date.now());
      } catch {
        if (active) {
          triggerToast('Failed to load school details', 'error');
          router.replace('/super-admin/schools');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  const handleSaveSchool = async () => {
    if (!id || !schoolName.trim()) {
      triggerToast('School name is required', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apis.schools.update(id, {
        name: schoolName.trim(),
        validUntil: schoolValidUntil.trim(),
        themeColor: schoolThemeColor.trim() || '#3b82f6',
        description: schoolDesc.trim(),
      });
      triggerToast('School updated successfully', 'success');
      setEditSchoolOpen(false);
      await fetchSchoolDetails();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to update school';
      triggerToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLifecycleAction = async (action: 'restore' | 'archive' | 'disable' | 'enable') => {
    if (!id) return;
    setSubmitting(true);
    try {
      await apis.schools[action](id);
      triggerToast(`School ${action}d successfully`, 'success');
      await fetchSchoolDetails();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        `Failed to ${action} school`;
      triggerToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAdmin = async () => {
    if (!id || !adminName.trim()) {
      triggerToast('Admin name is required', 'error');
      return;
    }
    if (adminModalMode === 'add' && !adminPassword.trim()) {
      triggerToast('Password is required', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (adminModalMode === 'add') {
        await apis.users.create({
          name: adminName.trim(),
          contactDetails: adminContact.trim() || undefined,
          password: adminPassword,
          role: 'ADMIN',
          schoolId: id,
        });
        triggerToast('Admin user added successfully', 'success');
      } else if (adminModalMode === 'edit' && selectedAdmin) {
        await apis.users.update(selectedAdmin.id, {
          name: adminName.trim(),
          contactDetails: adminContact.trim(),
          role: 'ADMIN',
          ...(adminPassword.trim() ? { password: adminPassword } : {}),
        });
        triggerToast('Admin updated successfully', 'success');
      }
      setAdminModalMode(null);
      setSelectedAdmin(null);
      setAdminName('');
      setAdminContact('');
      setAdminPassword('');
      await fetchAdmins(1, false);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to save admin';
      triggerToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAdmin = async () => {
    if (!deleteAdminTarget) return;
    setSubmitting(true);
    try {
      await apis.users.remove(deleteAdminTarget.id);
      triggerToast('Admin deleted successfully', 'success');
      setDeleteAdminTarget(null);
      await fetchAdmins(1, false);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to delete admin';
      triggerToast(msg, 'error');
      setDeleteAdminTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSchool = async () => {
    if (!id) return;
    setSubmitting(true);
    try {
      await apis.schools.remove(id);
      triggerToast('School and all associated data deleted successfully', 'success');
      router.replace('/super-admin/schools');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to delete school';
      triggerToast(msg, 'error');
      setDeleteSchoolConfirm(false);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !school || !id) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.blue[600]} />
      </View>
    );
  }

  const isExpired = new Date(school.validUntil).getTime() < nowMs;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadAll();
            }}
            colors={[theme.blue[600]]}
          />
        }
      >
        <View style={styles.backRow}>
          <Button
            title="All Schools"
            size="sm"
            variant="secondary"
            leftIcon={<ArrowLeft size={15} color={theme.colors.gray[700]} />}
            onPress={() => router.back()}
          />
        </View>

        {/* Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
          {[
            { id: 'overview' as const, label: 'General Overview', Icon: Settings },
            { id: 'subscription' as const, label: 'Subscriptions & Access', Icon: Activity },
            { id: 'billing' as const, label: 'Billing', Icon: CreditCard },
          ].map(({ id: tabId, label, Icon }) => {
            const active = activeTab === tabId;
            return (
              <Pressable
                key={tabId}
                onPress={() => setActiveTab(tabId)}
                style={[
                  styles.tabChip,
                  {
                    backgroundColor: active ? theme.colors.indigo[50] : theme.colors.white,
                    borderColor: active ? theme.colors.indigo[600] : theme.colors.gray[200],
                  },
                ]}
              >
                <Icon
                  size={15}
                  color={active ? theme.colors.indigo[600] : theme.colors.gray[500]}
                />
                <Text
                  variant="bodySmall"
                  weight={active ? 'bold' : 'medium'}
                  color={active ? theme.colors.indigo[600] : theme.colors.gray[600]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {activeTab === 'overview' ? (
          <View style={{ gap: 16 }}>
            {/* School Overview */}
            <Card>
              <View style={styles.overviewHeader}>
                <View style={[styles.logoBox, { backgroundColor: theme.blue[50], borderColor: theme.blue[100] }]}>
                  <Building2 size={26} color={theme.blue[600]} />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <View style={styles.titleRow}>
                    <Text variant="h3">{school.name}</Text>
                    {school.isArchived ? (
                      <Badge label="Archived" variant="neutral" />
                    ) : isExpired ? (
                      <Badge label="Expired" variant="danger" />
                    ) : school.status === 'INACTIVE' ? (
                      <Badge label="Inactive" variant="danger" />
                    ) : (
                      <Badge label="Active" variant="success" />
                    )}
                  </View>
                  <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 4 }}>
                    School Code: {school.code}
                  </Text>
                </View>
              </View>

              <View style={styles.statsBar}>
                <View style={[styles.statBox, { backgroundColor: theme.blue[50] }]}>
                  <Users size={16} color={theme.blue[600]} />
                  <Text variant="bodySmall" weight="bold">
                    {school._count?.users ?? 0} Users
                  </Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: theme.colors.gray[50] }]}>
                  <Calendar size={16} color={theme.colors.gray[500]} />
                  <Text variant="caption" weight="semibold">
                    Valid till {formatDateIST(school.validUntil)}
                  </Text>
                </View>
              </View>

              <View style={{ marginTop: 14, gap: 10 }}>
                <View style={[styles.detailRow, { backgroundColor: theme.colors.gray[50] }]}>
                  <Text variant="caption" color={theme.colors.gray[500]}>
                    Brand Theme Color
                  </Text>
                  <View style={styles.colorRow}>
                    <View
                      style={[
                        styles.colorDot,
                        { backgroundColor: school.settings?.themeColor || '#3b82f6' },
                      ]}
                    />
                    <Text variant="bodySmall" weight="semibold">
                      {school.settings?.themeColor || '#3b82f6'}
                    </Text>
                  </View>
                </View>

                <View style={[styles.detailRow, { backgroundColor: theme.colors.gray[50] }]}>
                  <Text variant="caption" color={theme.colors.gray[500]}>
                    Description
                  </Text>
                  <Text variant="bodySmall" color={theme.colors.gray[800]} style={{ marginTop: 2 }}>
                    {school.settings?.description || 'Not provided'}
                  </Text>
                </View>
              </View>

              <Button
                title="Edit School Details"
                variant="secondary"
                leftIcon={<Edit2 size={15} color={theme.colors.gray[700]} />}
                onPress={() => setEditSchoolOpen(true)}
                style={{ marginTop: 14 }}
                fullWidth
              />
            </Card>

            {/* School Administrators */}
            <Card>
              <View style={styles.sectionHeader}>
                <View style={styles.titleRow}>
                  <Shield size={18} color={theme.colors.indigo[600]} />
                  <Text variant="h4">School Administrators</Text>
                </View>
                <Button
                  title="Add Admin"
                  size="sm"
                  leftIcon={<User size={14} color={theme.colors.white} />}
                  onPress={() => {
                    setSelectedAdmin(null);
                    setAdminName('');
                    setAdminContact('');
                    setAdminPassword('');
                    setAdminModalMode('add');
                  }}
                />
              </View>

              {admins.length === 0 ? (
                <Text variant="bodySmall" color={theme.colors.gray[500]} style={{ marginTop: 12 }}>
                  No administrators found for this school.
                </Text>
              ) : (
                <View style={{ marginTop: 12, gap: 10 }}>
                  {admins.map((admin) => (
                    <View
                      key={admin.id}
                      style={[styles.adminRow, { borderColor: theme.colors.gray[100] }]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text variant="label">{admin.name}</Text>
                        <Text variant="caption" color={theme.colors.gray[500]}>
                          {admin.erpId} ·{' '}
                          {typeof admin.contactDetails === 'string' && admin.contactDetails
                            ? admin.contactDetails
                            : 'No contact'}
                        </Text>
                      </View>
                      <View style={styles.iconActions}>
                        <Pressable
                          onPress={() => {
                            setSelectedAdmin(admin);
                            setAdminName(admin.name);
                            setAdminContact(
                              typeof admin.contactDetails === 'string' ? admin.contactDetails : ''
                            );
                            setAdminPassword('');
                            setAdminModalMode('edit');
                          }}
                          style={[styles.miniBtn, { backgroundColor: theme.blue[50] }]}
                        >
                          <Edit2 size={15} color={theme.blue[600]} />
                        </Pressable>
                        <Pressable
                          onPress={() => setDeleteAdminTarget(admin)}
                          style={[styles.miniBtn, { backgroundColor: theme.colors.red[50] }]}
                        >
                          <Trash2 size={15} color={theme.colors.red[600]} />
                        </Pressable>
                      </View>
                    </View>
                  ))}

                  {adminsPage < adminsTotalPages ? (
                    <Button
                      title={loadingMoreAdmins ? 'Loading...' : 'Load More Admins'}
                      variant="secondary"
                      loading={loadingMoreAdmins}
                      onPress={() => void fetchAdmins(adminsPage + 1, true)}
                    />
                  ) : null}
                </View>
              )}
            </Card>

            {/* Lifecycle Controls */}
            <Card>
              <Text variant="h4" style={{ marginBottom: 12 }}>
                Lifecycle Controls
              </Text>
              <View style={{ gap: 10 }}>
                {school.isArchived ? (
                  <Button
                    title="Restore School"
                    variant="secondary"
                    disabled={submitting}
                    onPress={() => void handleLifecycleAction('restore')}
                    fullWidth
                  />
                ) : (
                  <Button
                    title="Archive School"
                    variant="secondary"
                    disabled={submitting}
                    onPress={() => void handleLifecycleAction('archive')}
                    fullWidth
                  />
                )}

                {!school.isArchived ? (
                  school.status === 'ACTIVE' ? (
                    <Button
                      title="Disable School (Prevent Login)"
                      variant="danger"
                      disabled={submitting}
                      onPress={() => void handleLifecycleAction('disable')}
                      fullWidth
                    />
                  ) : (
                    <Button
                      title="Enable School"
                      disabled={submitting}
                      onPress={() => void handleLifecycleAction('enable')}
                      style={{ backgroundColor: theme.colors.emerald[600] }}
                      fullWidth
                    />
                  )
                ) : null}
              </View>
            </Card>

            {/* Danger Zone */}
            <Card
              style={{
                backgroundColor: theme.colors.red[50],
                borderColor: theme.colors.red[200],
              }}
            >
              <Text variant="h4" color={theme.colors.red[700]}>
                Danger Zone
              </Text>
              <Text variant="caption" color={theme.colors.red[700]} style={{ marginTop: 4, marginBottom: 12 }}>
                Permanently delete this school and all associated data (users, fees, attendance, assignments). This action is irreversible.
              </Text>
              <Button
                title="Delete School"
                variant="danger"
                leftIcon={<Trash2 size={16} color={theme.colors.white} />}
                onPress={() => setDeleteSchoolConfirm(true)}
                fullWidth
              />
            </Card>
          </View>
        ) : activeTab === 'subscription' ? (
          <SchoolSubscriptionTab schoolId={id} />
        ) : (
          <SchoolBillingTab schoolId={id} />
        )}
      </ScrollView>

      {/* Edit School Modal */}
      <Modal
        visible={editSchoolOpen}
        onClose={() => setEditSchoolOpen(false)}
        title="Edit School"
        maxWidth={440}
      >
        <View style={{ gap: 12 }}>
          <Input label="School Name" required value={schoolName} onChangeText={setSchoolName} />
          <DatePickerField
            label="Subscription Valid Until"
            value={schoolValidUntil}
            onChange={setSchoolValidUntil}
          />
          <Input
            label="Brand Theme Color"
            value={schoolThemeColor}
            onChangeText={setSchoolThemeColor}
            autoCapitalize="none"
          />
          <Input
            label="Description"
            multiline
            numberOfLines={3}
            value={schoolDesc}
            onChangeText={setSchoolDesc}
          />
          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={() => setEditSchoolOpen(false)}
              style={{ flex: 1 }}
            />
            <Button
              title={submitting ? 'Saving...' : 'Save'}
              leftIcon={<Save size={15} color={theme.colors.white} />}
              loading={submitting}
              onPress={handleSaveSchool}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>

      {/* Add/Edit Admin Modal */}
      <Modal
        visible={Boolean(adminModalMode)}
        onClose={() => setAdminModalMode(null)}
        title={adminModalMode === 'edit' ? 'Edit Administrator' : 'Add Administrator'}
        maxWidth={420}
      >
        <View style={{ gap: 12 }}>
          <Input
            label="Full Name"
            required
            placeholder="e.g. Jane Doe"
            value={adminName}
            onChangeText={setAdminName}
          />
          <Input
            label="Contact Details (Optional)"
            placeholder="Phone or email"
            value={adminContact}
            onChangeText={setAdminContact}
          />
          <Input
            label={adminModalMode === 'edit' ? 'Reset Password (Optional)' : 'Password'}
            required={adminModalMode === 'add'}
            secureTextEntry
            placeholder={adminModalMode === 'edit' ? 'Leave blank to keep unchanged' : '••••••••'}
            value={adminPassword}
            onChangeText={setAdminPassword}
          />
          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={() => setAdminModalMode(null)}
              style={{ flex: 1 }}
            />
            <Button
              title={adminModalMode === 'edit' ? 'Save Changes' : 'Add Admin'}
              loading={submitting}
              onPress={handleSaveAdmin}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteAdminTarget)}
        title="Delete Administrator"
        message={`Are you sure you want to delete ${deleteAdminTarget?.name}? This action cannot be undone.`}
        confirmText="Delete"
        isLoading={submitting}
        onConfirm={handleDeleteAdmin}
        onCancel={() => setDeleteAdminTarget(null)}
      />

      <ConfirmDialog
        isOpen={deleteSchoolConfirm}
        title="Delete Entire School"
        message={`CRITICAL WARNING: You are about to permanently delete ${school.name} and ALL of its associated data. This action cannot be undone.`}
        confirmText="Yes, Delete School"
        cancelText="No, Keep School"
        isLoading={submitting}
        onConfirm={handleDeleteSchool}
        onCancel={() => setDeleteSchoolConfirm(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 36,
    gap: 14,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backRow: {
    flexDirection: 'row',
  },
  tabsRow: {
    gap: 8,
  },
  tabChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  overviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoBox: {
    width: 54,
    height: 54,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  statsBar: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  statBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
  },
  detailRow: {
    padding: 12,
    borderRadius: 12,
  },
  colorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  colorDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  adminRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  iconActions: {
    flexDirection: 'row',
    gap: 8,
  },
  miniBtn: {
    padding: 8,
    borderRadius: 8,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
});
