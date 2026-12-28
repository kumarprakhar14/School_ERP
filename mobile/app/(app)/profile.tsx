import React, { useCallback, useMemo, useState } from 'react';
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
import { router } from 'expo-router';
import type { UpdateUserPayload } from '@schoolchakra/shared';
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
  Trash2,
  User,
  X,
} from 'lucide-react-native';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Text,
} from '@/components/primitives';
import { EmailUpdateModal } from '@/components/modals/EmailUpdateModal';
import { DashboardSkeleton } from '@/components/ui/Skeleton';
import { apis } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { overlays, radii, screenLayout, spacing } from '@/theme/tokens';

interface TeacherProfileData {
  designation?: string;
  teacherAssignments?: {
    id?: string;
    section?: {
      id?: string;
      name?: string;
      class?: { name?: string };
    };
  }[];
}

interface StudentProfileData {
  section?: {
    name?: string;
    class?: { name?: string };
  };
}

export default function ProfileScreen() {
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);
  const fetchProfile = useAuthStore((s) => s.fetchProfile);
  const logout = useAuthStore((s) => s.logout);

  const isAdmin = user?.role === 'ADMIN';

  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [editingField, setEditingField] = useState<'name' | 'phoneNo' | 'password' | null>(null);
  const [picOverride, setPicOverride] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showImageModal, setShowImageModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [isSendingVerify, setIsSendingVerify] = useState(false);

  const nameInput = nameDraft ?? (user?.name || '');
  const phoneInput = phoneDraft ?? (user?.phoneNo || '');
  const previewPicUrl = picOverride ?? user?.profilePicUrl ?? null;

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await fetchProfile();
    } finally {
      setRefreshing(false);
    }
  }, [fetchProfile]);

  const handlePickProfilePic = async () => {
    if (!user || !isAdmin || isSubmitting) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > 2 * 1024 * 1024) {
        triggerToast('Image size should be less than 2MB', 'error');
        return;
      }

      setPicOverride(asset.uri);
      setIsSubmitting(true);
      try {
        await apis.users.update(user.id, {
          profilePic: {
            uri: asset.uri,
            name: asset.fileName || 'profile.jpg',
            type: asset.mimeType || 'image/jpeg',
          },
        });
        triggerToast('Profile picture updated successfully', 'success');
        await fetchProfile();
        setPicOverride(null);
      } catch (err: unknown) {
        setPicOverride(null);
        const msg =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Failed to update profile picture';
        triggerToast(msg, 'error');
      } finally {
        setIsSubmitting(false);
      }
    } catch {
      triggerToast('Could not open image library', 'error');
    }
  };

  const handleUpdateProfile = async () => {
    if (!user || !isAdmin) return;
    const phoneRegex = /^\+?[\d\s\-\(\)]{7,20}$/;
    if (phoneInput.trim() && !phoneRegex.test(phoneInput.trim())) {
      triggerToast('Invalid phone number', 'error');
      return;
    }
    const payload: UpdateUserPayload = {};
    if (nameInput.trim() !== user.name) payload.name = nameInput.trim();
    if (phoneInput.trim() !== (user.phoneNo || '')) payload.phoneNo = phoneInput.trim() || null;
    if (passwordInput.trim()) payload.password = passwordInput.trim();

    if (Object.keys(payload).length === 0) {
      triggerToast('No changes to update', 'info');
      return;
    }

    setIsSubmitting(true);
    try {
      await apis.users.update(user.id, payload);
      triggerToast('Profile updated successfully', 'success');
      setPasswordInput('');
      setEditingField(null);
      await fetchProfile();
      setNameDraft(null);
      setPhoneDraft(null);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to update profile';
      triggerToast(msg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    setIsSubmitting(true);
    try {
      await apis.users.remove(user.id);
      triggerToast('Account deleted successfully', 'success');
      setShowDeleteConfirm(false);
      await logout();
      router.replace('/login');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to delete account';
      triggerToast(msg, 'error');
      setShowDeleteConfirm(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const hasSavedEmail = Boolean(user?.email && user.email.trim());

  const handleResetPasswordPress = () => {
    if (!hasSavedEmail) {
      triggerToast(
        'No email address is set for your account. Please update your email first and then come back to reset your password.',
        'info'
      );
      return;
    }
    setShowResetConfirm(true);
  };

  const handleConfirmResetPassword = async () => {
    if (!user) return;
    setIsResettingPassword(true);
    try {
      const data = await apis.users.triggerSelfPasswordReset();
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

  const handleSendVerificationLink = async () => {
    setIsSendingVerify(true);
    try {
      const data = await apis.users.sendEmailVerification();
      triggerToast(data.message || 'Verification link sent to your email.', 'success');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to send verification link';
      triggerToast(msg, 'error');
    } finally {
      setIsSendingVerify(false);
    }
  };

  const teacherProfile = useMemo(
    () => (user?.teacherProfile as TeacherProfileData | null | undefined) ?? null,
    [user?.teacherProfile]
  );

  const studentProfile = useMemo(
    () => (user?.studentProfile as StudentProfileData | null | undefined) ?? null,
    [user?.studentProfile]
  );

  if (!user) {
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
            onRefresh={handleRefresh}
            colors={[theme.blue[600]]}
          />
        }
      >
        <Card padding={0} style={{ overflow: 'hidden' }}>
          {/* Header Accent */}
          <View style={[styles.bannerGradient, { backgroundColor: theme.blue[600] }]}>
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: theme.overlays.borderTranslucent },
              ]}
            />
          </View>

          <View style={styles.profileBody}>
            {/* Overlapping Avatar */}
            <View style={styles.avatarAnchorRow}>
              <View style={styles.avatarWrapper}>
                <Pressable
                  onPress={() => {
                    if (previewPicUrl) setShowImageModal(true);
                  }}
                  style={[
                    styles.avatarOuter,
                    { backgroundColor: theme.semantic.surface },
                    theme.shadows.md,
                  ]}
                >
                  <View style={[styles.avatarInner, { backgroundColor: theme.blue[100] }]}>
                    {previewPicUrl ? (
                      <Image source={{ uri: previewPicUrl }} style={styles.avatarImage} />
                    ) : (
                      <User size={36} color={theme.blue[600]} />
                    )}
                  </View>
                </Pressable>

                {isAdmin ? (
                  <Pressable
                    onPress={handlePickProfilePic}
                    disabled={isSubmitting}
                    accessibilityLabel="Upload profile picture"
                    style={[
                      styles.cameraBtn,
                      {
                        backgroundColor: theme.blue[600],
                        borderColor: theme.semantic.surface,
                      },
                    ]}
                  >
                    <Camera size={16} color={theme.colors.white} />
                  </Pressable>
                ) : null}
              </View>

              <View style={{ flex: 1, alignItems: 'flex-end', justifyContent: 'center' }}>
                {isAdmin && user.isPrimary ? (
                  <View
                    style={[
                      styles.primaryBadge,
                      {
                        backgroundColor: theme.colors.amber[100],
                        borderColor: theme.colors.amber[200],
                      },
                    ]}
                  >
                    <Star size={13} color={theme.colors.amber[700]} />
                    <Text
                      variant="caption"
                      weight="bold"
                      color={theme.colors.amber[800]}
                      style={{ marginLeft: theme.spacing[1], fontSize: theme.typography.sizes['2xs'] }}
                    >
                      PRIMARY ADMIN
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>

            {!isAdmin ? (
              <View
                style={[
                  styles.readonlyAlert,
                  {
                    backgroundColor: theme.colors.amber[50],
                    borderColor: theme.colors.amber[200],
                  },
                ]}
              >
                <AlertCircle size={16} color={theme.colors.amber[700]} />
                <Text
                  variant="caption"
                  weight="medium"
                  color={theme.colors.amber[800]}
                  style={{ flex: 1, marginLeft: theme.spacing[2] }}
                >
                  You can update your email address or request a password reset link below. Contact
                  your school administrator for other profile changes.
                </Text>
              </View>
            ) : null}

            {/* Identity Header */}
            <View style={{ marginTop: theme.spacing[3] }}>
              <Text variant="h1">{user.name}</Text>
              <Text
                variant="body"
                weight="medium"
                color={theme.semantic.textMuted}
                style={{ marginTop: theme.spacing[0.5] }}
              >
                {user.role.replace(/_/g, ' ')}
              </Text>
            </View>

            {/* Account Details */}
            <View style={{ marginTop: theme.spacing[5], gap: theme.spacing[2.5] }}>
              <Text variant="overline" color={theme.semantic.textMuted}>
                Account Details
              </Text>

              <View style={[styles.detailRow, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
                <User size={18} color={theme.semantic.textSubtle} />
                <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
                  <Text variant="caption" color={theme.semantic.textMuted}>ERP ID</Text>
                  <Text variant="bodySmall" weight="semibold" style={{ marginTop: theme.spacing[0.5] }}>
                    {user.erpId}
                  </Text>
                </View>
              </View>

              {user.schoolName ? (
                <View style={[styles.detailRow, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
                  <School size={18} color={theme.semantic.textSubtle} />
                  <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
                    <Text variant="caption" color={theme.semantic.textMuted}>School &amp; Code</Text>
                    <Text variant="bodySmall" weight="semibold" style={{ marginTop: theme.spacing[0.5] }}>
                      {user.schoolName} ({user.schoolCode || 'N/A'})
                    </Text>
                  </View>
                </View>
              ) : null}

              <View style={[styles.detailRow, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
                <Shield size={18} color={theme.semantic.textSubtle} />
                <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
                  <Text variant="caption" color={theme.semantic.textMuted}>Role</Text>
                  <Text variant="bodySmall" weight="semibold" style={{ marginTop: theme.spacing[0.5] }}>
                    {user.role.replace(/_/g, ' ')}
                  </Text>
                </View>
              </View>
            </View>

            {/* Contact & Profile */}
            <View style={{ marginTop: theme.spacing[5], gap: theme.spacing[2.5] }}>
              <Text variant="overline" color={theme.semantic.textMuted}>
                Contact &amp; Profile
              </Text>

              {/* Editable Name */}
              <View style={[styles.detailRow, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
                <User size={18} color={theme.semantic.textSubtle} />
                <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
                  <Text variant="caption" color={theme.semantic.textMuted}>Name</Text>
                  {editingField === 'name' && isAdmin ? (
                    <Input
                      value={nameInput}
                      onChangeText={setNameDraft}
                      onBlur={() => setEditingField(null)}
                      autoFocus
                      containerStyle={{ marginTop: theme.spacing[1] }}
                    />
                  ) : (
                    <View style={styles.valueRow}>
                      <Text variant="bodySmall" weight="semibold">
                        {nameInput || user.name}
                      </Text>
                      {isAdmin ? (
                        <Pressable onPress={() => setEditingField('name')} hitSlop={8}>
                          <Edit2 size={15} color={theme.blue[600]} />
                        </Pressable>
                      ) : null}
                    </View>
                  )}
                </View>
              </View>

              {/* Editable Email (secure 2-step OTP for all users) */}
              <View style={[styles.detailRow, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
                <Mail size={18} color={theme.semantic.textSubtle} />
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
                  <View style={styles.valueRow}>
                    <Text variant="bodySmall" weight="semibold" style={{ flex: 1 }}>
                      {user.email || 'Not provided'}
                    </Text>
                    {user.email && !user.emailVerifiedAt ? (
                      <Button
                        title={isSendingVerify ? '...' : 'Verify'}
                        size="sm"
                        variant="soft"
                        disabled={isSendingVerify}
                        onPress={() => void handleSendVerificationLink()}
                      />
                    ) : null}
                    <Pressable
                      onPress={() => setShowEmailModal(true)}
                      hitSlop={8}
                      accessibilityLabel="Update email securely"
                    >
                      <Edit2 size={15} color={theme.blue[600]} />
                    </Pressable>
                  </View>
                </View>
              </View>

              {/* Editable Phone No. */}
              <View style={[styles.detailRow, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
                <Phone size={18} color={theme.semantic.textSubtle} />
                <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
                  <Text variant="caption" color={theme.semantic.textMuted}>Phone No.</Text>
                  {editingField === 'phoneNo' && isAdmin ? (
                    <Input
                      value={phoneInput}
                      onChangeText={setPhoneDraft}
                      onBlur={() => setEditingField(null)}
                      autoFocus
                      keyboardType="phone-pad"
                      placeholder="Enter phone number"
                      containerStyle={{ marginTop: theme.spacing[1] }}
                    />
                  ) : (
                    <View style={styles.valueRow}>
                      <Text variant="bodySmall" weight="semibold">
                        {phoneInput || 'Not provided'}
                      </Text>
                      {isAdmin ? (
                        <Pressable onPress={() => setEditingField('phoneNo')} hitSlop={8}>
                          <Edit2 size={15} color={theme.blue[600]} />
                        </Pressable>
                      ) : null}
                    </View>
                  )}
                </View>
              </View>

              {/* Editable Password (Admin only) */}
              {isAdmin ? (
                <View style={[styles.detailRow, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
                  <Shield size={18} color={theme.semantic.textSubtle} />
                  <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
                    <Text variant="caption" color={theme.semantic.textMuted}>Password</Text>
                    {editingField === 'password' ? (
                      <Input
                        isPassword
                        value={passwordInput}
                        onChangeText={setPasswordInput}
                        onBlur={() => setEditingField(null)}
                        autoFocus
                        placeholder="Enter new password"
                        containerStyle={{ marginTop: theme.spacing[1] }}
                      />
                    ) : (
                      <View style={styles.valueRow}>
                        <Text variant="bodySmall" weight="semibold">
                          ••••••••
                        </Text>
                        <Pressable onPress={() => setEditingField('password')} hitSlop={8}>
                          <Edit2 size={15} color={theme.blue[600]} />
                        </Pressable>
                      </View>
                    )}
                  </View>
                </View>
              ) : null}

              {/* Teacher extras */}
              {user.role === 'TEACHER' ? (
                <>
                  <View style={[styles.detailRow, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
                    <Briefcase size={18} color={theme.semantic.textSubtle} />
                    <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
                      <Text variant="caption" color={theme.semantic.textMuted}>Designation</Text>
                      <Text variant="bodySmall" weight="semibold" style={{ marginTop: theme.spacing[0.5] }}>
                        {teacherProfile?.designation || 'Teacher'}
                      </Text>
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
                    <Layers size={18} color={theme.semantic.textSubtle} style={{ marginTop: theme.spacing[0.5] }} />
                    <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
                      <Text variant="caption" color={theme.semantic.textMuted}>Assigned Sections</Text>
                      {teacherProfile?.teacherAssignments && teacherProfile.teacherAssignments.length > 0 ? (
                        <View style={styles.tagWrap}>
                          {teacherProfile.teacherAssignments.map((ta, idx) => (
                            <Badge
                              key={ta.id || ta.section?.id || idx}
                              label={`${ta.section?.class?.name || ''}-${ta.section?.name || ''}`}
                              variant="neutral"
                            />
                          ))}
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

              {/* Student extras */}
              {user.role === 'STUDENT' ? (
                <View style={[styles.detailRow, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
                  <BookOpen size={18} color={theme.semantic.textSubtle} />
                  <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
                    <Text variant="caption" color={theme.semantic.textMuted}>Class &amp; Section</Text>
                    <Text variant="bodySmall" weight="semibold" style={{ marginTop: theme.spacing[0.5] }}>
                      {studentProfile?.section
                        ? `${studentProfile.section.class?.name || 'Unknown'} - ${studentProfile.section.name || ''}`
                        : 'Not assigned'}
                    </Text>
                  </View>
                </View>
              ) : null}
            </View>

            {/* Admin Update Button */}
            {isAdmin ? (
              <View style={[styles.saveFooter, { borderTopColor: theme.semantic.borderSubtle }]}>
                <Button
                  title={isSubmitting ? 'Updating...' : 'Update Profile'}
                  loading={isSubmitting}
                  disabled={isSubmitting}
                  onPress={handleUpdateProfile}
                  leftIcon={<Save size={16} color={theme.colors.white} />}
                  fullWidth
                />
              </View>
            ) : null}

            {/* Self-service Password Reset (all roles) */}
            <View style={[styles.saveFooter, { borderTopColor: theme.semantic.borderSubtle, gap: theme.spacing[2.5] }]}>
              <Text variant="overline" color={theme.semantic.textMuted}>
                Password Reset
              </Text>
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
                      Sends a secure, single-use reset link (valid for 30 minutes) to {user.email}.
                    </Text>
                  ) : (
                    <Text
                      variant="caption"
                      color={theme.colors.amber[800]}
                      style={{ marginTop: theme.spacing[1] }}
                    >
                      No email address is set for your account. Please update your email first,
                      then come back to reset your password.
                    </Text>
                  )}
                </View>
                <Button
                  title={isResettingPassword ? 'Sending...' : 'Reset Password'}
                  variant="soft"
                  loading={isResettingPassword}
                  disabled={isResettingPassword}
                  onPress={handleResetPasswordPress}
                  leftIcon={<KeyRound size={15} color={theme.blue[800]} />}
                  fullWidth
                />
              </View>
            </View>

            {/* Danger Zone (Non-primary Admin only) */}
            {isAdmin && !user.isPrimary ? (
              <View style={[styles.dangerWrap, { borderTopColor: theme.colors.red[100] }]}>
                <View style={styles.dangerHeader}>
                  <AlertCircle size={15} color={theme.colors.red[600]} />
                  <Text
                    variant="caption"
                    weight="bold"
                    color={theme.colors.red[600]}
                    style={{ marginLeft: theme.spacing[1.5] }}
                  >
                    DANGER ZONE
                  </Text>
                </View>

                <View
                  style={[
                    styles.dangerCard,
                    {
                      backgroundColor: theme.colors.red[50],
                      borderColor: theme.colors.red[100],
                    },
                  ]}
                >
                  <Text variant="bodySmall" weight="bold" color={theme.colors.red[700]}>
                    Delete Account
                  </Text>
                  <Text variant="caption" color={theme.colors.red[700]} style={{ marginTop: theme.spacing[1] }}>
                    Permanently delete your admin account and all associated data. This action cannot
                    be undone.
                  </Text>
                  <Button
                    title="Delete Account"
                    variant="danger"
                    size="sm"
                    leftIcon={<Trash2 size={14} color={theme.colors.white} />}
                    onPress={() => setShowDeleteConfirm(true)}
                    style={{ marginTop: theme.spacing[3], alignSelf: 'flex-start' }}
                  />
                </View>
              </View>
            ) : null}
          </View>
        </Card>
      </ScrollView>

      {/* Fullscreen Image Preview */}
      <RNModal
        visible={Boolean(showImageModal && previewPicUrl)}
        transparent
        animationType="fade"
        onRequestClose={() => setShowImageModal(false)}
      >
        <Pressable style={styles.imageOverlay} onPress={() => setShowImageModal(false)}>
          <Pressable
            onPress={() => setShowImageModal(false)}
            style={styles.imageCloseBtn}
          >
            <X size={24} color={theme.colors.white} />
          </Pressable>
          {previewPicUrl ? (
            <Image
              source={{ uri: previewPicUrl }}
              style={styles.fullImage}
              resizeMode="contain"
            />
          ) : null}
        </Pressable>
      </RNModal>

      <ConfirmDialog
        isOpen={showDeleteConfirm}
        title="Delete Account"
        message="Are you absolutely sure you want to permanently delete your admin account? You will be logged out immediately."
        confirmText="Yes, delete my account"
        cancelText="Cancel"
        isLoading={isSubmitting}
        onConfirm={handleDeleteAccount}
        onCancel={() => setShowDeleteConfirm(false)}
      />

      <EmailUpdateModal
        visible={showEmailModal}
        onClose={() => setShowEmailModal(false)}
        currentEmail={user.email}
        emailVerifiedAt={user.emailVerifiedAt}
        onSuccess={() => fetchProfile()}
      />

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
    ...screenLayout.contentPadding,
  },
  bannerGradient: {
    height: 112,
    width: '100%',
  },
  profileBody: {
    paddingHorizontal: spacing[6],
    paddingBottom: spacing[8],
  },
  avatarAnchorRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: -spacing[12],
  },
  avatarWrapper: {
    position: 'relative',
  },
  avatarOuter: {
    width: 104,
    height: 104,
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
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  cameraBtn: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 34,
    height: 34,
    borderRadius: radii.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing[2.5],
    paddingVertical: spacing[1],
    borderRadius: radii.full,
    borderWidth: 1,
  },
  readonlyAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
    marginTop: spacing[3.5],
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing[3.5],
    borderRadius: radii.xl,
    borderWidth: 1,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing[0.5],
    gap: spacing[2],
  },
  tagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[1.5],
    marginTop: spacing[1.5],
  },
  saveFooter: {
    marginTop: spacing[5],
    paddingTop: spacing[4],
    borderTopWidth: 1,
  },
  dangerWrap: {
    marginTop: spacing[5],
    paddingTop: spacing[4],
    borderTopWidth: 1,
  },
  dangerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing[2.5],
  },
  dangerCard: {
    padding: spacing[3.5],
    borderRadius: radii.xl,
    borderWidth: 1,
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
