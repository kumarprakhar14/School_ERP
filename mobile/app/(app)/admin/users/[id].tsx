import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal as RNModal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import type { AuthUser, ClassSummary, Role, UploadFileInput } from '@schoolchakra/shared';
import {
  AlertCircle,
  BookOpen,
  Briefcase,
  Camera,
  Edit2,
  KeyRound,
  Layers,
  Mail,
  Phone,
  Save,
  School,
  Shield,
  Star,
  User,
  X,
} from 'lucide-react-native';
import { Badge, Button, Card, ConfirmDialog, Input, Select, Text } from '@/components/primitives';
import { PageHeader } from '@/components/ui/PageHeader';
import { DashboardSkeleton } from '@/components/ui/Skeleton';
import { apis } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { overlays, radii, screenLayout, spacing } from '@/theme/tokens';

interface RawTeacherProfile {
  designation?: string;
  teacherAssignments?: { sectionId?: string }[];
}

interface RawStudentProfile {
  sectionId?: string;
  section?: { classId?: string };
}

export default function AdminUserProfileScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const currentUser = useAuthStore((s) => s.user);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [roleInput, setRoleInput] = useState<Role>('STUDENT');
  const [designationInput, setDesignationInput] = useState('');
  const [teacherSectionIds, setTeacherSectionIds] = useState<string[]>([]);
  const [classIdInput, setClassIdInput] = useState('');
  const [sectionIdInput, setSectionIdInput] = useState('');

  const [profilePic, setProfilePic] = useState<UploadFileInput | null>(null);
  const [previewPicUrl, setPreviewPicUrl] = useState<string | null>(null);
  const [showImageModal, setShowImageModal] = useState(false);
  const [editingField, setEditingField] = useState<string | null>(null);

  const hydrateFromUser = useCallback((u: AuthUser) => {
    setUser(u);
    setNameInput(u.name || '');
    setEmailInput(u.email || '');
    setPhoneInput(u.phoneNo || '');
    setRoleInput(u.role);
    setPreviewPicUrl(u.profilePicUrl ?? null);
    setProfilePic(null);

    if (u.role === 'TEACHER') {
      const tp = u.teacherProfile as RawTeacherProfile | null | undefined;
      setDesignationInput(tp?.designation || '');
      setTeacherSectionIds(
        (tp?.teacherAssignments ?? [])
          .map((a) => a.sectionId)
          .filter((sid): sid is string => Boolean(sid))
      );
      setClassIdInput('');
      setSectionIdInput('');
    } else if (u.role === 'STUDENT') {
      const sp = u.studentProfile as RawStudentProfile | null | undefined;
      setClassIdInput(sp?.section?.classId || '');
      setSectionIdInput(sp?.sectionId || '');
      setDesignationInput('');
      setTeacherSectionIds([]);
    }
  }, []);

  const fetchUserAndClasses = useCallback(async () => {
    if (!id) return;
    try {
      const [u, cls] = await Promise.all([apis.users.getById(id), apis.classes.list()]);
      hydrateFromUser(u);
      setClasses(cls);
    } catch {
      triggerToast('Failed to fetch user details', 'error');
      router.replace('/admin/users');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [hydrateFromUser, id]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    void (async () => {
      try {
        const [u, cls] = await Promise.all([apis.users.getById(id), apis.classes.list()]);
        if (!active) return;
        hydrateFromUser(u);
        setClasses(cls);
      } catch {
        if (!active) return;
        triggerToast('Failed to fetch user details', 'error');
        router.replace('/admin/users');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [hydrateFromUser, id]);

  const handlePickPhoto = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      if (asset.fileSize && asset.fileSize > 2 * 1024 * 1024) {
        triggerToast('Image size should be less than 2MB', 'error');
        return;
      }
      setProfilePic({
        uri: asset.uri,
        name: asset.fileName || 'profile.jpg',
        type: asset.mimeType || 'image/jpeg',
      });
      setPreviewPicUrl(asset.uri);
    } catch {
      triggerToast('Could not open image library', 'error');
    }
  };

  const handleSave = async () => {
    if (!user || !id) return;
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
      const profileData: Record<string, unknown> = {};
      if (roleInput === 'TEACHER') {
        profileData.designation = designationInput.trim() || undefined;
        profileData.assignedSectionIds =
          teacherSectionIds.length > 0 ? teacherSectionIds : undefined;
      } else if (roleInput === 'STUDENT') {
        profileData.sectionId = sectionIdInput || undefined;
      }

      await apis.users.update(id, {
        name: nameInput.trim(),
        erpId: user.erpId,
        role: roleInput,
        email: emailInput.trim() || null,
        phoneNo: phoneInput.trim() || null,
        profileData,
        profilePic,
      });
      triggerToast('User updated successfully', 'success');
      setEditingField(null);
      await fetchUserAndClasses();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to update user';
      triggerToast(msg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLifecycleAction = async (
    action: 'disable' | 'enable' | 'archive' | 'restore'
  ) => {
    if (!id) return;
    try {
      if (action === 'disable') await apis.users.disable(id);
      else if (action === 'enable') await apis.users.enable(id);
      else if (action === 'archive') await apis.users.archive(id);
      else await apis.users.restore(id);

      triggerToast(`User ${action}d successfully`, 'success');
      await fetchUserAndClasses();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        `Failed to ${action} user`;
      triggerToast(msg, 'error');
    }
  };

  const isSelf = currentUser?.id === user?.id;
  const isRestrictedAdminTarget =
    !isSelf &&
    currentUser?.role === 'ADMIN' &&
    !currentUser?.isPrimary &&
    user?.role === 'ADMIN';
  const hasSavedEmail = Boolean(user?.email && user.email.trim());

  const handleResetPasswordPress = () => {
    if (isRestrictedAdminTarget) {
      triggerToast('Only the primary Admin can reset passwords for other Admin accounts.', 'error');
      return;
    }
    if (!hasSavedEmail) {
      triggerToast(
        'No email address is set for this user. Please update their email first and then come back to reset the password.',
        'info'
      );
      return;
    }
    setShowResetConfirm(true);
  };

  const handleConfirmResetPassword = async () => {
    if (!id || !user) return;
    setIsResettingPassword(true);
    try {
      const data = await apis.users.triggerPasswordReset(id);
      triggerToast(`${data.message} (${data.email})`, 'success');
      setShowResetConfirm(false);
    } catch (err: unknown) {
      const resp = (err as { response?: { data?: { code?: string; message?: string } } })?.response
        ?.data;
      triggerToast(
        resp?.message || 'Failed to send password reset link',
        resp?.code === 'EMAIL_NOT_SET' ? 'info' : 'error'
      );
      setShowResetConfirm(false);
    } finally {
      setIsResettingPassword(false);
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
      prev.includes(secId) ? prev.filter((x) => x !== secId) : [...prev, secId]
    );
  };

  if (loading || !user) {
    return <DashboardSkeleton />;
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void fetchUserAndClasses();
            }}
            colors={[theme.blue[600]]}
          />
        }
      >
        <PageHeader backTo="/admin/users" backLabel="Back to Users" title={user.name} />

        <Card padding={0} style={{ overflow: 'hidden' }}>
          <View style={[styles.bannerGradient, { backgroundColor: theme.blue[600] }]}>
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: theme.overlays.borderTranslucent },
              ]}
            />
          </View>

          <View style={styles.body}>
            <View style={styles.avatarRow}>
              <View style={styles.avatarWrap}>
                <Pressable
                  onPress={() => {
                    if (previewPicUrl) setShowImageModal(true);
                  }}
                  style={[styles.avatarOuter, { backgroundColor: theme.semantic.surface }, theme.shadows.md]}
                >
                  <View style={[styles.avatarInner, { backgroundColor: theme.blue[100] }]}>
                    {previewPicUrl ? (
                      <Image source={{ uri: previewPicUrl }} style={styles.avatarImg} />
                    ) : (
                      <User size={34} color={theme.blue[600]} />
                    )}
                  </View>
                </Pressable>

                <Pressable
                  onPress={handlePickPhoto}
                  style={[styles.cameraBtn, { backgroundColor: theme.blue[600], borderColor: theme.semantic.surface }]}
                >
                  <Camera size={15} color={theme.colors.white} />
                </Pressable>
              </View>
            </View>

            <View
              style={[
                styles.adminNotice,
                { backgroundColor: theme.blue[50], borderColor: theme.blue[200] },
              ]}
            >
              <Shield size={15} color={theme.blue[700]} />
              <Text variant="caption" weight="semibold" color={theme.blue[700]} style={{ marginLeft: theme.spacing[2], flex: 1 }}>
                Admin Mode: You can edit this user&apos;s details inline.
              </Text>
            </View>

            {/* Name & Status */}
            <View style={{ marginTop: theme.spacing[3.5] }}>
              {editingField === 'name' ? (
                <Input
                  value={nameInput}
                  onChangeText={setNameInput}
                  onBlur={() => setEditingField(null)}
                  autoFocus
                />
              ) : (
                <View style={styles.nameRow}>
                  <Text variant="h2" style={{ flex: 1 }}>{nameInput}</Text>
                  <Pressable onPress={() => setEditingField('name')} hitSlop={8}>
                    <Edit2 size={17} color={theme.blue[600]} />
                  </Pressable>
                </View>
              )}

              <View style={styles.badgesRow}>
                {user.role === 'ADMIN' && user.isPrimary ? (
                  <View style={[styles.primaryPill, { backgroundColor: theme.colors.amber[100] }]}>
                    <Star size={12} color={theme.colors.amber[700]} />
                    <Text variant="caption" weight="bold" color={theme.colors.amber[800]} style={{ marginLeft: theme.spacing[1] }}>
                      Primary
                    </Text>
                  </View>
                ) : null}

                <Badge
                  label={
                    user.isArchived
                      ? 'ARCHIVED'
                      : user.isActive === false
                        ? 'DISABLED'
                        : 'ACTIVE'
                  }
                  variant={
                    user.isArchived
                      ? 'neutral'
                      : user.isActive === false
                        ? 'danger'
                        : 'success'
                  }
                />
                <Badge label={roleInput.replace(/_/g, ' ')} variant="brand" />
              </View>
            </View>

            {/* Account Details */}
            <View style={{ marginTop: theme.spacing[5], gap: theme.spacing[2.5] }}>
              <Text variant="overline" color={theme.semantic.textMuted}>
                Account Details
              </Text>

              <View style={[styles.detailRow, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
                <User size={17} color={theme.semantic.textSubtle} />
                <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
                  <Text variant="caption" color={theme.semantic.textMuted}>ERP ID (Read-only)</Text>
                  <Text variant="bodySmall" color={theme.semantic.textSecondary} weight="semibold">
                    {user.erpId}
                  </Text>
                </View>
              </View>

              {user.school?.name ? (
                <View style={[styles.detailRow, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
                  <School size={17} color={theme.semantic.textSubtle} />
                  <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
                    <Text variant="caption" color={theme.semantic.textMuted}>School &amp; Code (Read-only)</Text>
                    <Text variant="bodySmall" color={theme.semantic.textSecondary} weight="semibold">
                      {user.school.name} ({user.school.code || 'N/A'})
                    </Text>
                  </View>
                </View>
              ) : null}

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
            </View>

            {/* Contact & Profile */}
            <View style={{ marginTop: theme.spacing[5], gap: theme.spacing[2.5] }}>
              <Text variant="overline" color={theme.semantic.textMuted}>
                Contact &amp; Profile
              </Text>

              <View style={[styles.detailRow, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
                <Mail size={17} color={theme.semantic.textSubtle} />
                <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
                  <View style={styles.valueRow}>
                    <Text variant="caption" color={theme.semantic.textMuted}>Email</Text>
                    {user.email ? (
                      <Badge
                        label={user.emailVerifiedAt ? 'Verified' : 'Unverified'}
                        variant={user.emailVerifiedAt ? 'success' : 'warning'}
                      />
                    ) : null}
                  </View>
                  {editingField === 'email' ? (
                    <Input
                      value={emailInput}
                      onChangeText={setEmailInput}
                      onBlur={() => setEditingField(null)}
                      autoFocus
                      keyboardType="email-address"
                      containerStyle={{ marginTop: theme.spacing[1] }}
                    />
                  ) : (
                    <View style={styles.valueRow}>
                      <Text variant="bodySmall" weight="semibold">
                        {emailInput || 'Not provided'}
                      </Text>
                      <Pressable onPress={() => setEditingField('email')} hitSlop={8}>
                        <Edit2 size={15} color={theme.blue[600]} />
                      </Pressable>
                    </View>
                  )}
                </View>
              </View>

              <View style={[styles.detailRow, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
                <Phone size={17} color={theme.semantic.textSubtle} />
                <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
                  <Text variant="caption" color={theme.semantic.textMuted}>Phone No.</Text>
                  {editingField === 'phone' ? (
                    <Input
                      value={phoneInput}
                      onChangeText={setPhoneInput}
                      onBlur={() => setEditingField(null)}
                      autoFocus
                      keyboardType="phone-pad"
                      containerStyle={{ marginTop: theme.spacing[1] }}
                    />
                  ) : (
                    <View style={styles.valueRow}>
                      <Text variant="bodySmall" weight="semibold">
                        {phoneInput || 'Not provided'}
                      </Text>
                      <Pressable onPress={() => setEditingField('phone')} hitSlop={8}>
                        <Edit2 size={15} color={theme.blue[600]} />
                      </Pressable>
                    </View>
                  )}
                </View>
              </View>

              {roleInput === 'TEACHER' ? (
                <>
                  <View style={[styles.detailRow, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
                    <Briefcase size={17} color={theme.semantic.textSubtle} />
                    <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
                      <Text variant="caption" color={theme.semantic.textMuted}>Designation</Text>
                      {editingField === 'designation' ? (
                        <Input
                          value={designationInput}
                          onChangeText={setDesignationInput}
                          onBlur={() => setEditingField(null)}
                          autoFocus
                          containerStyle={{ marginTop: theme.spacing[1] }}
                        />
                      ) : (
                        <View style={styles.valueRow}>
                          <Text variant="bodySmall" weight="semibold">
                            {designationInput || 'Not provided'}
                          </Text>
                          <Pressable onPress={() => setEditingField('designation')} hitSlop={8}>
                            <Edit2 size={15} color={theme.blue[600]} />
                          </Pressable>
                        </View>
                      )}
                    </View>
                  </View>

                  <View
                    style={[
                      styles.detailRow,
                      {
                        backgroundColor: theme.semantic.surfaceSubtle,
                        borderColor: theme.semantic.border,
                        alignItems: 'flex-start',
                      },
                    ]}
                  >
                    <Layers size={17} color={theme.semantic.textSubtle} style={{ marginTop: theme.spacing[0.5] }} />
                    <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
                      <View style={styles.valueRow}>
                        <Text variant="caption" color={theme.semantic.textMuted}>Assigned Sections</Text>
                        <Pressable
                          onPress={() =>
                            setEditingField(editingField === 'sections' ? null : 'sections')
                          }
                          hitSlop={8}
                        >
                          <Edit2 size={15} color={theme.blue[600]} />
                        </Pressable>
                      </View>

                      {editingField === 'sections' ? (
                        <View style={{ marginTop: theme.spacing[2], gap: theme.spacing[2] }}>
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
                                            ? theme.blue[50]
                                            : theme.semantic.surface,
                                          borderColor: selected
                                            ? theme.blue[500]
                                            : theme.semantic.border,
                                        },
                                      ]}
                                    >
                                      <Text
                                        variant="caption"
                                        weight="semibold"
                                        color={selected ? theme.blue[700] : theme.semantic.textSecondary}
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
                      ) : teacherSectionIds.length > 0 ? (
                        <View style={styles.secChipsWrap}>
                          {teacherSectionIds.map((sid) => {
                            let label = sid;
                            classes.forEach((c) => {
                              const s = c.sections?.find((sec) => sec.id === sid);
                              if (s) label = `${c.name}-${s.name}`;
                            });
                            return <Badge key={sid} label={label} variant="neutral" />;
                          })}
                        </View>
                      ) : (
                        <Text variant="bodySmall" weight="semibold" style={{ marginTop: theme.spacing[0.5] }}>
                          None
                        </Text>
                      )}
                    </View>
                  </View>
                </>
              ) : null}

              {roleInput === 'STUDENT' ? (
                <View
                  style={[
                    styles.detailRow,
                    {
                      backgroundColor: theme.semantic.surfaceSubtle,
                      borderColor: theme.semantic.border,
                      alignItems: 'flex-start',
                    },
                  ]}
                >
                  <BookOpen size={17} color={theme.semantic.textSubtle} style={{ marginTop: theme.spacing[0.5] }} />
                  <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
                    <View style={styles.valueRow}>
                      <Text variant="caption" color={theme.semantic.textMuted}>Class &amp; Section</Text>
                      <Pressable
                        onPress={() =>
                          setEditingField(editingField === 'studentClass' ? null : 'studentClass')
                        }
                        hitSlop={8}
                      >
                        <Edit2 size={15} color={theme.blue[600]} />
                      </Pressable>
                    </View>

                    {editingField === 'studentClass' ? (
                      <View style={{ gap: theme.spacing[2], marginTop: theme.spacing[2] }}>
                        <Select
                          placeholder="Class"
                          value={classIdInput}
                          options={classOptions}
                          onChange={(val) => {
                            setClassIdInput(val);
                            setSectionIdInput('');
                          }}
                        />
                        <Select
                          placeholder="Section"
                          value={sectionIdInput}
                          options={sectionOptions}
                          disabled={!classIdInput}
                          onChange={setSectionIdInput}
                        />
                      </View>
                    ) : (
                      <Text variant="bodySmall" weight="semibold" style={{ marginTop: theme.spacing[0.5] }}>
                        {classIdInput
                          ? `${classes.find((c) => c.id === classIdInput)?.name || 'Unknown'}${
                              sectionIdInput
                                ? ` - ${classes.find((c) => c.id === classIdInput)?.sections?.find((s) => s.id === sectionIdInput)?.name || 'Unknown'}`
                                : ''
                            }`
                          : 'Not assigned'}
                      </Text>
                    )}
                  </View>
                </View>
              ) : null}
            </View>

            {/* Lifecycle + Update Footer */}
            <View style={[styles.footerActions, { borderTopColor: theme.semantic.borderSubtle }]}>
              {!user.isPrimary ? (
                <View style={styles.lifecycleRow}>
                  {user.isArchived ? (
                    <Button
                      title="Restore User"
                      size="sm"
                      variant="secondary"
                      onPress={() => handleLifecycleAction('restore')}
                      style={{ flex: 1 }}
                    />
                  ) : (
                    <Button
                      title="Archive User"
                      size="sm"
                      variant="secondary"
                      onPress={() => handleLifecycleAction('archive')}
                      style={{ flex: 1 }}
                    />
                  )}

                  {!user.isArchived ? (
                    user.isActive !== false ? (
                      <Button
                        title="Disable User"
                        size="sm"
                        variant="danger"
                        onPress={() => handleLifecycleAction('disable')}
                        style={{ flex: 1 }}
                      />
                    ) : (
                      <Button
                        title="Enable User"
                        size="sm"
                        onPress={() => handleLifecycleAction('enable')}
                        style={{ flex: 1, backgroundColor: theme.colors.emerald[600] }}
                      />
                    )
                  ) : null}
                </View>
              ) : null}

              <Button
                title={isSubmitting ? 'Updating...' : 'Update Profile'}
                loading={isSubmitting}
                disabled={isSubmitting}
                onPress={handleSave}
                leftIcon={<Save size={16} color={theme.colors.white} />}
                fullWidth
              />
            </View>

            {/* Password Reset Section */}
            <View
              style={{
                marginTop: theme.spacing[5],
                paddingTop: theme.spacing[4],
                borderTopWidth: 1,
                borderTopColor: theme.semantic.borderSubtle,
                gap: theme.spacing[2.5],
              }}
            >
              <Text variant="overline" color={theme.semantic.textMuted}>
                Password Reset
              </Text>

              {isRestrictedAdminTarget ? (
                <View
                  style={[
                    styles.adminNotice,
                    {
                      backgroundColor: theme.colors.amber[50],
                      borderColor: theme.colors.amber[200],
                      marginTop: 0,
                    },
                  ]}
                >
                  <AlertCircle size={15} color={theme.colors.amber[700]} />
                  <Text
                    variant="caption"
                    color={theme.colors.amber[800]}
                    style={{ marginLeft: theme.spacing[2], flex: 1 }}
                  >
                    Only the primary Admin can reset passwords for other Admin accounts.
                  </Text>
                </View>
              ) : (
                <View
                  style={[
                    styles.detailRow,
                    {
                      backgroundColor: theme.semantic.surfaceSubtle,
                      borderColor: theme.semantic.border,
                      flexDirection: 'column',
                      alignItems: 'stretch',
                      gap: theme.spacing[3],
                    },
                  ]}
                >
                  <View>
                    <Text variant="bodySmall" weight="semibold">
                      Send Password Reset Link
                    </Text>
                    {hasSavedEmail ? (
                      <Text
                        variant="caption"
                        color={theme.semantic.textMuted}
                        style={{ marginTop: theme.spacing[1] }}
                      >
                        Sends a secure, single-use reset link (valid for 30 minutes) to{' '}
                        {user.email}. You do not need to enter a new password.
                      </Text>
                    ) : (
                      <Text
                        variant="caption"
                        color={theme.colors.amber[800]}
                        style={{ marginTop: theme.spacing[1] }}
                      >
                        No email address is set for this user. Please update and save their email
                        first, then come back to send a reset link.
                      </Text>
                    )}
                  </View>

                  <Button
                    title={isResettingPassword ? 'Sending...' : 'Reset Password'}
                    variant="soft"
                    loading={isResettingPassword}
                    disabled={isResettingPassword || Boolean(user.isArchived)}
                    onPress={handleResetPasswordPress}
                    leftIcon={<KeyRound size={15} color={theme.blue[800]} />}
                    fullWidth
                  />
                </View>
              )}
            </View>
          </View>
        </Card>
      </ScrollView>

      <ConfirmDialog
        isOpen={showResetConfirm}
        title="Send Password Reset Link"
        message={`A secure, single-use password reset link will be sent to ${user.email}. The link will expire after 30 minutes.`}
        confirmText="Send Reset Link"
        cancelText="Cancel"
        isLoading={isResettingPassword}
        onConfirm={() => void handleConfirmResetPassword()}
        onCancel={() => setShowResetConfirm(false)}
      />

      <RNModal
        visible={Boolean(showImageModal && previewPicUrl)}
        transparent
        animationType="fade"
        onRequestClose={() => setShowImageModal(false)}
      >
        <Pressable style={styles.imageOverlay} onPress={() => setShowImageModal(false)}>
          <Pressable onPress={() => setShowImageModal(false)} style={styles.imageCloseBtn}>
            <X size={24} color={theme.colors.white} />
          </Pressable>
          {previewPicUrl ? (
            <Image source={{ uri: previewPicUrl }} style={styles.fullImage} resizeMode="contain" />
          ) : null}
        </Pressable>
      </RNModal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing[16],
  },
  scrollContent: {
    ...screenLayout.scrollContent,
  },
  bannerGradient: {
    height: 108,
    width: '100%',
  },
  body: {
    paddingHorizontal: spacing[6],
    paddingBottom: spacing[8],
  },
  avatarRow: {
    marginTop: -spacing[12],
    flexDirection: 'row',
  },
  avatarWrap: {
    position: 'relative',
  },
  avatarOuter: {
    width: 100,
    height: 100,
    borderRadius: radii.full,
    padding: spacing[1],
  },
  avatarInner: {
    width: '100%',
    height: '100%',
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  cameraBtn: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: spacing[8],
    height: spacing[8],
    borderRadius: radii.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing[2.5],
    borderRadius: radii.lg,
    borderWidth: 1,
    marginTop: spacing[3.5],
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2.5],
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[1.5],
    marginTop: spacing[2],
  },
  primaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[0.5],
    borderRadius: radii.full,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing[3.5],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing[0.5],
    gap: spacing[2],
  },
  secChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[1.5],
    marginTop: spacing[1.5],
  },
  secChip: {
    paddingHorizontal: spacing[2.5],
    paddingVertical: spacing[1.5],
    borderRadius: radii.md,
    borderWidth: 1,
  },
  footerActions: {
    marginTop: spacing[5],
    paddingTop: spacing[4],
    borderTopWidth: 1,
    gap: spacing[3],
  },
  lifecycleRow: {
    flexDirection: 'row',
    gap: spacing[2.5],
  },
  imageOverlay: {
    flex: 1,
    backgroundColor: overlays.backdropDark,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing[5],
  },
  imageCloseBtn: {
    position: 'absolute',
    top: spacing[12],
    right: spacing[6],
    padding: spacing[2],
  },
  fullImage: {
    width: '100%',
    height: '75%',
  },
});
