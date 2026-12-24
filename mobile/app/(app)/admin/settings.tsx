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
  normalizeHexColor,
  type UploadFileInput,
} from '@schoolchakra/shared';
import { Save, Settings as SettingsIcon, Trash2, Upload } from 'lucide-react-native';
import { Button, Card, Input, Text } from '@/components/primitives';
import { apis } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';

const THEME_PRESETS = [
  '#3b82f6',
  '#10b981',
  '#dc2626',
  '#4f46e5',
  '#d97706',
  '#0f766e',
  '#7c3aed',
] as const;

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
            <Text variant="caption" color={theme.colors.gray[500]}>
              Update your school&apos;s branding and UPI details
            </Text>
          </View>
        </View>

        <Card>
          <View style={{ gap: 18 }}>
            <View>
              <Input label="School Name" value={schoolName} editable={false} />
              <Text variant="caption" color={theme.colors.amber[700]} style={{ marginTop: 4 }}>
                Please contact super admin to update your school&apos;s name.
              </Text>
            </View>

            {/* Theme Color */}
            <View>
              <Text variant="label" style={{ marginBottom: 8 }}>Theme Color</Text>
              <View style={styles.presetsRow}>
                {THEME_PRESETS.map((hex) => {
                  const selected =
                    normalizeHexColor(themeColor).toLowerCase() === hex.toLowerCase();
                  return (
                    <Pressable
                      key={hex}
                      onPress={() => setThemeColor(hex)}
                      style={[
                        styles.colorSwatch,
                        { backgroundColor: hex },
                        selected && {
                          borderColor: theme.colors.gray[900],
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
                    { backgroundColor: normalizeHexColor(themeColor), borderColor: theme.colors.gray[200] },
                  ]}
                />
                <Input
                  value={themeColor}
                  onChangeText={setThemeColor}
                  placeholder="#3b82f6"
                  autoCapitalize="none"
                  containerStyle={{ flex: 1 }}
                />
              </View>
            </View>

            {/* School Logo */}
            <View>
              <Text variant="label" style={{ marginBottom: 8 }}>School Logo</Text>
              <View style={styles.logoRow}>
                <Pressable
                  onPress={handlePickLogo}
                  style={[
                    styles.logoBox,
                    { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[300] },
                  ]}
                >
                  {logoUrl ? (
                    <Image source={{ uri: logoUrl }} style={styles.logoImg} resizeMode="contain" />
                  ) : (
                    <Upload size={26} color={theme.colors.gray[400]} />
                  )}
                </Pressable>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text variant="caption" color={theme.colors.gray[600]}>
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

            <View style={[styles.upiBlock, { borderTopColor: theme.colors.gray[100] }]}>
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
    paddingVertical: 64,
  },
  scrollContent: {
    paddingBottom: 28,
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 10,
  },
  colorSwatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.08)',
  },
  hexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  hexPreview: {
    width: 42,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  logoBox: {
    width: 84,
    height: 84,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: 6,
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  logoActions: {
    flexDirection: 'row',
    gap: 8,
  },
  upiBlock: {
    paddingTop: 14,
    borderTopWidth: 1,
    gap: 14,
  },
});
