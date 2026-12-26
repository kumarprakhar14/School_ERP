import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  formatDateIST,
  toISTDateParts,
  toISTDateString,
  type AcademicCalendarOverrideItem,
  type CalendarDayStatus,
} from '@schoolchakra/shared';
import { Calendar, Edit2, Info, Plus, Trash2 } from 'lucide-react-native';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
  Select,
  Text,
  type BadgeVariant,
} from '@/components/primitives';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { FoldToggle } from '@/components/ui/FoldToggle';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, spacing } from '@/theme/tokens';

const OVERRIDE_FOLD_COUNT = 8;

const STATUS_OPTIONS: { label: string; value: CalendarDayStatus }[] = [
  { label: 'Working Day', value: 'WORKING' },
  { label: 'Holiday', value: 'HOLIDAY' },
  { label: 'Vacation', value: 'VACATION' },
];

const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

function getStatusVariant(status: CalendarDayStatus): BadgeVariant {
  switch (status) {
    case 'WORKING':
      return 'success';
    case 'HOLIDAY':
      return 'danger';
    case 'VACATION':
    default:
      return 'brand';
  }
}

export default function AcademicCalendarScreen() {
  const theme = useTheme();
  const todayIST = useMemo(() => toISTDateString(), []);
  const istParts = useMemo(() => toISTDateParts(new Date()) ?? { year: 2026, month: 1 }, []);

  const [overrides, setOverrides] = useState<AcademicCalendarOverrideItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filterMonth, setFilterMonth] = useState(''); // YYYY-MM or ''
  const [showAllOverrides, setShowAllOverrides] = useState(false);

  // Add/Edit Modal
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [statusInput, setStatusInput] = useState<CalendarDayStatus>('WORKING');
  const [startDateInput, setStartDateInput] = useState('');
  const [endDateInput, setEndDateInput] = useState('');
  const [reasonInput, setReasonInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AcademicCalendarOverrideItem | null>(null);

  const monthOptions = useMemo(() => {
    const opts: { label: string; value: string }[] = [{ label: 'All Months', value: '' }];
    for (let m = 1; m <= 12; m += 1) {
      const mm = String(m).padStart(2, '0');
      opts.push({ label: `${MONTHS_SHORT[m - 1]} ${istParts.year}`, value: `${istParts.year}-${mm}` });
    }
    return opts;
  }, [istParts.year]);

  const buildFilterQuery = useCallback((monthStr: string) => {
    if (!monthStr) return undefined;
    const [yearStr, mStr] = monthStr.split('-');
    const yearNum = Number(yearStr);
    const monthNum = Number(mStr);
    if (!yearNum || !monthNum) return undefined;
    const lastDay = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();
    return {
      startDate: `${yearStr}-${mStr}-01`,
      endDate: `${yearStr}-${mStr}-${String(lastDay).padStart(2, '0')}`,
    };
  }, []);

  const loadOverrides = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        const res = await apis.academicCalendar.listOverrides(buildFilterQuery(filterMonth));
        setOverrides(res.data ?? []);
      } catch {
        triggerToast('Failed to load academic calendar', 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [buildFilterQuery, filterMonth]
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await apis.academicCalendar.listOverrides(buildFilterQuery(filterMonth));
        if (active) setOverrides(res.data ?? []);
      } catch {
        if (active) triggerToast('Failed to load academic calendar', 'error');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [buildFilterQuery, filterMonth]);

  const openAddModal = () => {
    setEditId(null);
    setStatusInput('WORKING');
    setStartDateInput('');
    setEndDateInput('');
    setReasonInput('');
    setShowModal(true);
  };

  const openEditModal = (row: AcademicCalendarOverrideItem) => {
    setEditId(row.id);
    setStatusInput(row.status);
    setStartDateInput(toISTDateString(row.startDate));
    setEndDateInput(toISTDateString(row.endDate));
    setReasonInput(row.reason || '');
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!startDateInput) {
      triggerToast('Start Date is required', 'error');
      return;
    }
    const effectiveEnd = statusInput === 'VACATION' ? endDateInput || startDateInput : startDateInput;
    if ((statusInput === 'HOLIDAY' || statusInput === 'VACATION') && !reasonInput.trim()) {
      triggerToast('Reason is required for Holiday or Vacation', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        startDate: new Date(`${startDateInput}T00:00:00.000Z`).toISOString(),
        endDate: new Date(`${effectiveEnd}T00:00:00.000Z`).toISOString(),
        status: statusInput,
        reason: reasonInput.trim() || undefined,
      };
      if (editId) {
        await apis.academicCalendar.updateOverride(editId, payload);
        triggerToast('Calendar override updated successfully', 'success');
      } else {
        await apis.academicCalendar.createOverride(payload);
        triggerToast('Calendar override created successfully', 'success');
      }
      setShowModal(false);
      await loadOverrides(true);
    } catch (err: unknown) {
      const resp = (err as { response?: { data?: { message?: string; errors?: { message?: string }[] } } })?.response;
      const msg =
        resp?.data?.message ||
        resp?.data?.errors?.[0]?.message ||
        'Failed to save calendar override';
      triggerToast(msg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setIsSubmitting(true);
    try {
      await apis.academicCalendar.deleteOverride(deleteTarget.id);
      triggerToast('Calendar override deleted successfully', 'success');
      setDeleteTarget(null);
      await loadOverrides(true);
    } catch {
      triggerToast('Failed to delete override', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadOverrides(true)}
            colors={[theme.blue[600]]}
          />
        }
      >
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <View style={[styles.headerIcon, { backgroundColor: theme.blue[100], borderColor: theme.blue[200] }]}>
              <Calendar size={20} color={theme.blue[600]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="h2">Academic Calendar</Text>
              <Text variant="caption" color={theme.semantic.textMuted}>
                Manage holidays, vacations, and working days
              </Text>
            </View>
          </View>
          <Button
            title="Add"
            size="sm"
            leftIcon={<Plus size={15} color={theme.colors.white} />}
            onPress={openAddModal}
          />
        </View>

        <View
          style={[
            styles.infoAlert,
            { backgroundColor: theme.blue[50], borderColor: theme.blue[200] },
          ]}
        >
          <Info size={18} color={theme.blue[600]} style={{ marginTop: theme.spacing[0.5] }} />
          <View style={{ flex: 1, marginLeft: theme.spacing[2.5] }}>
            <Text variant="bodySmall" weight="bold" color={theme.blue[900]}>
              How the calendar works
            </Text>
            <Text
              variant="caption"
              color={theme.blue[800]}
              style={{ marginTop: theme.spacing[0.5], lineHeight: theme.typography.lineHeights.sm }}
            >
              Monday–Saturday are Working Days and Sunday is a Holiday by default. Add overrides
              for festivals, vacations, or special working Sundays.
            </Text>
          </View>
        </View>

        <Card padding={3}>
          <Select
            label="Filter by Month"
            value={filterMonth}
            options={monthOptions}
            onChange={setFilterMonth}
          />
        </Card>

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={theme.blue[600]} />
          </View>
        ) : overrides.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Text variant="bodySmall" color={theme.semantic.textMuted} align="center">
              No calendar overrides found.
            </Text>
          </Card>
        ) : (
          <View>
            <View style={{ gap: theme.spacing[3] }}>
              {(showAllOverrides ? overrides : overrides.slice(0, OVERRIDE_FOLD_COUNT)).map((row) => {
                const startText = formatDateIST(row.startDate, 'medium');
                const endText = formatDateIST(row.endDate, 'medium');
                const isRange = toISTDateString(row.startDate) !== toISTDateString(row.endDate);

                return (
                  <Card key={row.id} padding={4}>
                    <View style={styles.rowHeader}>
                      <View style={{ flex: 1 }}>
                        <Text variant="bodySmall" weight="bold">
                          {isRange ? `${startText} — ${endText}` : startText}
                        </Text>
                        <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[0.5] }}>
                          {row.reason || 'No reason provided'}
                        </Text>
                      </View>
                      <Badge label={row.status} variant={getStatusVariant(row.status)} />
                    </View>

                    <View style={[styles.rowActions, { borderTopColor: theme.semantic.borderSubtle }]}>
                      <Button
                        title="Edit"
                        size="sm"
                        variant="outline"
                        leftIcon={<Edit2 size={13} color={theme.blue[700]} />}
                        onPress={() => openEditModal(row)}
                      />
                      <Button
                        title="Delete"
                        size="sm"
                        variant="danger"
                        leftIcon={<Trash2 size={13} color={theme.colors.white} />}
                        onPress={() => setDeleteTarget(row)}
                      />
                    </View>
                  </Card>
                );
              })}
            </View>
            <FoldToggle
              isExpanded={showAllOverrides}
              onToggle={() => setShowAllOverrides((prev) => !prev)}
              totalCount={overrides.length}
              visibleCount={OVERRIDE_FOLD_COUNT}
              noun="overrides"
            />
          </View>
        )}
      </ScrollView>

      <Modal
        visible={showModal}
        onClose={() => !isSubmitting && setShowModal(false)}
        title={editId ? 'Edit Override' : 'Add Override'}
      >
        <View style={{ gap: theme.spacing[3] }}>
          <Select
            label="Status Type"
            value={statusInput}
            options={STATUS_OPTIONS}
            onChange={(val) => setStatusInput(val as CalendarDayStatus)}
          />

          <DatePickerField
            label="Start Date"
            required
            value={startDateInput}
            minDate={todayIST}
            onChange={setStartDateInput}
          />

          <DatePickerField
            label="End Date"
            required={statusInput === 'VACATION'}
            value={statusInput === 'VACATION' ? endDateInput : startDateInput}
            minDate={startDateInput || todayIST}
            disabled={statusInput !== 'VACATION'}
            onChange={setEndDateInput}
          />

          <Input
            label="Reason / Occasion"
            required={statusInput === 'HOLIDAY' || statusInput === 'VACATION'}
            placeholder={
              statusInput === 'WORKING'
                ? 'Optional reason...'
                : 'e.g., Summer Vacation, Diwali'
            }
            value={reasonInput}
            onChangeText={setReasonInput}
          />

          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              variant="secondary"
              disabled={isSubmitting}
              onPress={() => setShowModal(false)}
              style={{ flex: 1 }}
            />
            <Button
              title="Save Override"
              loading={isSubmitting}
              disabled={isSubmitting}
              onPress={handleSave}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete Calendar Override"
        message={`Are you sure you want to delete the override for ${deleteTarget?.reason || 'this date range'}? The affected dates will revert to their default status.`}
        confirmText="Delete Override"
        variant="danger"
        isLoading={isSubmitting}
        onConfirm={confirmDelete}
        onCancel={() => !isSubmitting && setDeleteTarget(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: spacing[7],
    gap: spacing[4],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2.5],
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    flex: 1,
  },
  headerIcon: {
    width: spacing[10],
    height: spacing[10],
    borderRadius: radii.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoAlert: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: spacing[3.5],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  loadingWrap: {
    paddingVertical: spacing[12],
    alignItems: 'center',
  },
  emptyCard: {
    paddingVertical: spacing[8],
    alignItems: 'center',
  },
  rowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing[2.5],
  },
  rowActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing[2],
    marginTop: spacing[3],
    paddingTop: spacing[2.5],
    borderTopWidth: 1,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing[2.5],
    marginTop: spacing[1],
  },
});
