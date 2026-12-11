import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { UpdateUserPayload } from '@schoolchakra/shared';
import {
  AlertCircle,
  BookOpen,
  Briefcase,
  Camera,
  Edit2,
  Layers,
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
import { apis } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';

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

function readContactString(val: unknown): string {
  if (typeof val === 'string') return val;
  return '';
}

export default function ProfileScreen() {
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);
  const fetchProfile = useAuthStore((s) => s.fetchProfile);
  const logout = useAuthStore((s) => s.logout);

  const isAdmin = user?.role === 'ADMIN';

  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [contactDraft, setContactDraft] = useState<string | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [editingField, setEditingField] = useState<'name' | 'contactDetails' | 'password' | null>(null);
  const [picOverride, setPicOverride] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showImageModal, setShowImageModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const nameInput = nameDraft ?? (user?.name || '');
  const contactInput = contactDraft ?? readContactString(user?.contactDetails);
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
    const payload: UpdateUserPayload = {};
    if (nameInput.trim() !== user.name) payload.name = nameInput.trim();
    const initialContact = readContactString(user.contactDetails);
    if (contactInput.trim() !== initialContact) payload.contactDetails = contactInput.trim();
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
      setContactDraft(null);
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

  const teacherProfile = useMemo(
    () => (user?.teacherProfile as TeacherProfileData | null | undefined) ?? null,
    [user?.teacherProfile]
  );

  const studentProfile = useMemo(
    () => (user?.studentProfile as StudentProfileData | null | undefined) ?? null,
    [user?.studentProfile]
  );

  if (!user) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={theme.blue[600]} />
      </View>
    );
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
          {/* Gradient Header */}
          <LinearGradient
            colors={[theme.blue[500], theme.colors.indigo[600]]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.bannerGradient}
          />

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
                    { backgroundColor: theme.colors.white },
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
                        borderColor: theme.colors.white,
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
                      style={{ marginLeft: 5, fontSize: 10 }}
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
                  style={{ flex: 1, marginLeft: 8 }}
                >
                  Please contact your school administrator to update your profile details.
                </Text>
              </View>
            ) : null}

            {/* Identity Header */}
            <View style={{ marginTop: 12 }}>
              <Text variant="h1">{user.name}</Text>
              <Text
                variant="body"
                weight="medium"
                color={theme.colors.gray[500]}
                style={{ marginTop: 2 }}
              >
                {user.role.replace(/_/g, ' ')}
              </Text>
            </View>

            {/* Account Details */}
            <View style={{ marginTop: 22, gap: 10 }}>
              <Text variant="overline" color={theme.colors.gray[500]}>
                Account Details
              </Text>

              <View style={[styles.detailRow, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}>
                <User size={18} color={theme.colors.gray[400]} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text variant="caption" color={theme.colors.gray[500]}>ERP ID</Text>
                  <Text variant="bodySmall" weight="semibold" style={{ marginTop: 2 }}>
                    {user.erpId}
                  </Text>
                </View>
              </View>

              {user.schoolName ? (
                <View style={[styles.detailRow, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}>
                  <School size={18} color={theme.colors.gray[400]} />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text variant="caption" color={theme.colors.gray[500]}>School &amp; Code</Text>
                    <Text variant="bodySmall" weight="semibold" style={{ marginTop: 2 }}>
                      {user.schoolName} ({user.schoolCode || 'N/A'})
                    </Text>
                  </View>
                </View>
              ) : null}

              <View style={[styles.detailRow, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}>
                <Shield size={18} color={theme.colors.gray[400]} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text variant="caption" color={theme.colors.gray[500]}>Role</Text>
                  <Text variant="bodySmall" weight="semibold" style={{ marginTop: 2 }}>
                    {user.role.replace(/_/g, ' ')}
                  </Text>
                </View>
              </View>
            </View>

            {/* Contact & Profile */}
            <View style={{ marginTop: 22, gap: 10 }}>
              <Text variant="overline" color={theme.colors.gray[500]}>
                Contact &amp; Profile
              </Text>

              {/* Editable Name */}
              <View style={[styles.detailRow, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}>
                <User size={18} color={theme.colors.gray[400]} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text variant="caption" color={theme.colors.gray[500]}>Name</Text>
                  {editingField === 'name' && isAdmin ? (
                    <Input
                      value={nameInput}
                      onChangeText={setNameDraft}
                      onBlur={() => setEditingField(null)}
                      autoFocus
                      containerStyle={{ marginTop: 4 }}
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

              {/* Editable Contact */}
              <View style={[styles.detailRow, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}>
                <Phone size={18} color={theme.colors.gray[400]} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text variant="caption" color={theme.colors.gray[500]}>Phone / Contact</Text>
                  {editingField === 'contactDetails' && isAdmin ? (
                    <Input
                      value={contactInput}
                      onChangeText={setContactDraft}
                      onBlur={() => setEditingField(null)}
                      autoFocus
                      placeholder="Enter phone / contact"
                      containerStyle={{ marginTop: 4 }}
                    />
                  ) : (
                    <View style={styles.valueRow}>
                      <Text variant="bodySmall" weight="semibold">
                        {contactInput || 'Not provided'}
                      </Text>
                      {isAdmin ? (
                        <Pressable onPress={() => setEditingField('contactDetails')} hitSlop={8}>
                          <Edit2 size={15} color={theme.blue[600]} />
                        </Pressable>
                      ) : null}
                    </View>
                  )}
                </View>
              </View>

              {/* Editable Password (Admin only) */}
              {isAdmin ? (
                <View style={[styles.detailRow, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}>
                  <Shield size={18} color={theme.colors.gray[400]} />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text variant="caption" color={theme.colors.gray[500]}>Password</Text>
                    {editingField === 'password' ? (
                      <Input
                        isPassword
                        value={passwordInput}
                        onChangeText={setPasswordInput}
                        onBlur={() => setEditingField(null)}
                        autoFocus
                        placeholder="Enter new password"
                        containerStyle={{ marginTop: 4 }}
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
                  <View style={[styles.detailRow, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}>
                    <Briefcase size={18} color={theme.colors.gray[400]} />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text variant="caption" color={theme.colors.gray[500]}>Designation</Text>
                      <Text variant="bodySmall" weight="semibold" style={{ marginTop: 2 }}>
                        {teacherProfile?.designation || 'Teacher'}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.detailRow, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100], alignItems: 'flex-start' }]}>
                    <Layers size={18} color={theme.colors.gray[400]} style={{ marginTop: 2 }} />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text variant="caption" color={theme.colors.gray[500]}>Assigned Sections</Text>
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
                        <Text variant="bodySmall" weight="semibold" style={{ marginTop: 2 }}>
                          None
                        </Text>
                      )}
                    </View>
                  </View>
                </>
              ) : null}

              {/* Student extras */}
              {user.role === 'STUDENT' ? (
                <View style={[styles.detailRow, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}>
                  <BookOpen size={18} color={theme.colors.gray[400]} />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text variant="caption" color={theme.colors.gray[500]}>Class &amp; Section</Text>
                    <Text variant="bodySmall" weight="semibold" style={{ marginTop: 2 }}>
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
              <View style={[styles.saveFooter, { borderTopColor: theme.colors.gray[100] }]}>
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

            {/* Danger Zone (Non-primary Admin only) */}
            {isAdmin && !user.isPrimary ? (
              <View style={[styles.dangerWrap, { borderTopColor: theme.colors.red[100] }]}>
                <View style={styles.dangerHeader}>
                  <AlertCircle size={15} color={theme.colors.red[600]} />
                  <Text
                    variant="caption"
                    weight="bold"
                    color={theme.colors.red[600]}
                    style={{ marginLeft: 6 }}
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
                  <Text variant="caption" color={theme.colors.red[700]} style={{ marginTop: 4 }}>
                    Permanently delete your admin account and all associated data. This action cannot
                    be undone.
                  </Text>
                  <Button
                    title="Delete Account"
                    variant="danger"
                    size="sm"
                    leftIcon={<Trash2 size={14} color={theme.colors.white} />}
                    onPress={() => setShowDeleteConfirm(true)}
                    style={{ marginTop: 12, alignSelf: 'flex-start' }}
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
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
  },
  scrollContent: {
    paddingBottom: 28,
  },
  bannerGradient: {
    height: 112,
    width: '100%',
  },
  profileBody: {
    paddingHorizontal: 18,
    paddingBottom: 24,
  },
  avatarAnchorRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: -52,
  },
  avatarWrapper: {
    position: 'relative',
  },
  avatarOuter: {
    width: 104,
    height: 104,
    borderRadius: 52,
    padding: 5,
  },
  avatarInner: {
    width: '100%',
    height: '100%',
    borderRadius: 48,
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
    borderRadius: 17,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  readonlyAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 14,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
    gap: 8,
  },
  tagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  saveFooter: {
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
  },
  dangerWrap: {
    marginTop: 22,
    paddingTop: 16,
    borderTopWidth: 1,
  },
  dangerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  dangerCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  imageOverlay: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  imageCloseBtn: {
    position: 'absolute',
    top: 48,
    right: 24,
    padding: 8,
  },
  fullImage: {
    width: '100%',
    height: '75%',
  },
});
