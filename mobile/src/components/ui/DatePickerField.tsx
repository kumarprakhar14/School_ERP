import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatDateIST, toISTDateParts, toISTDateString } from '@schoolchakra/shared';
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

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

export interface DatePickerFieldProps {
  label?: string;
  required?: boolean;
  value: string; // YYYY-MM-DD
  onChange: (yyyyMmDd: string) => void;
  maxDate?: string; // YYYY-MM-DD
  minDate?: string; // YYYY-MM-DD
  placeholder?: string;
  disabled?: boolean;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function daysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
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
}: DatePickerFieldProps) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);

  const initialParts = useMemo(() => {
    return toISTDateParts(value || toISTDateString()) ?? { year: 2026, month: 1, day: 1 };
  }, [value]);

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

  const gridCells = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(cursorYear, cursorMonth - 1, 1)).getUTCDay();
    const totalDays = daysInMonth(cursorYear, cursorMonth);
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
    for (let d = 1; d <= totalDays; d += 1) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [cursorMonth, cursorYear]);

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
        style={[
          styles.trigger,
          {
            backgroundColor: disabled ? theme.semantic.surfaceMuted : theme.semantic.surface,
            borderColor: theme.semantic.border,
            borderRadius: theme.radii.lg,
          },
        ]}
      >
        <CalendarIcon size={16} color={theme.semantic.textSubtle} />
        <Text
          variant="bodySmall"
          color={value ? theme.semantic.textPrimary : theme.semantic.textSubtle}
          style={{ marginLeft: theme.spacing[2.5], flex: 1 }}
        >
          {value ? `${formatDateIST(value, 'medium')} (${value})` : placeholder}
        </Text>
      </Pressable>

      <Modal visible={open} onClose={() => setOpen(false)} title={label || 'Select Date'} maxWidth={380}>
        <View style={styles.monthBar}>
          <Pressable onPress={prevMonth} style={[styles.navBtn, { borderColor: theme.semantic.border }]}>
            <ChevronLeft size={18} color={theme.semantic.textSecondary} />
          </Pressable>
          <Text variant="body" weight="bold">
            {MONTHS[cursorMonth - 1]} {cursorYear}
          </Text>
          <Pressable onPress={nextMonth} style={[styles.navBtn, { borderColor: theme.semantic.border }]}>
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
          {gridCells.map((day, idx) => {
            if (!day) return <View key={`empty-${idx}`} style={styles.dayCell} />;
            const iso = `${cursorYear}-${pad2(cursorMonth)}-${pad2(day)}`;
            const isDisabled =
              (Boolean(maxDate) && iso > (maxDate ?? '')) ||
              (Boolean(minDate) && iso < (minDate ?? ''));
            const isSelected = iso === value;

            return (
              <Pressable
                key={iso}
                disabled={isDisabled}
                onPress={() => {
                  onChange(iso);
                  setOpen(false);
                }}
                style={[
                  styles.dayCell,
                  styles.dayPressable,
                  isSelected && { backgroundColor: theme.blue[600], borderRadius: theme.radii.md },
                  isDisabled && { opacity: 0.3 },
                ]}
              >
                <Text
                  variant="bodySmall"
                  weight={isSelected ? 'bold' : 'medium'}
                  color={isSelected ? theme.colors.white : theme.semantic.textPrimary}
                >
                  {day}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.modalFooter}>
          <Button
            title="Today"
            size="sm"
            variant="outline"
            onPress={() => {
              const today = toISTDateString();
              if ((!maxDate || today <= maxDate) && (!minDate || today >= minDate)) {
                onChange(today);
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
    justifyContent: 'space-between',
    alignItems: 'center',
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
    marginVertical: spacing[0.5],
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing[3.5],
  },
});
