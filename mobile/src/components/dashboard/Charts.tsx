import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import {
  buildAttendanceChartGeometry,
  formatINR,
  type AttendanceTrendPoint,
} from '@schoolchakra/shared';
import { Text } from '@/components/primitives';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

export function AttendanceTrendChart({ data }: { data: AttendanceTrendPoint[] }) {
  const theme = useTheme();
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const geometry = useMemo(() => buildAttendanceChartGeometry(data, 320, 130, 18), [data]);

  if (geometry.points.length === 0) {
    return (
      <View
        style={[
          styles.emptyChart,
          {
            backgroundColor: theme.semantic.surfaceSubtle,
            borderColor: theme.semantic.border,
            borderRadius: theme.radii.lg,
          },
        ]}
      >
        <Text variant="caption" color={theme.semantic.textMuted} weight="semibold">
          No attendance data recorded in the last 7 days.
        </Text>
      </View>
    );
  }

  const activePoint =
    selectedIndex !== null ? (geometry.points[selectedIndex] ?? null) : null;

  return (
    <View>
      {activePoint ? (
        <View
          style={[
            styles.tooltipBanner,
            {
              backgroundColor: theme.blue[50],
              borderColor: theme.blue[200],
              borderRadius: theme.radii.md,
            },
          ]}
        >
          <Text variant="caption" weight="bold" color={theme.blue[700]}>
            {activePoint.date}: {activePoint.rate}%
          </Text>
        </View>
      ) : null}

      <View style={styles.svgContainer}>
        <Svg width="100%" height={140} viewBox="0 0 320 130">
          <Defs>
            <LinearGradient id="attendanceAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={theme.blue[500]} stopOpacity="0.22" />
              <Stop offset="100%" stopColor={theme.blue[500]} stopOpacity="0.0" />
            </LinearGradient>
          </Defs>

          <Line
            x1={geometry.xMin}
            y1={geometry.yMin}
            x2={geometry.xMax}
            y2={geometry.yMin}
            stroke={theme.semantic.border}
            strokeWidth={1}
            strokeDasharray="3 3"
          />
          <Line
            x1={geometry.xMin}
            y1={(geometry.yMin + geometry.yMax) / 2}
            x2={geometry.xMax}
            y2={(geometry.yMin + geometry.yMax) / 2}
            stroke={theme.semantic.border}
            strokeWidth={1}
            strokeDasharray="3 3"
          />
          <Line
            x1={geometry.xMin}
            y1={geometry.yMax}
            x2={geometry.xMax}
            y2={geometry.yMax}
            stroke={theme.semantic.borderStrong}
            strokeWidth={1}
          />

          {geometry.areaPath ? (
            <Path d={geometry.areaPath} fill="url(#attendanceAreaGrad)" />
          ) : null}

          {geometry.linePath ? (
            <Path
              d={geometry.linePath}
              fill="none"
              stroke={theme.blue[500]}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}

          {geometry.points.map((point, idx) => {
            const isSelected = selectedIndex === idx;
            return (
              <G key={`${point.date}-${idx}`}>
                <Circle
                  cx={point.x}
                  cy={point.y}
                  r={14}
                  fill="transparent"
                  onPress={() => setSelectedIndex(isSelected ? null : idx)}
                />
                <Circle
                  cx={point.x}
                  cy={point.y}
                  r={isSelected ? 5.5 : 4}
                  fill={isSelected ? theme.blue[600] : theme.colors.white}
                  stroke={theme.blue[500]}
                  strokeWidth={2}
                  onPress={() => setSelectedIndex(isSelected ? null : idx)}
                />
              </G>
            );
          })}
        </Svg>
      </View>

      <View style={styles.axisRow}>
        {geometry.points.map((point, idx) => (
          <Pressable
            key={`${point.date}-label-${idx}`}
            onPress={() => setSelectedIndex(selectedIndex === idx ? null : idx)}
            hitSlop={6}
          >
            <Text
              variant="caption"
              weight="bold"
              color={selectedIndex === idx ? theme.blue[600] : theme.semantic.textSubtle}
              style={{ fontSize: theme.typography.sizes['2xs'] }}
            >
              {point.shortDate.toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function CollectionTrendChart({
  data,
}: {
  data: { name: string; amount: number }[];
}) {
  const theme = useTheme();
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  if (!data || data.length === 0) return null;

  const maxAmount = Math.max(...data.map((d) => d.amount), 0);
  const width = 76;
  const height = 44;
  const barGap = 4;
  const barWidth = Math.max(8, (width - barGap * (data.length - 1)) / data.length);
  const activeWeek = selectedIdx !== null ? data[selectedIdx] : null;

  return (
    <View style={{ alignItems: 'flex-end' }}>
      {activeWeek ? (
        <View
          style={[
            styles.sparkTooltip,
            {
              backgroundColor: theme.semantic.textPrimary,
              borderRadius: theme.radii.sm,
            },
          ]}
        >
          <Text variant="caption" color={theme.colors.white} style={{ fontSize: theme.typography.sizes['2xs'] }}>
            {activeWeek.name}: {formatINR(activeWeek.amount, { fromPaise: true })}
          </Text>
        </View>
      ) : null}

      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {data.map((week, idx) => {
          const pct = maxAmount > 0 ? Math.max(0.08, week.amount / maxAmount) : 0.08;
          const barHeight = Math.max(4, pct * (height - 4));
          const x = idx * (barWidth + barGap);
          const y = height - barHeight;
          const active = selectedIdx === idx;
          return (
            <Rect
              key={`${week.name}-${idx}`}
              x={x}
              y={y}
              width={barWidth}
              height={barHeight}
              rx={2}
              fill={active ? theme.colors.emerald[700] : theme.colors.emerald[500]}
              onPress={() => setSelectedIdx(active ? null : idx)}
            />
          );
        })}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  emptyChart: {
    padding: spacing[6],
    borderWidth: 1,
    alignItems: 'center',
  },
  tooltipBanner: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing[2.5],
    paddingVertical: spacing[1],
    borderWidth: 1,
    marginBottom: spacing[2],
  },
  svgContainer: {
    width: '100%',
  },
  axisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[1.5],
    marginTop: spacing[1],
  },
  sparkTooltip: {
    paddingHorizontal: spacing[1.5],
    paddingVertical: spacing[0.5],
    marginBottom: spacing[1],
  },
});
