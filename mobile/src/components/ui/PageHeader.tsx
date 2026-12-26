import React from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { Text } from '@/components/primitives';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  backTo?: string | -1;
  onBack?: () => void;
  backLabel?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  style?: ViewStyle;
}

/**
 * Standardized editorial page header mirroring frontend/src/components/ui/PageHeader.jsx.
 */
export function PageHeader({
  title,
  subtitle,
  backTo,
  onBack,
  backLabel = 'Back',
  badge,
  actions,
  style,
}: PageHeaderProps) {
  const theme = useTheme();
  const hasBack = backTo !== undefined || onBack !== undefined;

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (backTo === -1) {
      router.back();
    } else if (typeof backTo === 'string') {
      router.push(backTo as never);
    }
  };

  return (
    <View style={[styles.container, style]}>
      <View style={styles.topRow}>
        <View style={styles.leftCol}>
          {hasBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={backLabel}
              onPress={handleBack}
              hitSlop={8}
              style={({ pressed }) => [
                styles.backBtn,
                { marginBottom: theme.spacing[2] },
                pressed && { opacity: 0.7 },
              ]}
            >
              <ArrowLeft size={14} color={theme.semantic.textMuted} />
              <Text variant="caption" weight="semibold" color={theme.semantic.textMuted}>
                {backLabel}
              </Text>
            </Pressable>
          ) : null}

          <View style={styles.titleRow}>
            <Text variant="h2" style={{ flexShrink: 1 }}>
              {title}
            </Text>
            {badge}
          </View>

          {subtitle ? (
            <Text
              variant="bodySmall"
              color={theme.semantic.textMuted}
              style={{ marginTop: theme.spacing[1.5] }}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        {actions ? <View style={styles.actionsWrap}>{actions}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing[0],
  },
  topRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing[4],
  },
  leftCol: {
    flex: 1,
    minWidth: 200,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing[1.5],
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing[3],
  },
  actionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing[2.5],
  },
});
