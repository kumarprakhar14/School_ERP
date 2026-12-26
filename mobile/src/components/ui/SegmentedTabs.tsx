import React from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { Text } from '@/components/primitives';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

export interface SegmentedTabItem<T extends string = string> {
  value: T;
  label: string;
  icon?: LucideIcon;
  count?: number;
}

export interface SegmentedTabsProps<T extends string = string> {
  tabs: SegmentedTabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  fullWidth?: boolean;
  style?: ViewStyle;
}

/**
 * Tactile segmented tab switcher mirroring frontend/src/components/ui/SegmentedTabs.jsx.
 */
export function SegmentedTabs<T extends string = string>({
  tabs,
  value,
  onChange,
  fullWidth = false,
  style,
}: SegmentedTabsProps<T>) {
  const theme = useTheme();

  const pills = tabs.map((tab) => {
    const isActive = tab.value === value;
    const Icon = tab.icon;
    return (
      <Pressable
        key={tab.value}
        accessibilityRole="tab"
        accessibilityState={{ selected: isActive }}
        onPress={() => onChange(tab.value)}
        style={[
          styles.tab,
          fullWidth && { flex: 1 },
          {
            borderRadius: theme.radii.md,
            paddingHorizontal: theme.spacing[3.5],
            paddingVertical: theme.spacing[1.5],
            gap: theme.spacing[2],
            backgroundColor: isActive ? theme.semantic.surface : theme.colors.transparent,
          },
          isActive ? theme.shadows.surface : null,
        ]}
      >
        {Icon ? (
          <Icon
            size={15}
            color={isActive ? theme.blue[600] : theme.semantic.textMuted}
          />
        ) : null}
        <Text
          variant="caption"
          weight="semibold"
          color={isActive ? theme.semantic.textPrimary : theme.semantic.textMuted}
          numberOfLines={1}
        >
          {tab.label}
        </Text>
        {typeof tab.count === 'number' ? (
          <View
            style={[
              styles.countBadge,
              {
                borderRadius: theme.radii.full,
                paddingHorizontal: theme.spacing[1.5],
                backgroundColor: isActive ? theme.blue[50] : theme.semantic.surface,
              },
            ]}
          >
            <Text
              variant="overline"
              tabularNums
              color={isActive ? theme.blue[700] : theme.semantic.textMuted}
            >
              {tab.count}
            </Text>
          </View>
        ) : null}
      </Pressable>
    );
  });

  if (fullWidth) {
    return (
      <View
        accessibilityRole="tablist"
        style={[
          styles.track,
          {
            backgroundColor: theme.semantic.surfaceMuted,
            borderColor: theme.semantic.border,
            borderRadius: theme.radii.lg,
            padding: theme.spacing[1],
            gap: theme.spacing[1],
          },
          style,
        ]}
      >
        {pills}
      </View>
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[{ alignSelf: 'flex-start' }, style]}
      contentContainerStyle={[
        styles.track,
        {
          backgroundColor: theme.semantic.surfaceMuted,
          borderColor: theme.semantic.border,
          borderRadius: theme.radii.lg,
          padding: theme.spacing[1],
          gap: theme.spacing[1],
        },
      ]}
    >
      {pills}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadge: {
    paddingVertical: spacing[0.5],
  },
});
