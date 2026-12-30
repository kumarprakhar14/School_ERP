import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ClassSummary, ReportFilterParams } from '@schoolchakra/shared';
import { Filter } from 'lucide-react-native';
import { Button, Card, Select } from '@/components/primitives';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

const PRESETS = [
  'Today',
  'This Week',
  'This Month',
  'Last Month',
  'This Year',
  'Custom Range',
] as const;

export function ReportFilterBar({
  onFilterChange,
  isLoading,
}: {
  onFilterChange: (filters: ReportFilterParams) => void;
  isLoading: boolean;
}) {
  const theme = useTheme();
  const [preset, setPreset] = useState<string>('This Month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [classes, setClasses] = useState<ClassSummary[]>([]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await apis.classes.list();
        if (active) setClasses(res);
      } catch {
        // Non-blocking
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const classOptions = useMemo(
    () => [
      { label: 'All Classes', value: '' },
      ...classes.map((c) => ({ label: `Class ${c.name}`, value: c.id })),
    ],
    [classes]
  );

  const sectionOptions = useMemo(() => {
    const selected = classes.find((c) => c.id === classId);
    const secs = selected?.sections ?? [];
    return [
      { label: 'All Sections', value: '' },
      ...secs.map((s) => ({ label: `Section ${s.name}`, value: s.id })),
    ];
  }, [classes, classId]);

  const handleApply = () => {
    const next: ReportFilterParams = { preset };
    if (preset === 'Custom Range') {
      if (!startDate || !endDate) {
        triggerToast('Please select both Start Date and End Date for Custom Range.', 'error');
        return;
      }
      next.startDate = startDate;
      next.endDate = endDate;
    }
    if (classId) next.classId = classId;
    if (sectionId) next.sectionId = sectionId;
    onFilterChange(next);
  };

  return (
    <Card padding={4}>
      <View style={styles.container}>
        <Select
          label="Date Range"
          value={preset}
          options={PRESETS.map((p) => ({ label: p, value: p }))}
          onChange={setPreset}
        />

        {preset === 'Custom Range' ? (
          <View style={styles.dateRow}>
            <View style={{ flex: 1 }}>
              <DatePickerField
                label="Start Date"
                value={startDate}
                onChange={setStartDate}
                maxDate={endDate || undefined}
              />
            </View>
            <View style={{ flex: 1 }}>
              <DatePickerField
                label="End Date"
                value={endDate}
                onChange={setEndDate}
                minDate={startDate || undefined}
              />
            </View>
          </View>
        ) : null}

        <View style={styles.classRow}>
          <View style={{ flex: 1 }}>
            <Select
              label="Class (Optional)"
              value={classId}
              options={classOptions}
              onChange={(val) => {
                setClassId(val);
                setSectionId('');
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Select
              label="Section (Optional)"
              value={sectionId}
              options={sectionOptions}
              disabled={!classId || sectionOptions.length <= 1}
              onChange={setSectionId}
            />
          </View>
        </View>

        <Button
          title={isLoading ? 'Applying...' : 'Apply Filters'}
          loading={isLoading}
          disabled={isLoading}
          leftIcon={<Filter size={15} color={theme.colors.white} />}
          onPress={handleApply}
          fullWidth
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[3],
  },
  dateRow: {
    flexDirection: 'row',
    gap: spacing[2.5],
  },
  classRow: {
    flexDirection: 'row',
    gap: spacing[2.5],
  },
});
