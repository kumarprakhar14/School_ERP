import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  DEFAULT_SCHOOL_THEME_COLOR,
  formatDateIST,
  toISTDateString,
  type AuthUser,
  type SchoolItem,
} from '@schoolchakra/shared';
import {
  Activity,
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
import { PageHeader } from '@/components/ui/PageHeader';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { DashboardSkeleton } from '@/components/ui/Skeleton';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, screenLayout, spacing } from '@/theme/tokens';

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
  const [schoolThemeColor, setSchoolThemeColor] = useState(DEFAULT_SCHOOL_THEME_COLOR);
  const [schoolDesc, setSchoolDesc] = useState('');
  const [editSchoolOpen, setEditSchoolOpen] = useState(false);

  const [adminModalMode, setAdminModalMode] = useState<'add' | 'edit' | null>(null);
  const [selectedAdmin, setSelectedAdmin] = useState<AuthUser | null>(null);
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhoneNo, setAdminPhoneNo] = useState('');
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
      setSchoolThemeColor(data.settings?.themeColor || DEFAULT_SCHOOL_THEME_COLOR);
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
        setSchoolThemeColor(data.settings?.themeColor || DEFAULT_SCHOOL_THEME_COLOR);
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
        themeColor: schoolThemeColor.trim() || DEFAULT_SCHOOL_THEME_COLOR,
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
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    const phoneRegex = /^\+?[\d\s\-\(\)]{7,20}$/;
    if (adminEmail.trim() && !emailRegex.test(adminEmail.trim())) {
      triggerToast('Invalid email address', 'error');
      return;
    }
    if (adminPhoneNo.trim() && !phoneRegex.test(adminPhoneNo.trim())) {
      triggerToast('Invalid phone number', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (adminModalMode === 'add') {
        await apis.users.create({
          name: adminName.trim(),
          email: adminEmail.trim() || undefined,
          phoneNo: adminPhoneNo.trim() || undefined,
          password: adminPassword,
          role: 'ADMIN',
          schoolId: id,
        });
        triggerToast('Admin user added successfully', 'success');
      } else if (adminModalMode === 'edit' && selectedAdmin) {
        await apis.users.update(selectedAdmin.id, {
          name: adminName.trim(),
          email: adminEmail.trim() || null,
          phoneNo: adminPhoneNo.trim() || null,
          role: 'ADMIN',
        });
        triggerToast('Admin updated successfully', 'success');
      }
      setAdminModalMode(null);
      setSelectedAdmin(null);
      setAdminName('');
      setAdminEmail('');
      setAdminPhoneNo('');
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
    return <DashboardSkeleton />;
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
        <PageHeader
          backTo="/super-admin/schools"
          backLabel="All Schools"
          title={school.name}
          subtitle={`School Code: ${school.code}`}
          badge={
            school.isArchived ? (
              <Badge label="Archived" variant="neutral" />
            ) : isExpired ? (
              <Badge label="Expired" variant="danger" dot />
            ) : school.status === 'INACTIVE' ? (
              <Badge label="Inactive" variant="danger" dot />
            ) : (
              <Badge label="Active" variant="success" dot />
            )
          }
        />

        <SegmentedTabs
          value={activeTab}
          onChange={setActiveTab}
          tabs={[
            { value: 'overview', label: 'General Overview', icon: Settings },
            { value: 'subscription', label: 'Subscriptions & Access', icon: Activity },
            { value: 'billing', label: 'Billing', icon: CreditCard },
          ]}
        />

        {activeTab === 'overview' ? (
          <View style={{ gap: theme.spacing[6] }}>
            {/* School Overview */}
            <Card>
              <View style={styles.overviewHeader}>
                <View style={[styles.logoBox, { backgroundColor: theme.blue[50], borderColor: theme.blue[100] }]}>
                  <Building2 size={26} color={theme.blue[600]} />
                </View>
                <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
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
                  <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[1] }}>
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
                <View style={[styles.statBox, { backgroundColor: theme.semantic.surfaceSubtle }]}>
                  <Calendar size={16} color={theme.semantic.textMuted} />
                  <Text variant="caption" weight="semibold">
                    Valid till {formatDateIST(school.validUntil)}
                  </Text>
                </View>
              </View>

              <View style={{ marginTop: theme.spacing[3.5], gap: theme.spacing[2.5] }}>
                <View style={[styles.detailRow, { backgroundColor: theme.semantic.surfaceSubtle }]}>
                  <Text variant="caption" color={theme.semantic.textMuted}>
                    Brand Theme Color
                  </Text>
                  <View style={styles.colorRow}>
                    <View
                      style={[
                        styles.colorDot,
                        { backgroundColor: school.settings?.themeColor || DEFAULT_SCHOOL_THEME_COLOR },
                      ]}
                    />
                    <Text variant="bodySmall" weight="semibold">
                      {school.settings?.themeColor || DEFAULT_SCHOOL_THEME_COLOR}
                    </Text>
                  </View>
                </View>

                <View style={[styles.detailRow, { backgroundColor: theme.semantic.surfaceSubtle }]}>
                  <Text variant="caption" color={theme.semantic.textMuted}>
                    Description
                  </Text>
                  <Text
                    variant="bodySmall"
                    color={theme.semantic.textPrimary}
                    style={{ marginTop: theme.spacing[0.5] }}
                  >
                    {school.settings?.description || 'Not provided'}
                  </Text>
                </View>
              </View>

              <Button
                title="Edit School Details"
                variant="secondary"
                leftIcon={<Edit2 size={15} color={theme.semantic.textSecondary} />}
                onPress={() => setEditSchoolOpen(true)}
                style={{ marginTop: theme.spacing[3.5] }}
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
                    setAdminEmail('');
                    setAdminPhoneNo('');
                    setAdminPassword('');
                    setAdminModalMode('add');
                  }}
                />
              </View>

              {admins.length === 0 ? (
                <Text variant="bodySmall" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[3] }}>
                  No administrators found for this school.
                </Text>
              ) : (
                <View style={{ marginTop: theme.spacing[3], gap: theme.spacing[2.5] }}>
                  {admins.map((admin) => (
                    <View
                      key={admin.id}
                      style={[styles.adminRow, { borderColor: theme.semantic.borderSubtle }]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text variant="label">{admin.name}</Text>
                        <Text variant="caption" color={theme.semantic.textMuted}>
                          {admin.erpId} ·{' '}
                          {admin.phoneNo || admin.email || 'No contact'}
                        </Text>
                      </View>
                      <View style={styles.iconActions}>
                        <Pressable
                          onPress={() => {
                            setSelectedAdmin(admin);
                            setAdminName(admin.name);
                            setAdminEmail(admin.email || '');
                            setAdminPhoneNo(admin.phoneNo || '');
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
              <Text variant="h4" style={{ marginBottom: theme.spacing[3] }}>
                Lifecycle Controls
              </Text>
              <View style={{ gap: theme.spacing[2.5] }}>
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
              <Text
                variant="caption"
                color={theme.colors.red[700]}
                style={{ marginTop: theme.spacing[1], marginBottom: theme.spacing[3] }}
              >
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
        <View style={{ gap: theme.spacing[3] }}>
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
        <View style={{ gap: theme.spacing[3] }}>
          <Input
            label="Full Name"
            required
            placeholder="e.g. Jane Doe"
            value={adminName}
            onChangeText={setAdminName}
          />
          <Input
            label="Email (Optional)"
            placeholder="Email address"
            keyboardType="email-address"
            value={adminEmail}
            onChangeText={setAdminEmail}
          />
          <Input
            label="Phone No. (Optional)"
            placeholder="Phone number"
            keyboardType="phone-pad"
            value={adminPhoneNo}
            onChangeText={setAdminPhoneNo}
          />
          {adminModalMode === 'add' ? (
            <Input
              label="Password"
              required
              secureTextEntry
              placeholder="••••••••"
              value={adminPassword}
              onChangeText={setAdminPassword}
            />
          ) : (
            <View
              style={{
                backgroundColor: theme.semantic.surfaceSubtle,
                borderColor: theme.semantic.border,
                borderWidth: 1,
                borderRadius: theme.radii.lg,
                padding: theme.spacing[3],
                gap: theme.spacing[2],
              }}
            >
              <Text variant="caption" weight="semibold">
                Password Reset
              </Text>
              <Text
                variant="caption"
                color={
                  selectedAdmin?.email?.trim()
                    ? theme.semantic.textMuted
                    : theme.colors.amber[800]
                }
              >
                {selectedAdmin?.email?.trim()
                  ? `Sends a secure reset link to ${selectedAdmin.email}`
                  : 'No email set. Save an email address first before sending a reset link.'}
              </Text>
              <Button
                title="Send Reset Link"
                variant="soft"
                size="sm"
                loading={submitting}
                disabled={submitting}
                onPress={async () => {
                  if (!selectedAdmin) return;
                  if (!selectedAdmin.email?.trim()) {
                    triggerToast(
                      'No email address is set for this admin. Please update and save their email first, then come back to reset the password.',
                      'info'
                    );
                    return;
                  }
                  setSubmitting(true);
                  try {
                    const data = await apis.users.triggerPasswordReset(selectedAdmin.id);
                    triggerToast(`${data.message} (${data.email})`, 'success');
                  } catch (err: unknown) {
                    const resp = (
                      err as { response?: { data?: { code?: string; message?: string } } }
                    )?.response?.data;
                    triggerToast(
                      resp?.message || 'Failed to send password reset link',
                      resp?.code === 'EMAIL_NOT_SET' ? 'info' : 'error'
                    );
                  } finally {
                    setSubmitting(false);
                  }
                }}
              />
            </View>
          )}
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
    ...screenLayout.scrollContent,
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
    gap: spacing[2],
  },
  tabChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1.5],
    paddingHorizontal: spacing[3.5],
    paddingVertical: spacing[2.5],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  overviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoBox: {
    width: 54,
    height: 54,
    borderRadius: radii.xl,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    flexWrap: 'wrap',
  },
  statsBar: {
    flexDirection: 'row',
    gap: spacing[2.5],
    marginTop: spacing[3.5],
  },
  statBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    padding: spacing[2.5],
    borderRadius: radii.md,
  },
  detailRow: {
    padding: spacing[3],
    borderRadius: radii.lg,
  },
  colorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    marginTop: spacing[1],
  },
  colorDot: {
    width: 16,
    height: 16,
    borderRadius: radii.full,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2.5],
  },
  adminRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2.5],
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing[3],
  },
  iconActions: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  miniBtn: {
    padding: spacing[2],
    borderRadius: radii.md,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing[2.5],
    marginTop: spacing[1],
  },
});
