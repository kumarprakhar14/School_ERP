import { useState, useEffect } from 'react';
import academicCalendarApi from '../../services/api/academicCalendar';
import { Plus, Edit2, Trash2, Info, List, CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import ResponsiveTable from '../../components/ui/ResponsiveTable';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import ModalShell from '../../components/ui/ModalShell';
import FoldToggle from '../../components/ui/FoldToggle';
import SegmentedTabs from '../../components/ui/SegmentedTabs';
import Select from '../../components/ui/Select';
import DatePicker from '../../components/ui/DatePicker';
import MonthPicker from '../../components/ui/MonthPicker';
import { PanelSpinner } from '../../components/ui/Spinner';
import {
  getLocalTodayStr,
  getMonthStr,
  parseYMD,
  formatYMD,
  getMonthLabel,
  addMonths,
  shiftYMD,
  buildMonthGrid,
  WEEKDAY_LABELS,
} from '../../lib/dateUtils';

const VIEW_STORAGE_KEY = 'sc_academic_calendar_view';

export default function AcademicCalendar() {
  const OVERRIDE_FOLD_COUNT = 8;
  const [overrides, setOverrides] = useState([]);
  const [showAllOverrides, setShowAllOverrides] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filterMonth, setFilterMonth] = useState('');

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [currentId, setCurrentId] = useState(null);
  const [editingOriginalDates, setEditingOriginalDates] = useState(null);
  
  const [formData, setFormData] = useState({
    startDate: '',
    endDate: '',
    status: 'WORKING',
    reason: ''
  });

  // Delete State
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [selectedToDelete, setSelectedToDelete] = useState(null);

  // View Mode State (table ⇄ calendar month grid), persisted across visits
  const [viewMode, setViewMode] = useState(() => {
    try {
      return localStorage.getItem(VIEW_STORAGE_KEY) === 'calendar' ? 'calendar' : 'table';
    } catch {
      return 'table';
    }
  });

  // Calendar view uses the full override set (unfiltered) so multi-day ranges
  // that span a month boundary render correctly on every covered day.
  const [calendarOverrides, setCalendarOverrides] = useState([]);
  const [calendarLoading, setCalendarLoading] = useState(false);

  const fetchOverrides = async () => {
    setLoading(true);
    try {
      let filters = {};
      if (filterMonth) {
        const [year, month] = filterMonth.split('-');
        filters.startDate = `${year}-${month}-01`;
        const lastDay = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
        filters.endDate = `${year}-${month}-${String(lastDay).padStart(2, '0')}`;
      }
      
      const res = await academicCalendarApi.listOverrides(filters);
      setOverrides(res.data || []);
    } catch (error) {
      console.error('Failed to fetch overrides', error);
      toast.error('Failed to load academic calendar');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverrides();
  }, [filterMonth]);

  // Persist the chosen view mode.
  useEffect(() => {
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, viewMode);
    } catch {
      // Storage unavailable (private mode) — view mode simply won't persist.
    }
  }, [viewMode]);

  const fetchCalendarOverrides = async () => {
    setCalendarLoading(true);
    try {
      const res = await academicCalendarApi.listOverrides({});
      setCalendarOverrides(res.data || []);
    } catch (error) {
      console.error('Failed to fetch calendar overrides', error);
      toast.error('Failed to load academic calendar');
    } finally {
      setCalendarLoading(false);
    }
  };

  // Load the full override set whenever the calendar view is shown.
  // fetchCalendarOverrides is intentionally omitted from deps: re-running on
  // every render (it is recreated each render) would loop on its own setState.
  useEffect(() => {
    if (viewMode === 'calendar') fetchCalendarOverrides();
  }, [viewMode]);

  const currentMonthStr = getMonthStr(getLocalTodayStr());
  const calendarMonth = filterMonth || currentMonthStr;
  const [calendarYear, calendarMonthNum] = calendarMonth.split('-').map(Number);
  const displayYear = calendarYear;
  const displayMonth0 = calendarMonthNum - 1;

  // Map every covered day to its override (status/reason/id) for O(1) lookups.
  const overrideByDay = (() => {
    const map = {};
    calendarOverrides.forEach((o) => {
      const start = o.startDate.split('T')[0];
      const end = o.endDate.split('T')[0];
      let cur = start;
      let guard = 0;
      while (cur <= end && guard < 800) {
        map[cur] = { status: o.status, reason: o.reason, id: o.id };
        cur = shiftYMD(cur, 1);
        guard++;
      }
    });
    return map;
  })();

  // Effective day type: explicit override wins, else Sunday=HOLIDAY, else WORKING.
  const effectiveStatus = (ymd) => {
    if (overrideByDay[ymd]) return overrideByDay[ymd].status;
    const { year, month, day } = parseYMD(ymd);
    const isSunday = new Date(Date.UTC(year, month, day)).getUTCDay() === 0;
    return isSunday ? 'HOLIDAY' : 'WORKING';
  };

  const navigateCalendarMonth = (delta) => {
    const next = addMonths(displayYear, displayMonth0, delta);
    setFilterMonth(formatYMD(next.year, next.month, 1).slice(0, 7));
  };

  const handleViewChange = (mode) => {
    setViewMode(mode);
    // The calendar always shows a concrete month; seed the filter with today's.
    if (mode === 'calendar' && !filterMonth) setFilterMonth(currentMonthStr);
  };

  const openAddModalForDate = (ymd) => {
    resetForm();
    setFormData((prev) => ({ ...prev, startDate: ymd, endDate: ymd }));
    setShowModal(true);
  };

  const handleCalendarDayClick = (ymd) => {
    const overlay = overrideByDay[ymd];
    if (overlay) {
      const full = calendarOverrides.find((o) => o.id === overlay.id);
      if (full) openEditModal(full);
    } else {
      openAddModalForDate(ymd);
    }
  };

  const resetForm = () => {
    setFormData({
      startDate: '',
      endDate: '',
      status: 'WORKING',
      reason: ''
    });
    setEditMode(false);
    setCurrentId(null);
    setEditingOriginalDates(null);
  };

  const openAddModal = () => {
    resetForm();
    setShowModal(true);
  };

  const openEditModal = (override) => {
    const startDate = override.startDate.split('T')[0];
    const endDate = override.endDate.split('T')[0];
    setFormData({
      startDate,
      endDate,
      status: override.status,
      reason: override.reason || ''
    });
    setEditingOriginalDates({ startDate, endDate });
    setCurrentId(override.id);
    setEditMode(true);
    setShowModal(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    // Native `required` no longer applies to themed DatePicker controls.
    if (!formData.startDate || (formData.status === 'VACATION' && !formData.endDate)) {
      toast.error('Select a start date, and an end date for vacations.');
      return;
    }
    setIsSubmitting(true);
    try {
      const effectiveEndDate =
        formData.status === 'WORKING' || formData.status === 'HOLIDAY'
          ? formData.startDate
          : formData.endDate;

      const payload = {
        status: formData.status,
        reason: formData.reason,
      };

      const datesChanged =
        !editMode ||
        !editingOriginalDates ||
        editingOriginalDates.startDate !== formData.startDate ||
        editingOriginalDates.endDate !== effectiveEndDate;

      if (datesChanged) {
        payload.startDate = `${formData.startDate}T00:00:00.000Z`;
        payload.endDate = `${effectiveEndDate}T00:00:00.000Z`;
      }

      if (editMode) {
        await academicCalendarApi.updateOverride(currentId, payload);
        toast.success('Calendar override updated successfully');
      } else {
        await academicCalendarApi.createOverride(payload);
        toast.success('Calendar override created successfully');
      }
      setShowModal(false);
      resetForm();
      fetchOverrides();
      if (viewMode === 'calendar') fetchCalendarOverrides();
    } catch (error) {
      console.error('Failed to save override', error);
      const msg = error.response?.data?.message || error.response?.data?.errors?.[0]?.message || 'Failed to save calendar override';
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteClick = (override) => {
    setSelectedToDelete(override);
    setShowDeleteConfirm(true);
  };

  const handleConfirmDelete = async () => {
    setIsSubmitting(true);
    try {
      await academicCalendarApi.deleteOverride(selectedToDelete.id);
      toast.success('Calendar override deleted successfully');
      fetchOverrides();
      if (viewMode === 'calendar') fetchCalendarOverrides();
    } catch {
      toast.error('Failed to delete override');
    } finally {
      setIsSubmitting(false);
      setShowDeleteConfirm(false);
      setSelectedToDelete(null);
    }
  };

  const getStatusBadge = (status) => {
    const toneMap = {
      WORKING: 'success',
      HOLIDAY: 'danger',
      VACATION: 'primary',
    };
    return (
      <Badge tone={toneMap[status] || 'neutral'} dot>
        {status}
      </Badge>
    );
  };

  const formatUtcDisplayDate = (dateStr, includeYear = true) =>
    new Date(dateStr).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      ...(includeYear ? { year: 'numeric' } : {}),
      timeZone: 'UTC',
    });

  // Human-readable label for the active month filter (e.g. "March 2026")
  const filterMonthLabel = (() => {
    if (!filterMonth) return '';
    const [year, month] = filterMonth.split('-');
    return new Date(Date.UTC(Number(year), Number(month) - 1, 1)).toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  })();

  const columns = [
    { 
      header: 'Start Date', 
      render: (row) => <span className="tabular-nums font-medium">{formatUtcDisplayDate(row.startDate, true)}</span>
    },
    { 
      header: 'End Date', 
      render: (row) => <span className="tabular-nums font-medium">{formatUtcDisplayDate(row.endDate, true)}</span>
    },
    { 
      header: 'Status', 
      render: (row) => getStatusBadge(row.status) 
    },
    { 
      header: 'Reason', 
      render: (row) => row.reason || <span className="text-ink-subtle italic">No reason provided</span> 
    },
    {
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1.5">
          <button 
            onClick={() => openEditModal(row)}
            className="p-1.5 text-ink-muted hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
            title="Edit Override"
          >
            <Edit2 className="w-4 h-4" />
          </button>
          <button 
            onClick={() => handleDeleteClick(row)}
            className="p-1.5 text-ink-muted hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
            title="Delete Override"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      )
    }
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <PageHeader
        title="Academic Calendar"
        subtitle="Manage school holidays, vacations, and special working days."
        actions={
          <>
            <div className="w-44">
              <MonthPicker
                value={viewMode === 'calendar' ? calendarMonth : filterMonth}
                onChange={setFilterMonth}
                clearable={viewMode === 'table'}
                placeholder={viewMode === 'calendar' ? 'Pick a month' : 'All months'}
                ariaLabel={viewMode === 'calendar' ? 'Calendar month' : 'Filter by month'}
              />
            </div>
            <Button onClick={openAddModal}>
              <Plus className="w-4 h-4" /> Add Override
            </Button>
          </>
        }
      />

      {/* Info Alert */}
      <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex items-start gap-3">
        <Info className="w-5 h-5 text-blue-700 mt-0.5 flex-shrink-0" />
        <div className="text-sm text-blue-900">
          <p className="font-semibold mb-0.5">How the calendar works</p>
          <p className="text-blue-800/90 leading-relaxed">By default, every Monday to Saturday is a <strong>Working Day</strong>, and every Sunday is a <strong>Holiday</strong>. Add an override here to mark a special festival holiday, vacation, or Sunday working day.</p>
        </div>
      </div>

      {/* View toggle + calendar month navigation */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <SegmentedTabs
          value={viewMode}
          onChange={handleViewChange}
          tabs={[
            { value: 'table', label: 'Table', icon: List },
            { value: 'calendar', label: 'Calendar', icon: CalendarDays },
          ]}
        />
        {viewMode === 'calendar' && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => navigateCalendarMonth(-1)}
              aria-label="Previous month"
              className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-heading text-sm font-bold text-ink tabular-nums min-w-32 text-center">
              {getMonthLabel(displayYear, displayMonth0)}
            </span>
            <button
              type="button"
              onClick={() => navigateCalendarMonth(1)}
              aria-label="Next month"
              className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {calendarMonth !== currentMonthStr && (
              <button
                type="button"
                onClick={() => setFilterMonth(currentMonthStr)}
                className="ml-1 px-2 py-1 rounded-lg text-xs font-semibold text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer"
              >
                This month
              </button>
            )}
          </div>
        )}
      </div>

      {/* Table view */}
      {viewMode === 'table' && (
      <div>
        <ResponsiveTable 
          columns={columns}
          data={showAllOverrides ? overrides : overrides.slice(0, OVERRIDE_FOLD_COUNT)}
          loading={loading}
          emptyVariant={filterMonth ? 'no-results' : 'default'}
          emptyTitle={filterMonth ? `No overrides in ${filterMonthLabel}` : 'No calendar overrides'}
          emptyMessage={filterMonth
            ? 'Try a different month or clear the filter.'
            : 'Add day-type overrides for holidays, exams, and special events.'}
          emptyAction={filterMonth ? (
            <Button variant="secondary" size="sm" onClick={() => setFilterMonth('')}>
              Clear filter
            </Button>
          ) : undefined}
          keyExtractor={(row) => row.id}
          renderMobileCard={(row) => (
            <div className="bg-surface p-4 rounded-2xl border border-hairline space-y-3">
              <div className="flex justify-between items-start gap-2">
                <div>
                  <div className="text-sm font-semibold text-ink tabular-nums">
                    {formatUtcDisplayDate(row.startDate, false)} 
                    {row.startDate !== row.endDate && ` - ${formatUtcDisplayDate(row.endDate, false)}`}
                  </div>
                  <div className="text-xs text-ink-muted mt-0.5">{row.reason || 'No reason provided'}</div>
                </div>
                {getStatusBadge(row.status)}
              </div>
              <div className="flex justify-end gap-3 pt-2 border-t border-hairline">
                <button 
                  onClick={(e) => { e.stopPropagation(); openEditModal(row); }}
                  className="text-xs font-semibold text-blue-700 hover:text-blue-800 cursor-pointer"
                >
                  Edit
                </button>
                <button 
                  onClick={(e) => { e.stopPropagation(); handleDeleteClick(row); }}
                  className="text-xs font-semibold text-red-700 hover:text-red-800 cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          )}
        />
        <FoldToggle
          isExpanded={showAllOverrides}
          onToggle={() => setShowAllOverrides((prev) => !prev)}
          totalCount={overrides.length}
          visibleCount={OVERRIDE_FOLD_COUNT}
          noun="overrides"
        />
      </div>
      )}

      {/* Calendar month view */}
      {viewMode === 'calendar' && (
        <div className="bg-surface border border-hairline rounded-2xl p-4 sm:p-5">
          {calendarLoading ? (
            <div className="py-16">
              <PanelSpinner label="Loading calendar" />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-7 mb-1">
                {WEEKDAY_LABELS.map((label, i) => (
                  <div
                    key={label}
                    className={`h-8 flex items-center justify-center text-xs font-semibold ${i === 6 ? 'text-ink-subtle' : 'text-ink-muted'}`}
                  >
                    {label}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {buildMonthGrid(displayYear, displayMonth0, getLocalTodayStr()).map((cell) => {
                  const overlay = overrideByDay[cell.ymd];
                  const status = effectiveStatus(cell.ymd);
                  const isToday = cell.isToday;

                  let cellClass = 'text-ink';
                  if (status === 'HOLIDAY') cellClass = 'bg-red-50 text-red-700';
                  else if (status === 'VACATION') cellClass = 'bg-blue-50 text-blue-800';
                  else if (status === 'WORKING' && overlay) cellClass = 'bg-emerald-50 text-emerald-800';
                  if (!cell.inMonth) cellClass += ' opacity-40';
                  if (isToday) cellClass += ' ring-2 ring-blue-400 ring-inset';

                  const dotClass = overlay
                    ? overlay.status === 'HOLIDAY'
                      ? 'bg-red-500'
                      : overlay.status === 'VACATION'
                        ? 'bg-blue-500'
                        : 'bg-emerald-500'
                    : '';

                  const tooltip = overlay
                    ? `${overlay.status}${overlay.reason ? ` — ${overlay.reason}` : ''}`
                    : status === 'HOLIDAY'
                      ? 'Sunday (holiday by default)'
                      : 'Working day (default)';

                  return (
                    <button
                      key={cell.ymd}
                      type="button"
                      onClick={() => handleCalendarDayClick(cell.ymd)}
                      title={tooltip}
                      className={`relative min-h-16 sm:min-h-20 rounded-xl border border-hairline/70 p-1.5 flex flex-col items-start justify-between gap-1 transition-colors hover:border-blue-300 cursor-pointer ${cellClass}`}
                    >
                      <span className={`text-xs font-semibold tabular-nums ${isToday ? 'text-blue-700' : ''}`}>{cell.day}</span>
                      {overlay && (
                        <span className="w-full text-2xs leading-tight line-clamp-2 text-left">
                          {overlay.reason || overlay.status}
                        </span>
                      )}
                      {overlay && (
                        <span className={`absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full ${dotClass}`} aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="mt-4 pt-3 border-t border-hairline flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-red-500" aria-hidden="true" /> Holiday</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-500" aria-hidden="true" /> Vacation</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" aria-hidden="true" /> Working-day override</span>
                <span className="ml-auto">Sundays are holidays by default. Click a day to add or edit an override.</span>
              </div>
            </>
          )}
        </div>
      )}

      {/* Add/Edit Modal */}
      <ModalShell
        isOpen={showModal}
        onClose={() => !isSubmitting && setShowModal(false)}
        title={editMode ? 'Edit Override' : 'Add Override'}
        size="sm"
        disableClose={isSubmitting}
      >
        <form onSubmit={handleFormSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-ink mb-1.5">Status Type</label>
            <Select
              value={formData.status}
              onChange={(val) => setFormData({...formData, status: val})}
              options={[
                { value: 'WORKING', label: 'Working Day' },
                { value: 'HOLIDAY', label: 'Holiday' },
                { value: 'VACATION', label: 'Vacation' },
              ]}
              ariaLabel="Status Type"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5">Start Date</label>
              <DatePicker
                value={formData.startDate}
                onChange={(ymd) => setFormData({...formData, startDate: ymd})}
                min={editMode ? undefined : getLocalTodayStr()}
                ariaLabel="Start Date"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5">
                End Date
              </label>
              <DatePicker
                value={formData.status === 'VACATION' ? formData.endDate : formData.startDate}
                onChange={(ymd) => setFormData({...formData, endDate: ymd})}
                disabled={formData.status !== 'VACATION'}
                min={formData.startDate || undefined}
                ariaLabel="End Date"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-ink mb-1.5">
              Reason / Occasion {['HOLIDAY', 'VACATION'].includes(formData.status) && <span className="text-red-500">*</span>}
            </label>
            <input
              type="text"
              value={formData.reason}
              onChange={(e) => setFormData({...formData, reason: e.target.value})}
              className="w-full px-3.5 py-2.5 bg-surface-subtle border border-hairline rounded-xl text-sm text-ink focus:bg-surface focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none"
              placeholder={formData.status === 'WORKING' ? 'Optional reason...' : 'e.g., Summer Vacation, Diwali'}
              required={['HOLIDAY', 'VACATION'].includes(formData.status)}
            />
          </div>

          <div className="pt-3 border-t border-hairline flex justify-end gap-2.5">
            <Button variant="secondary" onClick={() => setShowModal(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              Save Override
            </Button>
          </div>
        </form>
      </ModalShell>

      {/* Delete Confirmation */}
      <ConfirmDialog 
        isOpen={showDeleteConfirm}
        onCancel={() => !isSubmitting && setShowDeleteConfirm(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Calendar Override"
        message={`Are you sure you want to delete the override for ${selectedToDelete?.reason || 'this date range'}? The affected dates will revert to their default status.`}
        confirmText="Delete Override"
        isDestructive={true}
      />
    </div>
  );
}
