import React, { useCallback, useEffect, useState } from 'react';
import {
  Image,
  Modal as RNModal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import {
  formatDateIST,
  type AuthUser,
  type NativeFilePart,
} from '@schoolchakra/shared';
import {
  Camera,
  Edit2,
  KeyRound,
  Save,
  Shield,
  Star,
  Trash2,
  User as UserIcon,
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

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export default function SuperAdminProfileScreen() {
  const theme = useTheme();
  const authUser = useAuthStore((s) => s.user);
  const fetchProfile = useAuthStore((s) => s.fetchProfile);
  const logout = useAuthStore((s) => s.logout);

  const [profile, setProfile] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [name, setName] = useState('');
  const [phoneNo, setPhoneNo] = useState('');
  const [erpId, setErpId] = useState('');
  const [password, setPassword] = useState('');
  const [profilePic, setProfilePic] = useState<NativeFilePart | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [showZoom, setShowZoom] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [isSendingVerify, setIsSendingVerify] = useState(false);

  const authUserId = authUser?.id;

  const loadUser = useCallback(async () => {
    if (!authUserId) return;
    try {
      const data = await apis.users.getById(authUserId);
      setProfile(data);
      setName(data.name || '');
      setPhoneNo(data.phoneNo || '');
      setErpId(data.erpId || '');
      setPassword('');
      setPreviewUrl(data.profilePicUrl || null);
      setProfilePic(null);
    } catch {
      triggerToast('Failed to fetch profile details', 'error');
      router.replace('/super-admin/schools');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [authUserId]);

  useEffect(() => {
    if (!authUserId) return;
    let active = true;
    void (async () => {
      try {
        const data = await apis.users.getById(authUserId);
        if (!active) return;
        setProfile(data);
        setName(data.name || '');
        setPhoneNo(data.phoneNo || '');
        setErpId(data.erpId || '');
        setPassword('');
        setPreviewUrl(data.profilePicUrl || null);
        setProfilePic(null);
      } catch {
        if (active) {
          triggerToast('Failed to fetch profile details', 'error');
          router.replace('/super-admin/schools');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [authUserId]);

  const handlePickAvatar = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      if (asset.fileSize && asset.fileSize > MAX_AVATAR_BYTES) {
        triggerToast('Image exceeds 2MB limit', 'error');
        return;
      }
      setProfilePic({
        uri: asset.uri,
        name: asset.fileName || 'profile.jpg',
        type: asset.mimeType || 'image/jpeg',
      });
      setPreviewUrl(asset.uri);
    } catch {
      triggerToast('Could not select image', 'error');
    }
  };

  const handleSave = async () => {
    if (!authUser?.id || !name.trim() || !erpId.trim()) {
      triggerToast('Name and ERP ID are required', 'error');
      return;
    }
    const phoneRegex = /^\+?[\d\s\-\(\)]{7,20}$/;
    if (phoneNo.trim() && !phoneRegex.test(phoneNo.trim())) {
      triggerToast('Invalid phone number', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apis.users.update(authUser.id, {
        name: name.trim(),
        erpId: erpId.trim(),
        phoneNo: phoneNo.trim() || null,
        ...(password.trim() ? { password } : {}),
        ...(profilePic ? { profilePic } : {}),
      });
      triggerToast('Super Admin profile updated successfully', 'success');
      setPassword('');
      await Promise.all([loadUser(), fetchProfile().catch(() => {})]);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to update profile';
      triggerToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!authUser?.id) return;
    setSubmitting(true);
    try {
      await apis.users.remove(authUser.id);
      triggerToast('Account deleted successfully', 'success');
      await logout();
      router.replace('/login');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to delete account';
      triggerToast(msg, 'error');
      setShowDeleteConfirm(false);
    } finally {
      setSubmitting(false);
    }
  };

  const hasSavedEmail = Boolean(profile?.email && profile.email.trim());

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

  if (loading || !profile) {
    return <DashboardSkeleton />;
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadUser();
            }}
            colors={[theme.blue[600]]}
          />
        }
      >
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <View style={[styles.banner, { backgroundColor: theme.blue[600] }]}>
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: theme.overlays.borderTranslucent },
              ]}
            />
          </View>
          <View style={styles.cardBody}>
            <View style={styles.avatarRow}>
              <View style={[styles.avatarOuter, { backgroundColor: theme.semantic.surface }]}>
                <Pressable
                  onPress={() => previewUrl && setShowZoom(true)}
                  style={[styles.avatarInner, { backgroundColor: theme.blue[100] }]}
                >
                  {previewUrl ? (
                    <Image source={{ uri: previewUrl }} style={styles.avatarImg} />
                  ) : (
                    <UserIcon size={36} color={theme.blue[600]} />
                  )}
                </Pressable>
                <Pressable
                  onPress={handlePickAvatar}
                  style={[
                    styles.camBtn,
                    { backgroundColor: theme.blue[600], borderColor: theme.semantic.surface },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Change profile photo"
                >
                  <Camera size={16} color={theme.colors.white} />
                </Pressable>
              </View>

              <View
                style={[
                  styles.rolePill,
                  {
                    backgroundColor: theme.colors.purple[50],
                    borderColor: theme.colors.purple[200],
                  },
                ]}
              >
                <Shield size={14} color={theme.colors.purple[700]} />
                <Text variant="caption" weight="semibold" color={theme.colors.purple[700]}>
                  Super Admin Profile
                </Text>
              </View>
            </View>

            <View style={{ marginTop: theme.spacing[3] }}>
              <Text variant="h2">{name || 'Super Admin'}</Text>
              <View style={styles.subTitleRow}>
                <Text variant="bodySmall" color={theme.semantic.textMuted}>
                  Super Administrator
                </Text>
                {profile.isPrimary ? (
                  <View
                    style={[
                      styles.primaryTag,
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
                ) : null}
              </View>
            </View>

            <View style={{ marginTop: theme.spacing[4.5], gap: theme.spacing[3] }}>
              <Text variant="label" color={theme.semantic.textMuted}>
                EDITABLE PROFILE DETAILS
              </Text>
              <Input label="Full Name" required value={name} onChangeText={setName} />
              <View
                style={[
                  styles.emailBox,
                  {
                    backgroundColor: theme.semantic.surfaceSubtle,
                    borderColor: theme.semantic.border,
                  },
                ]}
              >
                <View style={styles.emailRow}>
                  <Text variant="caption" color={theme.semantic.textMuted}>
                    Email
                  </Text>
                  {profile.email ? (
                    <Badge
                      label={profile.emailVerifiedAt ? 'Verified' : 'Unverified'}
                      variant={profile.emailVerifiedAt ? 'success' : 'warning'}
                    />
                  ) : null}
                </View>
                <View style={styles.emailRow}>
                  <Text variant="bodySmall" weight="semibold" style={{ flex: 1 }}>
                    {profile.email || 'Not provided'}
                  </Text>
                  {profile.email && !profile.emailVerifiedAt ? (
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
                    <Edit2 size={16} color={theme.blue[600]} />
                  </Pressable>
                </View>
              </View>
              <Input
                label="Phone No."
                placeholder="Phone number"
                keyboardType="phone-pad"
                value={phoneNo}
                onChangeText={setPhoneNo}
              />
              <Input
                label="New Password"
                secureTextEntry
                placeholder="Leave blank to keep unchanged"
                value={password}
                onChangeText={setPassword}
              />
              <Input label="ERP ID" required value={erpId} onChangeText={setErpId} />
            </View>

            <View style={{ marginTop: theme.spacing[4.5], gap: theme.spacing[2] }}>
              <Text variant="label" color={theme.semantic.textMuted}>
                SYSTEM META (READ-ONLY)
              </Text>
              <View
                style={[
                  styles.metaBox,
                  {
                    backgroundColor: theme.semantic.surfaceSubtle,
                    borderColor: theme.semantic.borderSubtle,
                  },
                ]}
              >
                <View style={styles.metaRow}>
                  <Text variant="caption" color={theme.semantic.textMuted}>
                    Account Status
                  </Text>
                  <Badge
                    label={profile.isActive === false ? 'Inactive' : 'Active'}
                    variant={profile.isActive === false ? 'danger' : 'success'}
                  />
                </View>
                <View style={styles.metaRow}>
                  <Text variant="caption" color={theme.semantic.textMuted}>
                    Archived
                  </Text>
                  <Text variant="caption" weight="semibold">
                    {profile.isArchived ? 'Yes' : 'No'}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Text variant="caption" color={theme.semantic.textMuted}>
                    Internal ID
                  </Text>
                  <Text variant="caption" color={theme.semantic.textSecondary} numberOfLines={1} style={{ maxWidth: 190 }}>
                    {profile.id}
                  </Text>
                </View>
                {profile.createdAt ? (
                  <View style={styles.metaRow}>
                    <Text variant="caption" color={theme.semantic.textMuted}>
                      Created At
                    </Text>
                    <Text variant="caption" weight="semibold">
                      {formatDateIST(profile.createdAt, 'datetime')}
                    </Text>
                  </View>
                ) : null}
                {profile.updatedAt ? (
                  <View style={styles.metaRow}>
                    <Text variant="caption" color={theme.semantic.textMuted}>
                      Updated At
                    </Text>
                    <Text variant="caption" weight="semibold">
                      {formatDateIST(profile.updatedAt, 'datetime')}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>

            <Button
              title={submitting ? 'Saving...' : 'Save Changes'}
              loading={submitting}
              leftIcon={<Save size={16} color={theme.colors.white} />}
              onPress={handleSave}
              style={{ marginTop: theme.spacing[4.5] }}
              fullWidth
            />

            <View
              style={[
                styles.resetCard,
                {
                  backgroundColor: theme.semantic.surfaceSubtle,
                  borderColor: theme.semantic.border,
                  marginTop: theme.spacing[4.5],
                },
              ]}
            >
              <Text variant="label" color={theme.semantic.textMuted}>
                PASSWORD RESET
              </Text>
              <Text
                variant="caption"
                color={hasSavedEmail ? theme.semantic.textMuted : theme.colors.amber[800]}
              >
                {hasSavedEmail
                  ? `Sends a secure, single-use reset link (valid for 30 minutes) to ${profile.email}.`
                  : 'No email address is set for your account. Please update your email first, then come back to reset your password.'}
              </Text>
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

            {!profile.isPrimary ? (
              <View
                style={[
                  styles.dangerBox,
                  {
                    backgroundColor: theme.colors.red[50],
                    borderColor: theme.colors.red[200],
                  },
                ]}
              >
                <Text variant="h4" color={theme.colors.red[700]}>
                  Danger Zone
                </Text>
                <Text
                  variant="caption"
                  color={theme.colors.red[700]}
                  style={{ marginTop: theme.spacing[1], marginBottom: theme.spacing[2.5] }}
                >
                  Permanently delete your Super Admin account. You will be logged out immediately.
                </Text>
                <Button
                  title="Delete Account"
                  variant="danger"
                  leftIcon={<Trash2 size={15} color={theme.colors.white} />}
                  onPress={() => setShowDeleteConfirm(true)}
                  fullWidth
                />
              </View>
            ) : null}
          </View>
        </Card>
      </ScrollView>

      <ConfirmDialog
        isOpen={showDeleteConfirm}
        title="Delete Your Account"
        message="WARNING: You are about to permanently delete your own account. This action cannot be undone and you will lose access immediately."
        confirmText="Yes, Delete My Account"
        isLoading={submitting}
        onConfirm={handleDeleteAccount}
        onCancel={() => setShowDeleteConfirm(false)}
      />

      <RNModal
        visible={showZoom}
        transparent
        animationType="fade"
        onRequestClose={() => setShowZoom(false)}
      >
        <View style={styles.zoomOverlay}>
          <Pressable style={styles.zoomClose} onPress={() => setShowZoom(false)}>
            <X size={24} color={theme.colors.white} />
          </Pressable>
          {previewUrl ? (
            <Image source={{ uri: previewUrl }} style={styles.zoomImg} resizeMode="contain" />
          ) : null}
        </View>
      </RNModal>

      <EmailUpdateModal
        visible={showEmailModal}
        onClose={() => setShowEmailModal(false)}
        currentEmail={profile.email}
        emailVerifiedAt={profile.emailVerifiedAt}
        onSuccess={async () => {
          await Promise.all([loadUser(), fetchProfile().catch(() => {})]);
        }}
      />

      <ConfirmDialog
        isOpen={showResetConfirm}
        title="Send Password Reset Link"
        message={`A secure, single-use password reset link will be sent to ${profile.email}. The link will expire after 30 minutes.`}
        confirmText="Send Reset Link"
        cancelText="Cancel"
        isLoading={isResettingPassword}
        onConfirm={() => void handleConfirmResetPassword()}
        onCancel={() => setShowResetConfirm(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...screenLayout.contentPadding,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  banner: {
    height: 92,
  },
  cardBody: {
    padding: spacing[6],
    paddingTop: spacing[0],
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: -spacing[10],
  },
  avatarOuter: {
    position: 'relative',
    width: 88,
    height: 88,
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
  camBtn: {
    position: 'absolute',
    bottom: spacing[0],
    right: spacing[0],
    width: 30,
    height: 30,
    borderRadius: radii.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1.5],
    paddingHorizontal: spacing[2.5],
    paddingVertical: spacing[1.5],
    borderRadius: radii.md,
    borderWidth: 1,
  },
  subTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    marginTop: spacing[0.5],
  },
  primaryTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[0.5],
    borderRadius: radii.md,
    borderWidth: 1,
  },
  metaBox: {
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing[3],
    gap: spacing[2],
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  emailBox: {
    borderWidth: 1,
    borderRadius: radii.lg,
    paddingHorizontal: spacing[3.5],
    paddingVertical: spacing[3],
  },
  emailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
    marginTop: spacing[0.5],
  },
  dangerBox: {
    marginTop: spacing[5],
    padding: spacing[3.5],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  resetCard: {
    padding: spacing[3.5],
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing[2.5],
  },
  zoomOverlay: {
    flex: 1,
    backgroundColor: overlays.backdropViewer,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing[4],
  },
  zoomClose: {
    position: 'absolute',
    top: spacing[11],
    right: spacing[5],
    padding: spacing[2],
    zIndex: 10,
  },
  zoomImg: {
    width: '100%',
    height: '80%',
  },
});
