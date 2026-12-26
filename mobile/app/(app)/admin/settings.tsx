import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  DEFAULT_SCHOOL_THEME_COLOR,
  THEME_COLOR_PRESETS,
  normalizeHexColor,
  type UploadFileInput,
} from '@schoolchakra/shared';
import { Save, Settings as SettingsIcon, Trash2, Upload } from 'lucide-react-native';
import { Button, Card, Input, Text } from '@/components/primitives';
import { apis } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { overlays, radii, spacing } from '@/theme/tokens';

interface SchoolSettingsResponseShape {
  name?: string;
  themeColor?: string;
  description?: string;
  logoUrl?: string;
  merchantName?: string;
  upiId?: string;
  settings?: {
    themeColor?: string;
    description?: string;
    logoUrl?: string;
    merchantName?: string;
    upiId?: string;
  } | null;
}

export default function SchoolSettingsScreen() {
  const theme = useTheme();
  const fetchProfile = useAuthStore((s) => s.fetchProfile);

  const [schoolName, setSchoolName] = useState('');
  const [themeColor, setThemeColor] = useState<string>(DEFAULT_SCHOOL_THEME_COLOR);
  const [description, setDescription] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [merchantName, setMerchantName] = useState('');
  const [upiId, setUpiId] = useState('');
  const [logoFile, setLogoFile] = useState<UploadFileInput | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = (await apis.schools.getSettings()) as SchoolSettingsResponseShape;
        if (!active) return;
        const inner = res.settings ?? res;
        setSchoolName(res.name || '');
        setThemeColor(inner?.themeColor || DEFAULT_SCHOOL_THEME_COLOR);
        setDescription(inner?.description || '');
        setLogoUrl(inner?.logoUrl || '');
        setMerchantName(inner?.merchantName || '');
        setUpiId(inner?.upiId || '');
      } catch {
        if (active) triggerToast('Failed to load school settings', 'error');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handlePickLogo = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.9,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      if (asset.fileSize && asset.fileSize > 2 * 1024 * 1024) {
        triggerToast('Image size should be less than 2MB', 'error');
        return;
      }
      setLogoFile({
        uri: asset.uri,
        name: asset.fileName || 'school-logo.png',
        type: asset.mimeType || 'image/png',
      });
      setLogoUrl(asset.uri);
    } catch {
      triggerToast('Could not open image library', 'error');
    }
  };

  const handleSave = async () => {
    const normalizedColor = normalizeHexColor(themeColor);
    setSaving(true);
    try {
      await apis.schools.updateSettings({
        themeColor: normalizedColor,
        description,
        merchantName,
        upiId,
        ...(logoFile ? { logo: logoFile } : { logoUrl }),
      });
      theme.setThemeColor(normalizedColor);
      triggerToast('Settings saved successfully!', 'success');
      await fetchProfile();
    } catch {
      triggerToast('Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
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
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.headerRow}>
          <View style={[styles.headerIcon, { backgroundColor: theme.blue[100], borderColor: theme.blue[200] }]}>
            <SettingsIcon size={20} color={theme.blue[600]} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="h2">School Settings</Text>
            <Text variant="caption" color={theme.semantic.textMuted}>
              Update your school&apos;s branding and UPI details
            </Text>
          </View>
        </View>

        <Card>
          <View style={{ gap: theme.spacing[4.5] }}>
            <View>
              <Input label="School Name" value={schoolName} editable={false} />
              <Text variant="caption" color={theme.colors.amber[700]} style={{ marginTop: theme.spacing[1] }}>
                Please contact super admin to update your school&apos;s name.
              </Text>
            </View>

            {/* Theme Color */}
            <View>
              <Text variant="label" style={{ marginBottom: theme.spacing[2] }}>Theme Color</Text>
              <View style={styles.presetsRow}>
                {THEME_COLOR_PRESETS.map((preset) => {
                  const hex = preset.value;
                  const selected =
                    normalizeHexColor(themeColor).toLowerCase() === hex.toLowerCase();
                  return (
                    <Pressable
                      key={hex}
                      accessibilityLabel={preset.name}
                      onPress={() => setThemeColor(hex)}
                      style={[
                        styles.colorSwatch,
                        { backgroundColor: hex },
                        selected && {
                          borderColor: theme.semantic.textPrimary,
                          borderWidth: 3,
                        },
                      ]}
                    />
                  );
                })}
              </View>
              <View style={styles.hexRow}>
                <View
                  style={[
                    styles.hexPreview,
                    { backgroundColor: normalizeHexColor(themeColor), borderColor: theme.semantic.border },
                  ]}
                />
                <Input
                  value={themeColor}
                  onChangeText={setThemeColor}
                  placeholder={DEFAULT_SCHOOL_THEME_COLOR}
                  autoCapitalize="none"
                  containerStyle={{ flex: 1 }}
                />
              </View>
            </View>

            {/* School Logo */}
            <View>
              <Text variant="label" style={{ marginBottom: theme.spacing[2] }}>School Logo</Text>
              <View style={styles.logoRow}>
                <Pressable
                  onPress={handlePickLogo}
                  style={[
                    styles.logoBox,
                    { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.borderStrong },
                  ]}
                >
                  {logoUrl ? (
                    <Image source={{ uri: logoUrl }} style={styles.logoImg} resizeMode="contain" />
                  ) : (
                    <Upload size={26} color={theme.semantic.textSubtle} />
                  )}
                </Pressable>
                <View style={{ flex: 1, gap: theme.spacing[1.5] }}>
                  <Text variant="caption" color={theme.semantic.textSecondary}>
                    Upload a high-resolution logo (256x256px, max 2MB PNG/JPG).
                  </Text>
                  <View style={styles.logoActions}>
                    <Button
                      title="Choose Logo"
                      size="sm"
                      variant="outline"
                      onPress={handlePickLogo}
                    />
                    {logoUrl ? (
                      <Button
                        title="Remove"
                        size="sm"
                        variant="danger"
                        leftIcon={<Trash2 size={13} color={theme.colors.white} />}
                        onPress={() => {
                          setLogoUrl('');
                          setLogoFile(null);
                        }}
                      />
                    ) : null}
                  </View>
                </View>
              </View>
            </View>

            <Input
              label="School Description"
              placeholder="A brief description of your school..."
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              style={{ minHeight: 88, textAlignVertical: 'top' }}
            />

            <View style={[styles.upiBlock, { borderTopColor: theme.semantic.borderSubtle }]}>
              <Input
                label="Merchant Name (UPI)"
                placeholder="e.g., ABC Public School"
                value={merchantName}
                onChangeText={setMerchantName}
              />
              <Input
                label="School UPI ID"
                placeholder="e.g., abcschool@okaxis"
                value={upiId}
                onChangeText={setUpiId}
                autoCapitalize="none"
              />
            </View>

            <Button
              title={saving ? 'Saving...' : 'Save Changes'}
              variant="gradient"
              loading={saving}
              disabled={saving}
              leftIcon={<Save size={16} color={theme.colors.white} />}
              onPress={handleSave}
              fullWidth
            />
          </View>
        </Card>
      </ScrollView>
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
    paddingBottom: spacing[7],
    gap: spacing[4],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
  },
  headerIcon: {
    width: spacing[10],
    height: spacing[10],
    borderRadius: radii.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2.5],
    marginBottom: spacing[2.5],
  },
  colorSwatch: {
    width: spacing[8],
    height: spacing[8],
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: overlays.borderTranslucent,
  },
  hexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2.5],
  },
  hexPreview: {
    width: spacing[10],
    height: spacing[10],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3.5],
  },
  logoBox: {
    width: 84,
    height: 84,
    borderRadius: radii.xl,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: spacing[1.5],
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  logoActions: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  upiBlock: {
    paddingTop: spacing[3.5],
    borderTopWidth: 1,
    gap: spacing[3.5],
  },
});
