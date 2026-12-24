import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { router, useLocalSearchParams } from 'expo-router';
import type { AuthUser, ClassSummary, Role, UploadFileInput } from '@schoolchakra/shared';
import {
  ArrowLeft,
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
  User,
  X,
} from 'lucide-react-native';
import { Badge, Button, Card, Input, Select, Text } from '@/components/primitives';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';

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

  const [user, setUser] = useState<AuthUser | null>(null);
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [nameInput, setNameInput] = useState('');
  const [contactInput, setContactInput] = useState('');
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
    setContactInput(typeof u.contactDetails === 'string' ? u.contactDetails : '');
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
        contactDetails: contactInput,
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
            onRefresh={() => {
              setRefreshing(true);
              void fetchUserAndClasses();
            }}
            colors={[theme.blue[600]]}
          />
        }
      >
        <Button
          title="Back to Users"
          size="sm"
          variant="secondary"
          leftIcon={<ArrowLeft size={14} color={theme.colors.gray[700]} />}
          onPress={() => router.back()}
          style={{ alignSelf: 'flex-start', marginBottom: 12 }}
        />

        <Card padding={0} style={{ overflow: 'hidden' }}>
          <LinearGradient
            colors={[theme.blue[500], theme.colors.indigo[600]]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.bannerGradient}
          />

          <View style={styles.body}>
            <View style={styles.avatarRow}>
              <View style={styles.avatarWrap}>
                <Pressable
                  onPress={() => {
                    if (previewPicUrl) setShowImageModal(true);
                  }}
                  style={[styles.avatarOuter, { backgroundColor: theme.colors.white }, theme.shadows.md]}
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
                  style={[styles.cameraBtn, { backgroundColor: theme.blue[600], borderColor: theme.colors.white }]}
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
              <Text variant="caption" weight="semibold" color={theme.blue[700]} style={{ marginLeft: 8, flex: 1 }}>
                Admin Mode: You can edit this user&apos;s details inline.
              </Text>
            </View>

            {/* Name & Status */}
            <View style={{ marginTop: 14 }}>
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
                    <Text variant="caption" weight="bold" color={theme.colors.amber[800]} style={{ marginLeft: 4 }}>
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
            <View style={{ marginTop: 20, gap: 10 }}>
              <Text variant="overline" color={theme.colors.gray[500]}>
                Account Details
              </Text>

              <View style={[styles.detailRow, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}>
                <User size={17} color={theme.colors.gray[400]} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text variant="caption" color={theme.colors.gray[500]}>ERP ID (Read-only)</Text>
                  <Text variant="bodySmall" color={theme.colors.gray[600]} weight="semibold">
                    {user.erpId}
                  </Text>
                </View>
              </View>

              {user.school?.name ? (
                <View style={[styles.detailRow, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}>
                  <School size={17} color={theme.colors.gray[400]} />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text variant="caption" color={theme.colors.gray[500]}>School &amp; Code (Read-only)</Text>
                    <Text variant="bodySmall" color={theme.colors.gray[600]} weight="semibold">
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
            <View style={{ marginTop: 20, gap: 10 }}>
              <Text variant="overline" color={theme.colors.gray[500]}>
                Contact &amp; Profile
              </Text>

              <View style={[styles.detailRow, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}>
                <Phone size={17} color={theme.colors.gray[400]} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text variant="caption" color={theme.colors.gray[500]}>Phone / Contact</Text>
                  {editingField === 'contact' ? (
                    <Input
                      value={contactInput}
                      onChangeText={setContactInput}
                      onBlur={() => setEditingField(null)}
                      autoFocus
                      containerStyle={{ marginTop: 4 }}
                    />
                  ) : (
                    <View style={styles.valueRow}>
                      <Text variant="bodySmall" weight="semibold">
                        {contactInput || 'Not provided'}
                      </Text>
                      <Pressable onPress={() => setEditingField('contact')} hitSlop={8}>
                        <Edit2 size={15} color={theme.blue[600]} />
                      </Pressable>
                    </View>
                  )}
                </View>
              </View>

              {roleInput === 'TEACHER' ? (
                <>
                  <View style={[styles.detailRow, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}>
                    <Briefcase size={17} color={theme.colors.gray[400]} />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text variant="caption" color={theme.colors.gray[500]}>Designation</Text>
                      {editingField === 'designation' ? (
                        <Input
                          value={designationInput}
                          onChangeText={setDesignationInput}
                          onBlur={() => setEditingField(null)}
                          autoFocus
                          containerStyle={{ marginTop: 4 }}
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

                  <View style={[styles.detailRow, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100], alignItems: 'flex-start' }]}>
                    <Layers size={17} color={theme.colors.gray[400]} style={{ marginTop: 2 }} />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <View style={styles.valueRow}>
                        <Text variant="caption" color={theme.colors.gray[500]}>Assigned Sections</Text>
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
                        <View style={{ marginTop: 8, gap: 8 }}>
                          {classes.map((cls) => (
                            <View key={cls.id}>
                              <Text variant="caption" weight="bold" color={theme.colors.gray[500]}>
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
                                            : theme.colors.white,
                                          borderColor: selected
                                            ? theme.blue[500]
                                            : theme.colors.gray[200],
                                        },
                                      ]}
                                    >
                                      <Text
                                        variant="caption"
                                        weight="semibold"
                                        color={selected ? theme.blue[700] : theme.colors.gray[600]}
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
                        <Text variant="bodySmall" weight="semibold" style={{ marginTop: 2 }}>
                          None
                        </Text>
                      )}
                    </View>
                  </View>
                </>
              ) : null}

              {roleInput === 'STUDENT' ? (
                <View style={[styles.detailRow, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100], alignItems: 'flex-start' }]}>
                  <BookOpen size={17} color={theme.colors.gray[400]} style={{ marginTop: 2 }} />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <View style={styles.valueRow}>
                      <Text variant="caption" color={theme.colors.gray[500]}>Class &amp; Section</Text>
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
                      <View style={{ gap: 8, marginTop: 8 }}>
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
                      <Text variant="bodySmall" weight="semibold" style={{ marginTop: 2 }}>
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
            <View style={[styles.footerActions, { borderTopColor: theme.colors.gray[100] }]}>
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
          </View>
        </Card>
      </ScrollView>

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
    paddingVertical: 64,
  },
  scrollContent: {
    paddingBottom: 28,
  },
  bannerGradient: {
    height: 108,
    width: '100%',
  },
  body: {
    paddingHorizontal: 18,
    paddingBottom: 24,
  },
  avatarRow: {
    marginTop: -50,
    flexDirection: 'row',
  },
  avatarWrap: {
    position: 'relative',
  },
  avatarOuter: {
    width: 100,
    height: 100,
    borderRadius: 50,
    padding: 5,
  },
  avatarInner: {
    width: '100%',
    height: '100%',
    borderRadius: 46,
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
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 14,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  primaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    borderRadius: 12,
    borderWidth: 1,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
    gap: 8,
  },
  secChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  secChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  footerActions: {
    marginTop: 22,
    paddingTop: 16,
    borderTopWidth: 1,
    gap: 12,
  },
  lifecycleRow: {
    flexDirection: 'row',
    gap: 10,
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
