import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal as RNModal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import {
  formatDateIST,
  type AuthUser,
  type NativeFilePart,
} from '@schoolchakra/shared';
import {
  Camera,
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
import { apis } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';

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
  const [contactDetails, setContactDetails] = useState('');
  const [erpId, setErpId] = useState('');
  const [password, setPassword] = useState('');
  const [profilePic, setProfilePic] = useState<NativeFilePart | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [showZoom, setShowZoom] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const authUserId = authUser?.id;

  const loadUser = useCallback(async () => {
    if (!authUserId) return;
    try {
      const data = await apis.users.getById(authUserId);
      setProfile(data);
      setName(data.name || '');
      setContactDetails(
        typeof data.contactDetails === 'string' ? data.contactDetails : ''
      );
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
        setContactDetails(
          typeof data.contactDetails === 'string' ? data.contactDetails : ''
        );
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
    setSubmitting(true);
    try {
      await apis.users.update(authUser.id, {
        name: name.trim(),
        erpId: erpId.trim(),
        contactDetails,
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

  if (loading || !profile) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.blue[600]} />
      </View>
    );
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
          <LinearGradient colors={[theme.blue[600], '#7e22ce']} style={styles.banner} />
          <View style={styles.cardBody}>
            <View style={styles.avatarRow}>
              <View style={styles.avatarOuter}>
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
                  style={[styles.camBtn, { backgroundColor: theme.blue[600] }]}
                  accessibilityRole="button"
                  accessibilityLabel="Change profile photo"
                >
                  <Camera size={16} color={theme.colors.white} />
                </Pressable>
              </View>

              <View
                style={[
                  styles.rolePill,
                  { backgroundColor: '#faf5ff', borderColor: '#e9d5ff' },
                ]}
              >
                <Shield size={14} color="#7e22ce" />
                <Text variant="caption" weight="semibold" color="#7e22ce">
                  Super Admin Profile
                </Text>
              </View>
            </View>

            <View style={{ marginTop: 12 }}>
              <Text variant="h2">{name || 'Super Admin'}</Text>
              <View style={styles.subTitleRow}>
                <Text variant="bodySmall" color={theme.colors.gray[500]}>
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

            <View style={{ marginTop: 18, gap: 12 }}>
              <Text variant="label" color={theme.colors.gray[500]}>
                EDITABLE PROFILE DETAILS
              </Text>
              <Input label="Full Name" required value={name} onChangeText={setName} />
              <Input
                label="Contact Details"
                placeholder="Phone number or address"
                value={contactDetails}
                onChangeText={setContactDetails}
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

            <View style={{ marginTop: 18, gap: 8 }}>
              <Text variant="label" color={theme.colors.gray[500]}>
                SYSTEM META (READ-ONLY)
              </Text>
              <View style={[styles.metaBox, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}>
                <View style={styles.metaRow}>
                  <Text variant="caption" color={theme.colors.gray[500]}>
                    Account Status
                  </Text>
                  <Badge
                    label={profile.isActive === false ? 'Inactive' : 'Active'}
                    variant={profile.isActive === false ? 'danger' : 'success'}
                  />
                </View>
                <View style={styles.metaRow}>
                  <Text variant="caption" color={theme.colors.gray[500]}>
                    Archived
                  </Text>
                  <Text variant="caption" weight="semibold">
                    {profile.isArchived ? 'Yes' : 'No'}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Text variant="caption" color={theme.colors.gray[500]}>
                    Internal ID
                  </Text>
                  <Text variant="caption" color={theme.colors.gray[600]} numberOfLines={1} style={{ maxWidth: 190 }}>
                    {profile.id}
                  </Text>
                </View>
                {profile.createdAt ? (
                  <View style={styles.metaRow}>
                    <Text variant="caption" color={theme.colors.gray[500]}>
                      Created At
                    </Text>
                    <Text variant="caption" weight="semibold">
                      {formatDateIST(profile.createdAt, 'datetime')}
                    </Text>
                  </View>
                ) : null}
                {profile.updatedAt ? (
                  <View style={styles.metaRow}>
                    <Text variant="caption" color={theme.colors.gray[500]}>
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
              style={{ marginTop: 18 }}
              fullWidth
            />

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
                <Text variant="caption" color={theme.colors.red[700]} style={{ marginTop: 4, marginBottom: 10 }}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 36,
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
    padding: 18,
    paddingTop: 0,
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: -40,
  },
  avatarOuter: {
    position: 'relative',
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: '#ffffff',
    padding: 4,
  },
  avatarInner: {
    width: '100%',
    height: '100%',
    borderRadius: 40,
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
    bottom: 0,
    right: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  subTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  primaryTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
  },
  metaBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dangerBox: {
    marginTop: 20,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  zoomOverlay: {
    flex: 1,
    backgroundColor: 'rgba(17,24,39,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  zoomClose: {
    position: 'absolute',
    top: 44,
    right: 20,
    padding: 8,
    zIndex: 10,
  },
  zoomImg: {
    width: '100%',
    height: '80%',
  },
});
