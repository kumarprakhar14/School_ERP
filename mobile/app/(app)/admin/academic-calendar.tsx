import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  buildMonthGrid,
  formatDateIST,
  shiftYMD,
  toISTDateParts,
  toISTDateString,
  type AcademicCalendarOverrideItem,
  type CalendarDayStatus,
} from '@schoolchakra/shared';
import {
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Info,
  List,
  Plus,
  Trash2,
} from 'lucide-react-native';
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
import { EmptyState } from '@/components/ui/EmptyState';
import { FoldToggle } from '@/components/ui/FoldToggle';
import { MonthPickerField } from '@/components/ui/MonthPickerField';
import { PageHeader } from '@/components/ui/PageHeader';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, screenLayout, spacing } from '@/theme/tokens';

const OVERRIDE_FOLD_COUNT = 8;

const STATUS_OPTIONS: { label: string; value: CalendarDayStatus }[] = [
  { label: 'Working Day', value: 'WORKING' },
  { label: 'Holiday', value: 'HOLIDAY' },
  { label: 'Vacation', value: 'VACATION' },
];

const MONTHS_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

// Monday-first: matches the school-week convention and the web calendar view.
const WEEKDAY_LABELS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const;

type ViewMode = 'list' | 'calendar';

interface DayOverlay {
  status: CalendarDayStatus;
  reason?: string | null;
  id: string;
}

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

function monthLabel(monthStr: string): string {
  if (!monthStr) return '';
  const [y, m] = monthStr.split('-');
  return `${MONTHS_FULL[Number(m) - 1] ?? m} ${y}`;
}

/** Split a flat month grid into whole weeks of 7 cells. */
function chunkWeeks<T>(cells: T[]): T[][] {
  const weeks: T[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export default function AcademicCalendarScreen() {
  const theme = useTheme();
  const todayIST = useMemo(() => toISTDateString(), []);
  const istParts = useMemo(() => toISTDateParts(new Date()) ?? { year: 2026, month: 1 }, []);
  const currentMonthStr = useMemo(
    () => `${istParts.year}-${String(istParts.month).padStart(2, '0')}`,
    [istParts]
  );

  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [overrides, setOverrides] = useState<AcademicCalendarOverrideItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [filterMonth, setFilterMonth] = useState(''); // YYYY-MM or ''
  const [showAllOverrides, setShowAllOverrides] = useState(false);

  // Calendar month view: full (unfiltered) override set so multi-day ranges
  // spanning a month boundary render correctly on every covered day.
  // calendarLoading starts true so the skeleton shows immediately when the
  // calendar view first loads without a synchronous setState in the effect.
  const [calendarOverrides, setCalendarOverrides] = useState<AcademicCalendarOverrideItem[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(true);
  const [calendarError, setCalendarError] = useState(false);

  // Add/Edit Modal
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [statusInput, setStatusInput] = useState<CalendarDayStatus>('WORKING');
  const [startDateInput, setStartDateInput] = useState('');
  const [endDateInput, setEndDateInput] = useState('');
  const [reasonInput, setReasonInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AcademicCalendarOverrideItem | null>(null);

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
        setLoadError(false);
      } catch {
        setLoadError(true);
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
        if (active) {
          setOverrides(res.data ?? []);
          setLoadError(false);
        }
      } catch {
        if (active) {
          setLoadError(true);
          triggerToast('Failed to load academic calendar', 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [buildFilterQuery, filterMonth]);

  const loadCalendarOverrides = useCallback(async () => {
    try {
      const res = await apis.academicCalendar.listOverrides(undefined);
      setCalendarOverrides(res.data ?? []);
      setCalendarError(false);
    } catch {
      setCalendarError(true);
      triggerToast('Failed to load academic calendar', 'error');
    } finally {
      setCalendarLoading(false);
    }
  }, []);

  // Load the full override set whenever the calendar view is shown.
  // Inlined (instead of calling loadCalendarOverrides) to match the codebase
  // idiom of keeping synchronous setState out of effect bodies.
  useEffect(() => {
    if (viewMode !== 'calendar') return;
    let active = true;
    void (async () => {
      try {
        const res = await apis.academicCalendar.listOverrides(undefined);
        if (!active) return;
        setCalendarOverrides(res.data ?? []);
        setCalendarError(false);
      } catch {
        if (active) {
          setCalendarError(true);
          triggerToast('Failed to load academic calendar', 'error');
        }
      } finally {
        if (active) setCalendarLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [viewMode]);

  const openAddModal = () => {
    setEditId(null);
    setStatusInput('WORKING');
    setStartDateInput('');
    setEndDateInput('');
    setReasonInput('');
    setShowModal(true);
  };

  const openAddModalForDate = (ymd: string) => {
    setEditId(null);
    setStatusInput('WORKING');
    setStartDateInput(ymd);
    setEndDateInput(ymd);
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
      if (viewMode === 'calendar') await loadCalendarOverrides();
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
      if (viewMode === 'calendar') await loadCalendarOverrides();
    } catch {
      triggerToast('Failed to delete override', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ---- Calendar month view derivation ----

  // Every covered day -> its override, for O(1) grid lookups.
  const overrideByDay = useMemo(() => {
    const map: Record<string, DayOverlay> = {};
    calendarOverrides.forEach((o) => {
      const start = toISTDateString(o.startDate);
      const end = toISTDateString(o.endDate);
      let cur = start;
      let guard = 0;
      while (cur <= end && guard < 800) {
        map[cur] = { status: o.status, reason: o.reason, id: o.id };
        cur = shiftYMD(cur, 1);
        guard += 1;
      }
    });
    return map;
  }, [calendarOverrides]);

  // Effective day type: explicit override wins, else Sunday=HOLIDAY, else WORKING.
  const effectiveStatus = useCallback(
    (ymd: string): CalendarDayStatus => {
      const overlay = overrideByDay[ymd];
      if (overlay) return overlay.status;
      const parts = toISTDateParts(ymd);
      return parts?.dayOfWeek === 0 ? 'HOLIDAY' : 'WORKING';
    },
    [overrideByDay]
  );

  const displayMonthStr = viewMode === 'calendar' ? filterMonth || currentMonthStr : filterMonth;
  const [displayYearRaw, displayMonthRaw] = displayMonthStr.split('-');
  const displayYear = Number(displayYearRaw) || istParts.year;
  const displayMonth = Number(displayMonthRaw) || istParts.month;

  const navigateCalendarMonth = (delta: number) => {
    let year = displayYear;
    let month = displayMonth + delta;
    if (month < 1) {
      month += 12;
      year -= 1;
    } else if (month > 12) {
      month -= 12;
      year += 1;
    }
    setFilterMonth(`${year}-${String(month).padStart(2, '0')}`);
  };

  const handleCalendarDayTap = (ymd: string) => {
    const overlay = overrideByDay[ymd];
    if (overlay) {
      const row = calendarOverrides.find((o) => o.id === overlay.id);
      if (row) {
        openEditModal(row);
        return;
      }
    }
    openAddModalForDate(ymd);
  };

  const retryList = () => {
    setLoadError(false);
    setLoading(true);
    void loadOverrides();
  };

  const renderCalendarDay = (cell: { ymd: string; day: number; inMonth: boolean }) => {
    const overlay = overrideByDay[cell.ymd];
    const status = effectiveStatus(cell.ymd);
    const isToday = cell.ymd === todayIST;

    // Tint only explicit overrides and default Sundays — default working days stay neutral.
    let bg: string | undefined;
    let text: string | undefined;
    let dot: string | undefined;
    if (overlay || (!overlay && status === 'HOLIDAY')) {
      const tint =
        status === 'HOLIDAY'
          ? { bg: theme.colors.red[50], text: theme.colors.red[700], dot: theme.colors.red[500] }
          : status === 'VACATION'
            ? { bg: theme.blue[50], text: theme.blue[800], dot: theme.blue[500] }
            : { bg: theme.colors.emerald[50], text: theme.colors.emerald[800], dot: theme.colors.emerald[500] };
      bg = tint.bg;
      text = tint.text;
      dot = overlay ? tint.dot : undefined; // dots mark explicit overrides only
    }

    const dayColor =
      text ??
      (isToday ? theme.blue[700] : cell.inMonth ? theme.semantic.textPrimary : theme.semantic.textSubtle);

    return (
      <Pressable
        key={cell.ymd}
        onPress={() => handleCalendarDayTap(cell.ymd)}
        accessibilityRole="button"
        accessibilityLabel={`${formatDateIST(cell.ymd, 'medium')} — ${status}${overlay?.reason ? `, ${overlay.reason}` : ''}`}
        style={[
          styles.calCell,
          {
            borderRadius: theme.radii.lg,
            backgroundColor: bg ?? theme.semantic.surface,
            borderWidth: isToday ? 2 : 1,
            borderColor: isToday ? theme.blue[400] : theme.semantic.borderSubtle,
          },
          !cell.inMonth && { opacity: 0.4 },
        ]}
      >
        <Text
          variant="caption"
          weight={isToday ? 'bold' : 'semibold'}
          tabularNums
          color={dayColor}
        >
          {cell.day}
        </Text>
        {overlay ? (
          <Text
            variant="caption"
            numberOfLines={2}
            color={dayColor}
            style={styles.calReason}
          >
            {overlay.reason || overlay.status}
          </Text>
        ) : null}
        {dot ? (
          <View style={[styles.calDot, { backgroundColor: dot }]} />
        ) : null}
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void loadOverrides(true);
              if (viewMode === 'calendar') void loadCalendarOverrides();
            }}
            colors={[theme.blue[600]]}
          />
        }
      >
        <PageHeader
          title="Academic Calendar"
          subtitle="Manage school holidays, vacations, and custom working days."
          actions={
            <Button
              title="Add"
              size="sm"
              leftIcon={<Plus size={15} color={theme.colors.white} />}
              onPress={openAddModal}
            />
          }
        />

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

        <SegmentedTabs<ViewMode>
          fullWidth
          value={viewMode}
          onChange={setViewMode}
          tabs={[
            { value: 'list', label: 'List', icon: List },
            { value: 'calendar', label: 'Calendar', icon: CalendarDays },
          ]}
        />

        <Card padding={3}>
          <MonthPickerField
            label={viewMode === 'calendar' ? 'Calendar Month' : 'Filter by Month'}
            value={viewMode === 'calendar' ? displayMonthStr : filterMonth}
            onChange={setFilterMonth}
            placeholder={viewMode === 'calendar' ? 'Pick a month' : 'All months'}
            clearable={viewMode === 'list'}
          />
        </Card>

        {viewMode === 'calendar' ? (
          calendarLoading ? (
            <TableSkeleton rows={5} columns={3} />
          ) : calendarError ? (
            <EmptyState
              icon={CalendarDays}
              variant="error"
              title="Couldn't load the calendar"
              description="Check your connection and try again."
              onRetry={() => void loadCalendarOverrides()}
            />
          ) : (
            <Card padding={4}>
              {/* Month navigation */}
              <View style={styles.calNav}>
                <Pressable
                  onPress={() => navigateCalendarMonth(-1)}
                  accessibilityRole="button"
                  accessibilityLabel="Previous month"
                  style={[styles.calNavBtn, { borderColor: theme.semantic.border }]}
                >
                  <ChevronLeft size={18} color={theme.semantic.textSecondary} />
                </Pressable>
                <Text variant="body" weight="bold" tabularNums>
                  {monthLabel(displayMonthStr)}
                </Text>
                <View style={styles.calNavRight}>
                  {displayMonthStr !== currentMonthStr ? (
                    <Pressable
                      onPress={() => setFilterMonth(currentMonthStr)}
                      accessibilityRole="button"
                      style={[
                        styles.thisMonthBtn,
                        { borderRadius: theme.radii.md },
                      ]}
                    >
                      <Text variant="caption" weight="semibold" color={theme.blue[700]}>
                        This month
                      </Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={() => navigateCalendarMonth(1)}
                    accessibilityRole="button"
                    accessibilityLabel="Next month"
                    style={[styles.calNavBtn, { borderColor: theme.semantic.border }]}
                  >
                    <ChevronRight size={18} color={theme.semantic.textSecondary} />
                  </Pressable>
                </View>
              </View>

              {/* Weekday header (Monday-first) */}
              <View style={styles.calWeekRow}>
                {WEEKDAY_LABELS.map((label, i) => (
                  <View key={label} style={styles.calWeekCell}>
                    <Text
                      variant="caption"
                      weight="bold"
                      color={i === 6 ? theme.semantic.textSubtle : theme.semantic.textMuted}
                    >
                      {label}
                    </Text>
                  </View>
                ))}
              </View>

              {/* Month grid (chunked into whole weeks so flex cells never wrap) */}
              <View style={styles.calGrid}>
                {chunkWeeks(buildMonthGrid(displayYear, displayMonth)).map((week, weekIndex) => (
                  <View key={`week-${weekIndex}`} style={styles.calWeek}>
                    {week.map(renderCalendarDay)}
                  </View>
                ))}
              </View>

              {/* Legend */}
              <View
                style={[
                  styles.legend,
                  { borderTopColor: theme.semantic.borderSubtle },
                ]}
              >
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: theme.colors.red[500] }]} />
                  <Text variant="caption" color={theme.semantic.textMuted}>
                    Holiday
                  </Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: theme.blue[500] }]} />
                  <Text variant="caption" color={theme.semantic.textMuted}>
                    Vacation
                  </Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: theme.colors.emerald[500] }]} />
                  <Text variant="caption" color={theme.semantic.textMuted}>
                    Working override
                  </Text>
                </View>
                <Text
                  variant="caption"
                  color={theme.semantic.textMuted}
                  style={{ marginTop: theme.spacing[1.5] }}
                >
                  Sundays are holidays by default. Tap any day to add or edit an override.
                </Text>
              </View>
            </Card>
          )
        ) : loading ? (
          <TableSkeleton rows={5} columns={3} />
        ) : loadError ? (
          <EmptyState
            icon={Calendar}
            variant="error"
            title="Couldn't load the academic calendar"
            description="Check your connection and try again."
            onRetry={retryList}
          />
        ) : overrides.length === 0 ? (
          filterMonth ? (
            <EmptyState
              icon={Calendar}
              variant="no-results"
              title={`No overrides in ${monthLabel(filterMonth)}`}
              description="Try a different month or clear the filter."
              action={
                <Button
                  title="Clear filter"
                  size="sm"
                  variant="secondary"
                  onPress={() => setFilterMonth('')}
                />
              }
            />
          ) : (
            <EmptyState
              icon={Calendar}
              title="No calendar overrides found"
              description="Tap Add to schedule a holiday, vacation, or special working day."
            />
          )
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
            minDate={editId ? undefined : todayIST}
            onChange={setStartDateInput}
            statusForDate={viewMode === 'calendar' ? (ymd) => overrideByDay[ymd]?.status ?? null : undefined}
          />

          <DatePickerField
            label="End Date"
            required={statusInput === 'VACATION'}
            value={statusInput === 'VACATION' ? endDateInput : startDateInput}
            minDate={startDateInput || todayIST}
            disabled={statusInput !== 'VACATION'}
            onChange={setEndDateInput}
            statusForDate={viewMode === 'calendar' ? (ymd) => overrideByDay[ymd]?.status ?? null : undefined}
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
    ...screenLayout.scrollContent,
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
  calNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing[3],
  },
  calNavRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  calNavBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thisMonthBtn: {
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1],
  },
  calWeekRow: {
    flexDirection: 'row',
    gap: spacing[1],
    marginBottom: spacing[1],
  },
  calWeekCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing[1],
  },
  calGrid: {
    marginTop: spacing[1],
  },
  calWeek: {
    flexDirection: 'row',
    gap: spacing[1],
    marginBottom: spacing[1],
  },
  calCell: {
    flex: 1,
    height: spacing[16],
    padding: spacing[1],
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  calReason: {
    width: '100%',
  },
  calDot: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing[3],
    marginTop: spacing[3],
    paddingTop: spacing[3],
    borderTopWidth: 1,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1.5],
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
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