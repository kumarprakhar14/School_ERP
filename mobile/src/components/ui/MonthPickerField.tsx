import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { toISTDateParts } from '@schoolchakra/shared';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Button, Modal, Text } from '@/components/primitives';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, spacing } from '@/theme/tokens';

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

const MONTHS_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

export interface MonthPickerFieldProps {
  label?: string;
  /** 'YYYY-MM' or '' when nothing is selected. */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Show a Clear action in the footer (returns to ''). */
  clearable?: boolean;
  /** Inclusive 'YYYY-MM' bounds; months outside are disabled. */
  min?: string;
  max?: string;
}

/**
 * Month picker mirroring frontend/src/components/ui/MonthPicker.jsx:
 * trigger + modal with a year stepper and a 3x4 month grid. Replaces
 * hand-rolled month <Select> option lists (which were often year-locked).
 */
export function MonthPickerField({
  label,
  value,
  onChange,
  placeholder = 'Select month',
  disabled = false,
  clearable = false,
  min,
  max,
}: MonthPickerFieldProps) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);

  const currentMonthStr = useMemo(() => {
    const parts = toISTDateParts(new Date());
    return parts ? `${parts.year}-${String(parts.month).padStart(2, '0')}` : '';
  }, []);

  const valueYear = value ? Number(value.slice(0, 4)) : null;
  const [cursorYear, setCursorYear] = useState(
    () => valueYear ?? (Number(currentMonthStr.slice(0, 4)) || new Date().getFullYear())
  );

  const displayLabel = useMemo(() => {
    if (!value) return '';
    const [y, m] = value.split('-');
    const monthIndex = Number(m) - 1;
    const monthName = MONTHS_FULL[monthIndex] ?? m;
    return `${monthName} ${y}`;
  }, [value]);

  const handleOpen = () => {
    if (disabled) return;
    if (valueYear) setCursorYear(valueYear);
    setOpen(true);
  };

  const isMonthDisabled = (monthStr: string) =>
    Boolean((min && monthStr < min) || (max && monthStr > max));

  return (
    <View>
      {label ? (
        <Text variant="label" style={{ marginBottom: theme.spacing[1.5] }}>
          {label}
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
          {value ? displayLabel : placeholder}
        </Text>
      </Pressable>

      <Modal visible={open} onClose={() => setOpen(false)} title={label || placeholder} maxWidth={380}>
        <View style={styles.yearBar}>
          <Pressable
            onPress={() => setCursorYear((y) => y - 1)}
            accessibilityRole="button"
            accessibilityLabel="Previous year"
            style={[styles.navBtn, { borderColor: theme.semantic.border }]}
          >
            <ChevronLeft size={18} color={theme.semantic.textSecondary} />
          </Pressable>
          <Text variant="body" weight="bold" tabularNums>
            {cursorYear}
          </Text>
          <Pressable
            onPress={() => setCursorYear((y) => y + 1)}
            accessibilityRole="button"
            accessibilityLabel="Next year"
            style={[styles.navBtn, { borderColor: theme.semantic.border }]}
          >
            <ChevronRight size={18} color={theme.semantic.textSecondary} />
          </Pressable>
        </View>

        <View style={styles.monthGrid}>
          {MONTHS.map((monthLabel, index) => {
            const monthStr = `${cursorYear}-${String(index + 1).padStart(2, '0')}`;
            const isSelected = monthStr === value;
            const isCurrent = monthStr === currentMonthStr;
            const monthDisabled = isMonthDisabled(monthStr);
            return (
              <Pressable
                key={monthStr}
                disabled={monthDisabled}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={MONTHS_FULL[index] ?? monthLabel}
                onPress={() => {
                  onChange(monthStr);
                  setOpen(false);
                }}
                style={[
                  styles.monthBtn,
                  { borderRadius: theme.radii.md },
                  isSelected
                    ? { backgroundColor: theme.blue[600] }
                    : isCurrent
                      ? { backgroundColor: theme.blue[50] }
                      : null,
                  monthDisabled && { opacity: 0.35 },
                ]}
              >
                <Text
                  variant="bodySmall"
                  weight={isSelected ? 'bold' : isCurrent ? 'semibold' : 'medium'}
                  color={
                    isSelected
                      ? theme.colors.white
                      : isCurrent
                        ? theme.blue[800]
                        : theme.semantic.textPrimary
                  }
                >
                  {monthLabel}
                </Text>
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
  yearBar: {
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
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[1.5],
  },
  monthBtn: {
    width: '30.66%',
    paddingVertical: spacing[2.5],
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing[2],
    marginTop: spacing[4],
  },
});