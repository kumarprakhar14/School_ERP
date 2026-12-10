import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { DEFAULT_SCHOOL_THEME_COLOR, type ThemeShade } from '@schoolchakra/shared';
import { Palette, RotateCcw } from 'lucide-react-native';
import { Badge, Button, Card, Text } from '@/components/primitives';
import { ROLE_NAV_ITEMS } from '@/components/shell/NavConfig';
import { useAuthStore } from '@/lib/auth';
import { useTheme } from '@/theme/ThemeProvider';

const SHADE_KEYS: ThemeShade[] = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

const SAMPLE_SCHOOL_THEMES = [
  { label: 'Default Blue', color: '#3b82f6' },
  { label: 'Emerald', color: '#10b981' },
  { label: 'Crimson', color: '#dc2626' },
  { label: 'Indigo', color: '#4f46e5' },
  { label: 'Amber', color: '#d97706' },
];

export default function DashboardHomeScreen() {
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);

  if (!user) return null;

  const schoolDefaultColor = user.schoolSettings?.themeColor || DEFAULT_SCHOOL_THEME_COLOR;
  const navItems = ROLE_NAV_ITEMS[user.role] ?? [];

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* Welcome / Identity Card */}
      <Card accentLeft style={{ marginBottom: theme.spacing[4] }}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text variant="caption" color={theme.blue[700]} weight="semibold">
              {user.schoolName || 'SchoolChakra Platform'}
              {user.schoolCode ? ` · Code ${user.schoolCode}` : ''}
            </Text>
            <Text variant="h2" style={{ marginTop: 2 }}>
              Welcome, {user.name}
            </Text>
            <Text variant="bodySmall" style={{ marginTop: 4 }}>
              ERP ID: {user.erpId}
            </Text>
          </View>
          <Badge label={user.role} variant="brand" />
        </View>
      </Card>

      {/* Per-School Theme Live Inspector (Phase 1 Parity Verification) */}
      <Card style={{ marginBottom: theme.spacing[4] }}>
        <View style={styles.sectionTitleRow}>
          <Palette size={18} color={theme.blue[600]} />
          <Text variant="h3" style={{ marginLeft: 8, flex: 1 }}>
            School Theme Palette
          </Text>
          <Badge label={theme.themeColor.toUpperCase()} variant="brand" />
        </View>

        <Text variant="caption" style={{ marginTop: 6, marginBottom: theme.spacing[3] }}>
          Computed dynamically via computeSchoolThemeVars (blue-50..950). Switch presets below to
          preview live theme propagation across primitives and the app shell:
        </Text>

        <View style={styles.swatchRow}>
          {SHADE_KEYS.map((shade) => (
            <View key={shade} style={styles.swatchCell}>
              <View
                style={[
                  styles.swatchBox,
                  {
                    backgroundColor: theme.blue[shade],
                    borderColor: theme.colors.gray[200],
                  },
                ]}
              />
              <Text variant="caption" style={{ fontSize: 10, marginTop: 3 }}>
                {shade}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.presetRow}>
          {SAMPLE_SCHOOL_THEMES.map((preset) => {
            const active = theme.themeColor.toLowerCase() === preset.color.toLowerCase();
            return (
              <Pressable
                key={preset.color}
                onPress={() => theme.setThemeColor(preset.color)}
                style={[
                  styles.presetChip,
                  {
                    borderColor: active ? theme.blue[600] : theme.colors.gray[200],
                    backgroundColor: active ? theme.blue[50] : theme.colors.white,
                    borderRadius: theme.radii.full,
                  },
                ]}
              >
                <View style={[styles.presetDot, { backgroundColor: preset.color }]} />
                <Text
                  variant="caption"
                  weight={active ? 'bold' : 'medium'}
                  color={active ? theme.blue[700] : theme.colors.gray[700]}
                >
                  {preset.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ marginTop: theme.spacing[3], flexDirection: 'row', justifyContent: 'flex-end' }}>
          <Button
            title="Reset to School Theme"
            variant="outline"
            size="sm"
            onPress={() => theme.setThemeColor(schoolDefaultColor)}
            leftIcon={<RotateCcw size={14} color={theme.blue[700]} />}
          />
        </View>
      </Card>

      {/* Role Modules Quick Grid */}
      <Text variant="label" style={{ marginBottom: theme.spacing[2.5] }}>
        Modules for {user.role}
      </Text>
      <View style={styles.moduleGrid}>
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Card
              key={item.path}
              padding={4}
              onPress={() => router.push(item.path as never)}
              style={styles.moduleCard}
            >
              <View
                style={[
                  styles.moduleIcon,
                  { backgroundColor: theme.blue[50], borderRadius: theme.radii.lg },
                ]}
              >
                <Icon size={20} color={theme.blue[600]} />
              </View>
              <Text variant="label" numberOfLines={1} style={{ marginTop: 10 }}>
                {item.label}
              </Text>
              <Text variant="caption" numberOfLines={1}>
                {item.path === '/' ? 'Home' : 'Phase 3–5'}
              </Text>
            </Card>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 14,
  },
  swatchCell: {
    alignItems: 'center',
    width: 38,
  },
  swatchBox: {
    width: 34,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    gap: 6,
  },
  presetDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  moduleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  moduleCard: {
    width: '48%',
    minWidth: 150,
  },
  moduleIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
