import React from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { Text } from '@/components/primitives';
import { useTheme } from '@/theme/ThemeProvider';

export interface FoldToggleProps {
  isExpanded: boolean;
  onToggle: () => void;
  totalCount: number;
  visibleCount: number;
  noun?: string;
  hasMore?: boolean;
  style?: ViewStyle;
}

/**
 * Reusable fold/unfold footer button for bounded lists,
 * mirroring frontend/src/components/ui/FoldToggle.jsx.
 */
export function FoldToggle({
  isExpanded,
  onToggle,
  totalCount,
  visibleCount,
  noun = 'items',
  hasMore = false,
  style,
}: FoldToggleProps) {
  const theme = useTheme();

  if (!hasMore && (!totalCount || totalCount <= visibleCount)) {
    return null;
  }

  const hiddenCount = Math.max(0, totalCount - visibleCount);

  return (
    <View
      style={[
        styles.wrapper,
        {
          marginTop: theme.spacing[3],
          paddingTop: theme.spacing[3],
          borderTopColor: theme.semantic.border,
        },
        style,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: isExpanded }}
        onPress={onToggle}
        style={({ pressed }) => [
          styles.button,
          {
            backgroundColor: theme.blue[50],
            borderColor: theme.blue[200],
            borderRadius: theme.radii.lg,
            paddingHorizontal: theme.spacing[3.5],
            paddingVertical: theme.spacing[1.5],
            gap: theme.spacing[1.5],
          },
          pressed && { opacity: 0.85 },
        ]}
      >
        {isExpanded ? (
          <>
            <Text variant="caption" weight="semibold" color={theme.blue[700]}>
              Show fewer {noun}
            </Text>
            <ChevronUp size={14} color={theme.blue[700]} />
          </>
        ) : hasMore ? (
          <>
            <Text variant="caption" weight="semibold" color={theme.blue[700]}>
              Show all {totalCount}+ {noun}
              {hiddenCount > 0 ? ` (+${hiddenCount} loaded)` : ''}
            </Text>
            <ChevronDown size={14} color={theme.blue[700]} />
          </>
        ) : (
          <>
            <Text variant="caption" weight="semibold" color={theme.blue[700]}>
              Show all {totalCount} {noun} (+{hiddenCount})
            </Text>
            <ChevronDown size={14} color={theme.blue[700]} />
          </>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderTopWidth: 1,
    alignItems: 'center',
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
