import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, View, type DimensionValue, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, screenLayout, spacing } from '@/theme/tokens';

export interface SkeletonProps {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
}

/**
 * Layout-matched loading skeletons mirroring frontend/src/components/ui/Skeleton.jsx.
 */
export function Skeleton({
  width = '100%',
  height = 16,
  borderRadius = radii.md,
  style,
}: SkeletonProps) {
  const theme = useTheme();
  const [pulse] = useState(() => new Animated.Value(0.5));

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 750,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.45,
          duration: 750,
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: theme.semantic.surfaceMuted,
          opacity: pulse,
        },
        style,
      ]}
    />
  );
}

export function DashboardSkeleton() {
  const theme = useTheme();

  return (
    <View style={screenLayout.scrollContent}>
      <View
        style={[
          styles.card,
          {
            backgroundColor: theme.semantic.surface,
            borderColor: theme.semantic.border,
            borderRadius: theme.radii.xl,
            padding: theme.spacing[5],
          },
        ]}
      >
        <Skeleton width="65%" height={24} />
        <Skeleton width="48%" height={14} style={{ marginTop: theme.spacing[2.5] }} />
        <Skeleton width="40%" height={12} style={{ marginTop: theme.spacing[4] }} />
      </View>

      <View style={styles.kpiRow}>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={[
              styles.kpiCard,
              {
                backgroundColor: theme.semantic.surface,
                borderColor: theme.semantic.border,
                borderRadius: theme.radii.xl,
                padding: theme.spacing[4],
              },
            ]}
          >
            <Skeleton width="55%" height={12} />
            <Skeleton width="65%" height={26} style={{ marginTop: theme.spacing[3] }} />
            <Skeleton width="75%" height={11} style={{ marginTop: theme.spacing[2] }} />
          </View>
        ))}
      </View>

      <View
        style={[
          styles.card,
          {
            backgroundColor: theme.semantic.surface,
            borderColor: theme.semantic.border,
            borderRadius: theme.radii.xl,
            padding: theme.spacing[5],
          },
        ]}
      >
        <Skeleton width="45%" height={18} />
        <Skeleton height={130} borderRadius={theme.radii.lg} style={{ marginTop: theme.spacing[3.5] }} />
      </View>
    </View>
  );
}

export function TableSkeleton({ rows = 5, columns = 3 }: { rows?: number; columns?: number }) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.tableWrap,
        {
          backgroundColor: theme.semantic.surface,
          borderColor: theme.semantic.border,
          borderRadius: theme.radii.xl,
        },
      ]}
    >
      <View
        style={[
          styles.tableHeader,
          {
            backgroundColor: theme.semantic.surfaceSubtle,
            borderBottomColor: theme.semantic.border,
          },
        ]}
      >
        {Array.from({ length: columns }).map((_, i) => (
          <Skeleton key={i} width={`${Math.floor(85 / columns)}%`} height={12} />
        ))}
      </View>
      {Array.from({ length: rows }).map((_, r) => (
        <View
          key={r}
          style={[
            styles.tableRow,
            r > 0 && { borderTopWidth: 1, borderTopColor: theme.semantic.borderSubtle },
          ]}
        >
          {Array.from({ length: columns }).map((_, c) => (
            <Skeleton
              key={c}
              width={c === 0 ? '40%' : `${Math.floor(45 / Math.max(1, columns - 1))}%`}
              height={14}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

export function CardGridSkeleton({ count = 4 }: { count?: number }) {
  const theme = useTheme();

  return (
    <View style={{ gap: theme.spacing[4] }}>
      {Array.from({ length: count }).map((_, i) => (
        <View
          key={i}
          style={[
            styles.card,
            {
              backgroundColor: theme.semantic.surface,
              borderColor: theme.semantic.border,
              borderRadius: theme.radii.xl,
              padding: theme.spacing[5],
              gap: theme.spacing[3],
            },
          ]}
        >
          <View style={styles.rowBetween}>
            <Skeleton width={40} height={40} borderRadius={theme.radii.lg} />
            <Skeleton width={68} height={22} borderRadius={theme.radii.full} />
          </View>
          <Skeleton width="72%" height={18} />
          <Skeleton width="92%" height={14} />
          <View
            style={[
              styles.rowBetween,
              {
                paddingTop: theme.spacing[3],
                borderTopWidth: 1,
                borderTopColor: theme.semantic.borderSubtle,
              },
            ]}
          >
            <Skeleton width="28%" height={12} />
            <Skeleton width="32%" height={12} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
  kpiRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
  },
  kpiCard: {
    flexBasis: '47%',
    flexGrow: 1,
    minWidth: 130,
    borderWidth: 1,
  },
  tableWrap: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderBottomWidth: 1,
  },
  tableRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[4],
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
