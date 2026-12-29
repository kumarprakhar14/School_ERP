import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api';
import useAuthStore from '../store/authStore';
import { toast } from 'sonner';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import SegmentedTabs from '../components/ui/SegmentedTabs';
import ModalShell from '../components/ui/ModalShell';
import EmptyState from '../components/ui/EmptyState';
import RoleGuideButton from '../components/ui/RoleGuideButton';
import { PanelSpinner } from '../components/ui/Spinner';
import { TableSkeleton } from '../components/ui/Skeleton';
import { Plus, Clock, BookOpen, User, X, Check, Trash2, Edit3, Users, GraduationCap, Calendar, AlertTriangle } from 'lucide-react';

export default function TimeTable() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [timetable, setTimetable] = useState([]);
  const [classes, setClasses] = useState([]);
  const [classesLoaded, setClassesLoaded] = useState(false);
  const [subjects, setSubjects] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [timetableLoading, setTimetableLoading] = useState(false);
  const [timetableError, setTimetableError] = useState(false);

  // View mode: 'class' or 'teacher' (admin only)
  const [viewMode, setViewMode] = useState('class');

  // Filters
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [selectedTeacherId, setSelectedTeacherId] = useState('');

  // Inline cell editor state
  const [editingCell, setEditingCell] = useState(null); // { day, periodId, entry? }
  const [cellFormData, setCellFormData] = useState({ subjectId: '', teacherId: '' });
  const [cellSaving, setCellSaving] = useState(false);
  const popoverRef = useRef(null);

  // Modals (Subject & Period management only)
  const [showSubjectModal, setShowSubjectModal] = useState(false);
  const [showPeriodModal, setShowPeriodModal] = useState(false);
  const [showEditPeriodModal, setShowEditPeriodModal] = useState(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [subjectData, setSubjectData] = useState({ name: '', code: '' });
  const [periodData, setPeriodData] = useState({ name: '', startTime: '', endTime: '' });

  const days = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  const dayLabels = { MONDAY: 'Mon', TUESDAY: 'Tue', WEDNESDAY: 'Wed', THURSDAY: 'Thu', FRIDAY: 'Fri', SATURDAY: 'Sat' };

  // Close popover on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setEditingCell(null);
      }
    };
    if (editingCell) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [editingCell]);

  // Close popover on Escape
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape') setEditingCell(null);
    };
    if (editingCell) {
      document.addEventListener('keydown', handleEscape);
    }
    return () => document.removeEventListener('keydown', handleEscape);
  }, [editingCell]);

  const fetchInitialData = async () => {
    try {
      if (user?.role === 'ADMIN') {
        const [clsRes, subRes, perRes, teaRes] = await Promise.all([
          api.get('/classes'),
          api.get('/timetable/subjects'),
          api.get('/timetable/periods'),
          api.get('/users?role=TEACHER')
        ]);
        setClasses(clsRes.data);
        setSubjects(subRes.data);
        setPeriods(perRes.data);
        setTeachers(teaRes.data);
        setClassesLoaded(true);
      } else {
        const [perRes] = await Promise.all([api.get('/timetable/periods')]);
        setPeriods(perRes.data);
      }
    } catch (error) {
      console.error('Failed to fetch initial data', error);
      toast.error('Failed to load timetable data');
    } finally {
      setLoading(false);
    }
  };

  const fetchTimetable = async (params = {}) => {
    setTimetableLoading(true);
    setTimetableError(false);
    try {
      const queryParams = new URLSearchParams();
      if (params.classId) queryParams.append('classId', params.classId);
      if (params.sectionId) queryParams.append('sectionId', params.sectionId);
      if (params.teacherId) queryParams.append('teacherId', params.teacherId);
      const res = await api.get(`/timetable?${queryParams.toString()}`);
      setTimetable(res.data);
    } catch (error) {
      console.error('Failed to fetch timetable', error);
      setTimetableError(true);
      toast.error("Couldn't load the timetable");
    } finally {
      setTimetableLoading(false);
    }
  };

  const refetchTimetable = () => {
    if (user?.role === 'STUDENT' || user?.role === 'TEACHER') {
      fetchTimetable();
    } else if (viewMode === 'class') {
      fetchTimetable({ classId: selectedClassId, sectionId: selectedSectionId });
    } else {
      fetchTimetable({ teacherId: selectedTeacherId });
    }
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

  // Fetch timetable based on view mode and filters
  useEffect(() => {
    if (user?.role === 'STUDENT' || user?.role === 'TEACHER') {
      fetchTimetable();
    } else if (viewMode === 'class' && selectedClassId) {
      fetchTimetable({ classId: selectedClassId, sectionId: selectedSectionId });
    } else if (viewMode === 'teacher' && selectedTeacherId) {
      fetchTimetable({ teacherId: selectedTeacherId });
    } else {
      setTimetable([]);
      setTimetableError(false);
    }
  }, [selectedClassId, selectedSectionId, selectedTeacherId, viewMode, user?.role]);

  // --- Inline cell editing handlers (class view only) ---

  const handleCellClick = (day, periodId, entry, e) => {
    if (user?.role !== 'ADMIN') return;
    if (viewMode !== 'class') return; // No inline editing in teacher view
    if (!selectedClassId || !selectedSectionId) return;

    const rect = e?.currentTarget?.getBoundingClientRect?.() || null;
    setEditingCell({ day, periodId, entry: entry || null, rect });
    setCellFormData({
      subjectId: entry?.subjectId || '',
      teacherId: entry?.teacherId || ''
    });
  };

  const handleCellSave = async () => {
    if (!editingCell || !cellFormData.subjectId || !cellFormData.teacherId) return;
    setCellSaving(true);
    const payload = {
      classId: selectedClassId,
      sectionId: selectedSectionId,
      subjectId: cellFormData.subjectId,
      teacherId: cellFormData.teacherId,
      periodId: editingCell.periodId,
      dayOfWeek: editingCell.day
    };
    try {
      if (editingCell.entry) {
        await api.put(`/timetable/${editingCell.entry.id}`, payload);
      } else {
        await api.post('/timetable', payload);
      }
      toast.success(editingCell.entry ? 'Entry updated' : 'Entry added');
      setEditingCell(null);
      fetchTimetable({ classId: selectedClassId, sectionId: selectedSectionId });
    } catch (error) {
      console.error(error);
      // Provide context-aware messages for conflict errors (unique constraint violations)
      if (error.response?.status === 409) {
        const dayFormatted = editingCell.day.charAt(0) + editingCell.day.slice(1).toLowerCase();
        const teacherName = teachers.find(t => t.teacherProfile?.id === cellFormData.teacherId)?.name || 'This teacher';
        const periodName = periods.find(p => p.id === editingCell.periodId)?.name || 'this period';
        
        const serverMsg = error.response?.data?.message || '';
        if (serverMsg.toLowerCase().includes('teacher')) {
          toast.error(`${teacherName} is already assigned to another class during ${periodName} on ${dayFormatted}.`);
        } else {
          toast.error(`This slot already has an entry for ${periodName} on ${dayFormatted}. Remove it first.`);
        }
      } else {
        toast.error(error.response?.data?.message || 'Failed to save entry');
      }
    } finally {
      setCellSaving(false);
    }
  };

  const handleCellDelete = () => {
    if (!editingCell?.entry) return;
    setDeleteTarget(editingCell.entry.id);
    setShowDeleteConfirm(true);
    setEditingCell(null);
  };

  // --- Subject/Period management ---

  const handleCreateSubject = async (e) => {
    e.preventDefault();
    try {
      await api.post('/timetable/subjects', subjectData);
      setShowSubjectModal(false);
      setSubjectData({ name: '', code: '' });
      fetchInitialData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to create subject');
    }
  };

  const handleCreatePeriod = async (e) => {
    e.preventDefault();
    try {
      await api.post('/timetable/periods', periodData);
      setShowPeriodModal(false);
      setPeriodData({ name: '', startTime: '', endTime: '' });
      fetchInitialData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to create period');
    }
  };

  const handleEditPeriod = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/timetable/periods/${showEditPeriodModal.id}`, periodData);
      setShowEditPeriodModal(null);
      setPeriodData({ name: '', startTime: '', endTime: '' });
      fetchInitialData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to update period');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/timetable/${deleteTarget}`);
      toast.success('Entry deleted successfully');
      if (viewMode === 'class') {
        fetchTimetable({ classId: selectedClassId, sectionId: selectedSectionId });
      } else {
        fetchTimetable({ teacherId: selectedTeacherId });
      }
    } catch (error) {
      console.error(error);
      toast.error('Failed to delete entry');
    } finally {
      setShowDeleteConfirm(false);
      setDeleteTarget(null);
    }
  };

  const getEntries = (day, periodId) => {
    return timetable.filter(t => t.dayOfWeek === day && t.periodId === periodId);
  };

  const getCollidingTeacherIds = (entries) => {
    const counts = new Map();
    entries.forEach(entry => {
      const teacherKey = entry.teacherId || entry.teacher?.id || entry.teacher?.user?.id;
      if (!teacherKey) return;
      counts.set(teacherKey, (counts.get(teacherKey) || 0) + 1);
    });
    const colliding = new Set();
    counts.forEach((count, key) => {
      if (count > 1) colliding.add(key);
    });
    return colliding;
  };

  const isCellEditing = (day, periodId) => {
    return editingCell?.day === day && editingCell?.periodId === periodId;
  };

  const isAdmin = user?.role === 'ADMIN';
  const canEdit = isAdmin && viewMode === 'class' && selectedClassId && selectedSectionId;

  // Switch view mode and reset filters
  const switchViewMode = (mode) => {
    if (mode === viewMode) return;
    setViewMode(mode);
    setEditingCell(null);
    setTimetable([]);
    // Don't reset filters — just let the useEffect handle the fetch
  };

  // Determine if a selection has been made for the active view
  const hasSelection = viewMode === 'class' ? !!selectedClassId : !!selectedTeacherId;

  // Get the selected teacher's name for the header
  const selectedTeacherName = selectedTeacherId
    ? teachers.find(t => t.teacherProfile?.id === selectedTeacherId)?.name
    : null;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Time Table"
        subtitle={canEdit ? 'Click any cell to assign or edit a class period.' : 'Manage and view weekly class schedules.'}
        actions={
          isAdmin && (
            <>
              <Button variant="secondary" onClick={() => setShowSubjectModal(true)}>
                <Plus className="w-4 h-4" /> Subject
              </Button>
              <Button variant="secondary" onClick={() => setShowPeriodModal(true)}>
                <Plus className="w-4 h-4" /> Period
              </Button>
            </>
          )
        }
      />

      {/* View Mode Toggle + Filters */}
      {isAdmin && (
        <div className="bg-surface p-4 rounded-2xl border border-hairline space-y-4">
          <SegmentedTabs
            value={viewMode}
            onChange={switchViewMode}
            tabs={[
              { value: 'class', label: 'Class View', icon: GraduationCap },
              { value: 'teacher', label: 'Teacher View', icon: Users },
            ]}
          />

          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
            {viewMode === 'class' ? (
              <>
                <select
                  value={selectedClassId}
                  onChange={e => { setSelectedClassId(e.target.value); setSelectedSectionId(''); setEditingCell(null); }}
                  className="border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none w-full sm:w-48"
                >
                  <option value="">Select Class...</option>
                  {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <select
                  value={selectedSectionId}
                  onChange={e => { setSelectedSectionId(e.target.value); setEditingCell(null); }}
                  disabled={!selectedClassId}
                  className="border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none w-full sm:w-48 disabled:opacity-50"
                >
                  <option value="">Select Section...</option>
                  {selectedClassId && classes.find(c => c.id === selectedClassId)?.sections?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                {canEdit && (
                  <Badge tone="primary" className="ml-auto">
                    <Edit3 className="w-3 h-3" /> Click any cell to edit
                  </Badge>
                )}
              </>
            ) : (
              <>
                <select
                  value={selectedTeacherId}
                  onChange={e => { setSelectedTeacherId(e.target.value); setEditingCell(null); }}
                  className="border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none w-full sm:w-64"
                >
                  <option value="">Select Teacher...</option>
                  {teachers.filter(t => t.teacherProfile?.id).map(t => <option key={t.id} value={t.teacherProfile.id}>{t.name}</option>)}
                </select>
                {selectedTeacherName && (
                  <Badge tone="primary" className="ml-auto">
                    <User className="w-3 h-3" /> {selectedTeacherName}'s schedule
                  </Badge>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Main Grid */}
      {loading ? (
        <TableSkeleton rows={6} columns={7} />
      ) : (
        (!hasSelection && isAdmin) ? (
          classesLoaded && classes.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              variant="first-use"
              title="No classes yet"
              description="Timetables are built from your class list. Add classes in Academics first."
              action={<Button size="sm" onClick={() => navigate('/academics')}>Go to Academics</Button>}
              secondaryAction={<RoleGuideButton />}
            />
          ) : (
            <EmptyState
              icon={Calendar}
              title={viewMode === 'class' ? 'Select a class to view the timetable' : 'Select a teacher to view their schedule'}
              description="Choose a class, section, or faculty member from the toolbar above."
            />
          )
        ) : timetableLoading ? (
          <PanelSpinner label="Loading timetable" />
        ) : timetableError ? (
          <EmptyState
            bare
            variant="error"
            icon={AlertTriangle}
            title="Couldn't load the timetable"
            description="This is usually temporary — check your connection and try again."
            onRetry={refetchTimetable}
          />
        ) : (
          <div className="bg-surface rounded-2xl border border-hairline overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse min-w-table table-fixed">
              <colgroup>
                <col className="w-32" />
                {days.map(day => <col key={day} />)}
              </colgroup>
              <thead>
                <tr className="bg-surface-subtle border-b border-hairline">
                  <th className="p-3.5 font-semibold text-ink-muted text-xs text-center sticky left-0 z-10 bg-surface-subtle">
                    <div className="flex items-center justify-center gap-1.5 uppercase tracking-wider">
                      <Clock className="w-3.5 h-3.5" />
                      Period
                    </div>
                  </th>
                  {days.map(day => (
                    <th key={day} className="p-3.5 font-semibold text-ink text-xs text-center">
                      <div className="text-xs text-ink-muted uppercase tracking-wider">{dayLabels[day]}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {periods.map(period => (
                  <tr key={period.id} className="group/row">
                    {/* Period label cell */}
                    <td className="p-3.5 text-center relative group/period bg-surface sticky left-0 z-10">
                      <div className="font-semibold text-ink text-sm">{period.name}</div>
                      <div className="text-xs text-ink-muted mt-1 font-mono tabular-nums">{period.startTime} - {period.endTime}</div>
                      {isAdmin && (
                        <button 
                          onClick={() => { setPeriodData({ name: period.name, startTime: period.startTime, endTime: period.endTime }); setShowEditPeriodModal(period); }}
                          className="absolute top-2 right-2 p-1 text-blue-600 hover:bg-blue-50 rounded opacity-0 group-hover/period:opacity-100 transition-opacity cursor-pointer"
                          title="Edit Period"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>

                    {/* Day cells */}
                    {days.map(day => {
                      const entries = getEntries(day, period.id);
                      const collidingTeacherIds = getCollidingTeacherIds(entries);
                      const isEditing = isCellEditing(day, period.id);

                      if (viewMode === 'teacher') {
                        const hasTeacherCollision = entries.length > 1;
                        return (
                          <td key={`${period.id}-${day}`} className="p-1.5 align-top">
                            {entries.length > 0 ? (
                              <div className="space-y-1.5">
                                {entries.map((entry, idx) => (
                                  <div
                                    key={entry.id || `${period.id}-${day}-${idx}`}
                                    className={`p-2.5 rounded-xl border min-h-cell overflow-hidden ${
                                      hasTeacherCollision
                                        ? 'bg-red-50 border-red-200 ring-1 ring-red-200'
                                        : 'bg-blue-50/70 border-blue-200'
                                    }`}
                                  >
                                    {hasTeacherCollision && (
                                      <span className="inline-block mb-1 px-1.5 py-0.5 rounded bg-red-100 text-red-800 text-2xs font-bold uppercase tracking-wide">
                                        Collision
                                      </span>
                                    )}
                                    <div className={`font-semibold text-sm mb-1 truncate ${hasTeacherCollision ? 'text-red-900' : 'text-blue-900'}`}>
                                      {entry.class?.name}{entry.section ? ` - ${entry.section.name}` : ''}
                                    </div>
                                    <div className={`text-xs flex items-center truncate ${hasTeacherCollision ? 'text-red-800' : 'text-blue-800/80'}`}>
                                      <BookOpen className="w-3 h-3 mr-1 flex-shrink-0" />
                                      <span className="truncate">{entry.subject?.name || '-'}</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="h-full min-h-cell rounded-xl border border-dashed border-hairline bg-surface-subtle/60 flex items-center justify-center text-ink-subtle text-xs">
                                Free
                              </div>
                            )}
                          </td>
                        );
                      }

                      return (
                        <td key={`${period.id}-${day}`} className="p-1.5 align-top relative">
                          {entries.length > 0 ? (
                            <div className="space-y-1.5">
                              {entries.map((entry, idx) => {
                                const teacherKey = entry.teacherId || entry.teacher?.id || entry.teacher?.user?.id;
                                const isCollision = Boolean(teacherKey && collidingTeacherIds.has(teacherKey));
                                const isEntryEditing = isEditing && (!editingCell?.entry || editingCell.entry.id === entry.id);
                                return (
                                  <div
                                    key={entry.id || `${period.id}-${day}-${idx}`}
                                    onClick={(e) => handleCellClick(day, period.id, entry, e)}
                                    className={`
                                      p-2.5 rounded-xl border min-h-cell overflow-hidden
                                      transition-colors duration-150
                                      ${isCollision
                                        ? 'bg-red-50 border-red-200 ring-1 ring-red-200'
                                        : 'bg-blue-50/70 border-blue-200'
                                      }
                                      ${canEdit
                                        ? 'cursor-pointer hover:border-blue-400'
                                        : ''
                                      }
                                      ${isEntryEditing ? 'ring-2 ring-blue-500 border-blue-400' : ''}
                                    `}
                                  >
                                    {isCollision && (
                                      <span className="inline-block mb-1 px-1.5 py-0.5 rounded bg-red-100 text-red-800 text-2xs font-bold uppercase tracking-wide">
                                        Teacher Collision
                                      </span>
                                    )}
                                    <div className={`font-semibold text-sm mb-1 truncate ${isCollision ? 'text-red-900' : 'text-blue-900'}`}>{entry.subject?.name || '-'}</div>
                                    {user?.role !== 'TEACHER' && (
                                      <div className={`text-xs flex items-center mb-0.5 truncate ${isCollision ? 'text-red-800' : 'text-blue-800/80'}`}><User className="w-3 h-3 mr-1 flex-shrink-0" /><span className="truncate">{entry.teacher?.user?.name || '-'}</span></div>
                                    )}
                                    {user?.role !== 'STUDENT' && (
                                      <div className={`text-xs flex items-center truncate ${isCollision ? 'text-red-800' : 'text-blue-800/80'}`}><BookOpen className="w-3 h-3 mr-1 flex-shrink-0" /><span className="truncate">{entry.class?.name}{entry.section ? ` - ${entry.section.name}` : ''}</span></div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div
                              onClick={(e) => handleCellClick(day, period.id, null, e)}
                              className={`
                                h-full min-h-cell rounded-xl border border-dashed flex items-center justify-center
                                transition-colors duration-150
                                ${canEdit
                                  ? 'cursor-pointer border-hairline bg-surface-subtle/60 hover:border-blue-400 hover:bg-blue-50/40 group/cell'
                                  : 'border-hairline bg-surface-subtle/60 text-ink-subtle text-xs'
                                }
                                ${isEditing ? 'ring-2 ring-blue-500 border-blue-400 bg-blue-50/40' : ''}
                              `}
                            >
                              {canEdit ? (
                                <div className="flex flex-col items-center gap-1 text-ink-subtle group-hover/cell:text-blue-700 transition-colors">
                                  <Plus className="w-4 h-4" />
                                  <span className="text-2xs font-semibold uppercase tracking-wider opacity-0 group-hover/cell:opacity-100 transition-opacity">Add</span>
                                </div>
                              ) : (
                                <span>Free</span>
                              )}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {periods.length === 0 && (
                  <tr><td colSpan={7} className="p-8 text-center text-ink-muted text-sm">No time table found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* Portal popover editor */}
      {editingCell && createPortal(
        (() => {
          const rect = editingCell.rect;
          const popoverWidth = 256;
          const estimatedHeight = 236;
          const left = rect
            ? Math.min(
                Math.max(12, rect.left + rect.width / 2 - popoverWidth / 2),
                window.innerWidth - popoverWidth - 12
              )
            : Math.max(12, (window.innerWidth - popoverWidth) / 2);
          const fitsBelow = rect ? rect.bottom + estimatedHeight + 12 <= window.innerHeight : true;
          const top = rect
            ? (fitsBelow ? rect.bottom + 6 : Math.max(12, rect.top - estimatedHeight - 6))
            : 120;

          return (
            <div
              ref={popoverRef}
              className="fixed z-popover w-64 bg-surface rounded-2xl shadow-popover overflow-hidden animate-in fade-in zoom-in-95 duration-150"
              style={{ top: `${top}px`, left: `${left}px` }}
              onClick={e => e.stopPropagation()}
            >
              <div className="px-3.5 py-2.5 bg-surface-subtle border-b border-hairline flex items-center justify-between">
                <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
                  {dayLabels[editingCell.day]} · {periods.find(p => p.id === editingCell.periodId)?.name || ''}
                </span>
                <button onClick={() => setEditingCell(null)} className="p-0.5 text-ink-muted hover:text-ink rounded cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="p-3.5 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1">Subject</label>
                  <select
                    value={cellFormData.subjectId}
                    onChange={e => setCellFormData({ ...cellFormData, subjectId: e.target.value })}
                    className="w-full border border-hairline bg-surface-subtle rounded-xl p-2 text-sm text-ink focus:bg-surface focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none"
                    autoFocus
                  >
                    <option value="">Select Subject...</option>
                    {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1">Teacher</label>
                  <select
                    value={cellFormData.teacherId}
                    onChange={e => setCellFormData({ ...cellFormData, teacherId: e.target.value })}
                    className="w-full border border-hairline bg-surface-subtle rounded-xl p-2 text-sm text-ink focus:bg-surface focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none"
                  >
                    <option value="">Select Teacher...</option>
                    {teachers.filter(t => t.teacherProfile?.id).map(t => <option key={t.id} value={t.teacherProfile.id}>{t.name}</option>)}
                  </select>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Button
                    onClick={handleCellSave}
                    loading={cellSaving}
                    disabled={!cellFormData.subjectId || !cellFormData.teacherId}
                    size="sm"
                    className="flex-1"
                  >
                    {!cellSaving && <Check className="w-3.5 h-3.5" />}
                    {editingCell.entry ? 'Update' : 'Save'}
                  </Button>
                  {editingCell.entry && (
                    <button
                      onClick={handleCellDelete}
                      className="flex items-center justify-center p-2 text-red-700 hover:bg-red-50 border border-red-200 rounded-lg transition-colors cursor-pointer"
                      title="Delete entry"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })(),
        document.body
      )}

      {/* ADD SUBJECT MODAL */}
      <ModalShell
        isOpen={showSubjectModal}
        onClose={() => setShowSubjectModal(false)}
        title="Add Subject"
        size="sm"
      >
        <form onSubmit={handleCreateSubject} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-ink mb-1.5">Subject Name</label>
            <input required type="text" value={subjectData.name} onChange={e => setSubjectData({...subjectData, name: e.target.value})} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" placeholder="e.g. Mathematics" />
          </div>
          <div>
            <label className="block text-sm font-semibold text-ink mb-1.5">Subject Code (Optional)</label>
            <input type="text" value={subjectData.code} onChange={e => setSubjectData({...subjectData, code: e.target.value})} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm font-mono text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" placeholder="e.g. MAT101" />
          </div>
          <Button type="submit" className="w-full">Create Subject</Button>
        </form>
      </ModalShell>

      {/* ADD PERIOD MODAL */}
      <ModalShell
        isOpen={showPeriodModal}
        onClose={() => setShowPeriodModal(false)}
        title="Add Period"
        size="sm"
      >
        <form onSubmit={handleCreatePeriod} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-ink mb-1.5">Period Name</label>
            <input required type="text" value={periodData.name} onChange={e => setPeriodData({...periodData, name: e.target.value})} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" placeholder="e.g. Period 1, Lunch Break" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5">Start Time</label>
              <input required type="time" value={periodData.startTime} onChange={e => setPeriodData({...periodData, startTime: e.target.value})} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5">End Time</label>
              <input required type="time" value={periodData.endTime} onChange={e => setPeriodData({...periodData, endTime: e.target.value})} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" />
            </div>
          </div>
          <Button type="submit" className="w-full">Create Period</Button>
        </form>
      </ModalShell>

      {/* EDIT PERIOD MODAL */}
      <ModalShell
        isOpen={Boolean(showEditPeriodModal)}
        onClose={() => setShowEditPeriodModal(null)}
        title="Edit Period"
        size="sm"
      >
        <form onSubmit={handleEditPeriod} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-ink mb-1.5">Period Name</label>
            <input required type="text" value={periodData.name} onChange={e => setPeriodData({...periodData, name: e.target.value})} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5">Start Time</label>
              <input required type="time" value={periodData.startTime} onChange={e => setPeriodData({...periodData, startTime: e.target.value})} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5">End Time</label>
              <input required type="time" value={periodData.endTime} onChange={e => setPeriodData({...periodData, endTime: e.target.value})} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" />
            </div>
          </div>
          <Button type="submit" className="w-full">Save Changes</Button>
        </form>
      </ModalShell>

      {/* Delete Confirm Modal */}
      <ConfirmDialog
        isOpen={showDeleteConfirm}
        title="Delete Entry"
        message="Are you sure you want to delete this timetable entry?"
        confirmText="Delete"
        cancelText="Cancel"
        onConfirm={handleDeleteConfirm}
        onCancel={() => {
          setShowDeleteConfirm(false);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
