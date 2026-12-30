import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  buildMonthGrid,
  formatDateIST,
  toISTDateParts,
  toISTDateString,
  type CalendarDayStatus,
} from '@schoolchakra/shared';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Button, Modal, Text } from '@/components/primitives';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, spacing } from '@/theme/tokens';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

// Monday-first: matches the SchoolChakra school week convention
// (Mon-Sat working, Sun holiday by default) and the web DatePicker/CalendarGrid.
const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const;

export interface DatePickerFieldProps {
  label?: string;
  required?: boolean;
  value: string; // YYYY-MM-DD
  onChange: (yyyyMmDd: string) => void;
  maxDate?: string; // YYYY-MM-DD
  minDate?: string; // YYYY-MM-DD
  placeholder?: string;
  disabled?: boolean;
  /** Show a Clear action in the footer (for optional dates). */
  clearable?: boolean;
  /**
   * Optional per-day status provider for academic-calendar awareness:
   * returns 'HOLIDAY' | 'VACATION' | 'WORKING' (override) or null/undefined
   * for default days. Tints the day cell like the web DatePicker.
   */
  statusForDate?: (ymd: string) => CalendarDayStatus | null | undefined;
}

export function DatePickerField({
  label,
  required = false,
  value,
  onChange,
  maxDate,
  minDate,
  placeholder = 'Select date',
  disabled = false,
  clearable = false,
  statusForDate,
}: DatePickerFieldProps) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);

  const todayIST = useMemo(() => toISTDateString(), []);

  const initialParts = useMemo(() => {
    return toISTDateParts(value || todayIST) ?? { year: 2026, month: 1, day: 1 };
  }, [value, todayIST]);

  const [cursorYear, setCursorYear] = useState(initialParts.year);
  const [cursorMonth, setCursorMonth] = useState(initialParts.month);

  const handleOpen = () => {
    if (disabled) return;
    setCursorYear(initialParts.year);
    setCursorMonth(initialParts.month);
    setOpen(true);
  };

  const prevMonth = () => {
    if (cursorMonth === 1) {
      setCursorMonth(12);
      setCursorYear((y) => y - 1);
    } else {
      setCursorMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (cursorMonth === 12) {
      setCursorMonth(1);
      setCursorYear((y) => y + 1);
    } else {
      setCursorMonth((m) => m + 1);
    }
  };

  // Monday-first grid including neighbour-month padding cells.
  const gridCells = useMemo(
    () => buildMonthGrid(cursorYear, cursorMonth),
    [cursorYear, cursorMonth]
  );

  const statusTint = (status: CalendarDayStatus) => {
    switch (status) {
      case 'HOLIDAY':
        return { bg: theme.colors.red[50], text: theme.colors.red[700], dot: theme.colors.red[500] };
      case 'VACATION':
        return { bg: theme.blue[50], text: theme.blue[800], dot: theme.blue[500] };
      case 'WORKING':
      default:
        return { bg: theme.colors.emerald[50], text: theme.colors.emerald[800], dot: theme.colors.emerald[500] };
    }
  };

  return (
    <View>
      {label ? (
        <Text variant="label" style={{ marginBottom: theme.spacing[1.5] }}>
          {label}
          {required ? (
            <Text variant="label" color={theme.colors.red[600]}>
              {' '}
              *
            </Text>
          ) : null}
        </Text>
      ) : null}

      <Pressable
        onPress={handleOpen}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label || placeholder}
        style={[
          styles.trigger,
          {
            backgroundColor: disabled ? theme.semantic.surfaceMuted : theme.semantic.surface,
            borderColor: theme.semantic.border,
            borderRadius: theme.radii.lg,
          },
          disabled && { opacity: 0.6 },
        ]}
      >
        <CalendarIcon size={16} color={theme.semantic.textSubtle} />
        <Text
          variant="bodySmall"
          tabularNums
          color={value ? theme.semantic.textPrimary : theme.semantic.textSubtle}
          style={{ marginLeft: theme.spacing[2.5], flex: 1 }}
        >
          {value ? formatDateIST(value, 'medium') : placeholder}
        </Text>
      </Pressable>

      <Modal visible={open} onClose={() => setOpen(false)} title={label || 'Select Date'} maxWidth={380}>
        <View style={styles.monthBar}>
          <Pressable
            onPress={prevMonth}
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            style={[styles.navBtn, { borderColor: theme.semantic.border }]}
          >
            <ChevronLeft size={18} color={theme.semantic.textSecondary} />
          </Pressable>
          <Text variant="body" weight="bold">
            {MONTHS[cursorMonth - 1]} {cursorYear}
          </Text>
          <Pressable
            onPress={nextMonth}
            accessibilityRole="button"
            accessibilityLabel="Next month"
            style={[styles.navBtn, { borderColor: theme.semantic.border }]}
          >
            <ChevronRight size={18} color={theme.semantic.textSecondary} />
          </Pressable>
        </View>

        <View style={styles.weekdayRow}>
          {WEEKDAYS.map((wd) => (
            <View key={wd} style={styles.dayCell}>
              <Text variant="caption" weight="bold" color={theme.semantic.textSubtle}>
                {wd}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.daysGrid}>
          {gridCells.map((cell) => {
            const isDisabled =
              (Boolean(maxDate) && cell.ymd > (maxDate ?? '')) ||
              (Boolean(minDate) && cell.ymd < (minDate ?? ''));
            const isSelected = cell.ymd === value;
            const isToday = cell.ymd === todayIST;
            const status = statusForDate?.(cell.ymd) ?? null;

            const cellBackground = isSelected
              ? theme.blue[600]
              : status
                ? statusTint(status).bg
                : undefined;
            const cellText = isSelected
              ? theme.colors.white
              : status
                ? statusTint(status).text
                : isToday
                  ? theme.blue[700]
                  : theme.semantic.textPrimary;

            return (
              <Pressable
                key={cell.ymd}
                disabled={isDisabled}
                accessibilityRole="button"
                accessibilityLabel={formatDateIST(cell.ymd, 'medium')}
                accessibilityState={{ selected: isSelected }}
                onPress={() => {
                  onChange(cell.ymd);
                  setOpen(false);
                }}
                style={[
                  styles.dayCell,
                  styles.dayPressable,
                  { borderRadius: theme.radii.md },
                  cellBackground ? { backgroundColor: cellBackground } : null,
                  isDisabled && { opacity: 0.3 },
                  !cell.inMonth && !isSelected ? { opacity: isDisabled ? 0.2 : 0.4 } : null,
                ]}
              >
                <Text
                  variant="bodySmall"
                  tabularNums
                  weight={isSelected || isToday ? 'bold' : 'medium'}
                  color={cellText}
                >
                  {cell.day}
                </Text>
                {status && !isSelected ? (
                  <View
                    style={[
                      styles.statusDot,
                      { backgroundColor: statusTint(status).dot },
                    ]}
                  />
                ) : null}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.modalFooter}>
          {clearable && value ? (
            <Button
              title="Clear"
              size="sm"
              variant="secondary"
              onPress={() => {
                onChange('');
                setOpen(false);
              }}
            />
          ) : null}
          <Button
            title="Today"
            size="sm"
            variant="outline"
            onPress={() => {
              if ((!maxDate || todayIST <= maxDate) && (!minDate || todayIST >= minDate)) {
                onChange(todayIST);
                setOpen(false);
              }
            }}
          />
          <Button title="Close" size="sm" variant="secondary" onPress={() => setOpen(false)} />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: spacing[3.5],
    minHeight: 46,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing[3.5],
  },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayRow: {
    flexDirection: 'row',
    marginBottom: spacing[1.5],
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.285%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayPressable: {
    marginBottom: spacing[0.5],
  },
  statusDot: {
    position: 'absolute',
    bottom: 4,
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing[2],
    marginTop: spacing[3.5],
  },
});