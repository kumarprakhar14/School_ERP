import { useState, useEffect } from 'react';
import academicCalendarApi from '../../services/api/academicCalendar';
import { Plus, Edit2, Trash2, Info } from 'lucide-react';
import { toast } from 'sonner';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import ResponsiveTable from '../../components/ui/ResponsiveTable';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import ModalShell from '../../components/ui/ModalShell';
import FoldToggle from '../../components/ui/FoldToggle';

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
            <input 
              type="month"
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="px-3.5 py-2 bg-surface border border-hairline rounded-xl text-sm text-ink focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
            />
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

      {/* Table */}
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
            <select
              value={formData.status}
              onChange={(e) => setFormData({...formData, status: e.target.value})}
              className="w-full px-3.5 py-2.5 bg-surface-subtle border border-hairline rounded-xl text-sm text-ink focus:bg-surface focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none"
              required
            >
              <option value="WORKING">Working Day</option>
              <option value="HOLIDAY">Holiday</option>
              <option value="VACATION">Vacation</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5">Start Date</label>
              <input
                type="date"
                value={formData.startDate}
                onChange={(e) => setFormData({...formData, startDate: e.target.value})}
                className="w-full px-3.5 py-2.5 bg-surface-subtle border border-hairline rounded-xl text-sm text-ink focus:bg-surface focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none"
                required
                min={editMode ? undefined : (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })()}
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5">
                End Date
              </label>
              <input
                type="date"
                value={formData.status === 'VACATION' ? formData.endDate : formData.startDate}
                onChange={(e) => setFormData({...formData, endDate: e.target.value})}
                className="w-full px-3.5 py-2.5 bg-surface-subtle border border-hairline rounded-xl text-sm text-ink focus:bg-surface focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none disabled:opacity-60"
                required
                disabled={formData.status !== 'VACATION'}
                min={formData.startDate}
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
