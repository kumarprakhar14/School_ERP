import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api';
import academicCalendarApi from '../services/api/academicCalendar';
import useAuthStore from '../store/authStore';
import { toast } from 'sonner';
import { Calendar, CheckCircle2, XCircle, Search, AlertTriangle, Users } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import RoleGuideButton from '../components/ui/RoleGuideButton';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';

const getLocalTodayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function Attendance() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [classes, setClasses] = useState([]);
  const [classesLoaded, setClassesLoaded] = useState(false);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [date, setDate] = useState(() => getLocalTodayStr());
  
  const [students, setStudents] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState({});
  const [studentsFetched, setStudentsFetched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [calendarStatus, setCalendarStatus] = useState(null);
  const [checkingCalendar, setCheckingCalendar] = useState(false);

  const isNonWorkingDay = Boolean(calendarStatus && calendarStatus.status !== 'WORKING');
  const isReadOnly = isLocked || isSaved || isNonWorkingDay;
  const nonWorkingMessage = isNonWorkingDay
    ? `Cannot mark attendance ${calendarStatus.status === 'VACATION' ? 'during vacation' : 'on a holiday'}${calendarStatus.reason ? ` (${calendarStatus.reason})` : ''}.`
    : '';

  const [teacherTimetable, setTeacherTimetable] = useState([]);

  const fetchTimetable = async () => {
    try {
      const res = await api.get('/timetable');
      setTeacherTimetable(res.data);
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || "Couldn't load the timetable");
    }
  };

  const fetchClasses = async () => {
    try {
      const res = await api.get('/classes');
      setClasses(res.data);
      setClassesLoaded(true);
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || "Couldn't load classes");
    }
  };

  const fetchMyAttendance = async () => {
    // For student view
  };

  useEffect(() => {
    if (user?.role === 'ADMIN') {
      fetchClasses();
    } else if (user?.role === 'TEACHER') {
      fetchClasses(); // To get student data
      fetchTimetable();
    } else if (user?.role === 'STUDENT') {
      fetchMyAttendance();
    }
  }, [user]);

  useEffect(() => {
    if (!date || (user?.role !== 'ADMIN' && user?.role !== 'TEACHER')) {
      setCalendarStatus(null);
      return;
    }

    let cancelled = false;
    setCheckingCalendar(true);
    academicCalendarApi.getStatusForDate(date)
      .then((res) => {
        if (!cancelled) {
          setCalendarStatus(res?.data || null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCalendarStatus(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setCheckingCalendar(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [date, user?.role]);

  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (hasUnsavedChanges && !isLocked && !isSaved && !isNonWorkingDay) {
        e.preventDefault();
        e.returnValue = 'You have unsaved or unlocked attendance. Are you sure you want to leave?';
        return e.returnValue;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges, isLocked, isSaved, isNonWorkingDay]);

  const handleFetchStudents = async () => {
    if (!selectedClassId) return;
    
    const cls = classes.find(c => c.id === selectedClassId);
    if (!cls) return;
    
    if (!selectedSectionId) {
      toast.error(cls.sections?.length > 0 ? 'Please select a section for this class.' : 'This class has no sections configured.');
      return;
    }

    setLoading(true);
    try {
      const studRes = await api.get(`/classes/sections/${selectedSectionId}/students`);
      const targetStudents = studRes.data || [];

      setStudents(targetStudents);
      setStudentsFetched(true);
      
      // Fetch existing attendance for this date
      const queryParams = new URLSearchParams({
        sectionId: selectedSectionId,
        date: date
      });
      
      const attRes = await api.get(`/attendance?${queryParams.toString()}`);
      const existingMap = {};
      let locked = false;
      let saved = false;

      attRes.data.forEach(r => {
        existingMap[r.studentId] = r.status;
        if (r.isLocked) locked = true;
        if (r.isSaved) saved = true;
      });
      
      setIsLocked(locked);
      setIsSaved(saved);
      setHasUnsavedChanges(false);

      // Pre-fill records
      const initialRecords = {};
      targetStudents.forEach(s => {
        initialRecords[s.userId] = existingMap[s.userId] || 'PRESENT';
      });
      setAttendanceRecords(initialRecords);
    } catch (error) {
      console.error(error);
      toast.error('Failed to fetch students or attendance');
    } finally {
      setLoading(false);
    }
  };

  const clearFetchedAttendance = () => {
    setStudents([]);
    setAttendanceRecords({});
    setStudentsFetched(false);
    setIsLocked(false);
    setIsSaved(false);
    setHasUnsavedChanges(false);
  };

  const executeStateUpdate = async (endpoint, successMsg) => {
    if (!selectedSectionId) {
      toast.error('Please select a section first.');
      return;
    }
    const payload = { sectionId: selectedSectionId, date };
    await api.put(`/attendance/${endpoint}`, payload);
    toast.success(successMsg);
    await handleFetchStudents();
  };

  const handleSave = async (shouldLock = false) => {
    if (!selectedSectionId) {
      toast.error('Please select a section first.');
      return;
    }
    if (isNonWorkingDay) {
      toast.error(nonWorkingMessage);
      return;
    }
    if (saving || checkingCalendar) return;
    setSaving(true);
    try {
      const records = Object.keys(attendanceRecords).map(studentId => ({
        studentId,
        status: attendanceRecords[studentId]
      }));
      
      const payload = {
        sectionId: selectedSectionId,
        date,
        records: Object.values(records),
        isLocked: false
      };

      await api.post('/attendance', payload);
      
      if (shouldLock) {
        await executeStateUpdate('lock', 'Attendance Locked!');
      } else {
        toast.success('Attendance saved temporarily! Remember to lock it.');
        await handleFetchStudents();
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to save attendance');
    } finally {
      setSaving(false);
    }
  };

  const handleStateUpdate = async (endpoint, successMsg) => {
    if (!selectedSectionId) {
      toast.error('Please select a section first.');
      return;
    }
    if (endpoint !== 'unlock' && isNonWorkingDay) {
      toast.error(nonWorkingMessage);
      return;
    }
    if (saving || (endpoint !== 'unlock' && checkingCalendar)) return;
    setSaving(true);
    try {
      await executeStateUpdate(endpoint, successMsg);
    } catch (error) {
      toast.error(error.response?.data?.message || `Failed to ${endpoint} attendance`);
    } finally {
      setSaving(false);
    }
  };

  const markAll = (status) => {
    if (isReadOnly) return;
    const newRecords = { ...attendanceRecords };
    Object.keys(newRecords).forEach(k => newRecords[k] = status);
    setAttendanceRecords(newRecords);
    setHasUnsavedChanges(true);
  };

  const updateRecord = (studentId, status) => {
    if (isReadOnly) return;
    setAttendanceRecords({...attendanceRecords, [studentId]: status});
    setHasUnsavedChanges(true);
  };

  if (user?.role === 'STUDENT') {
    return (
      <div className="max-w-3xl mx-auto">
        <EmptyState
          icon={Calendar}
          title="Student Attendance View Coming Soon"
          description="Your daily attendance summary is currently visible on your dashboard."
        />
      </div>
    );
  }

  // Brand-new school: no classes exist yet, so the picker below is a dead end
  // (empty dropdowns, disabled Fetch). Guide toward Academics instead. Gated on
  // classesLoaded so it never flashes while fetching or after a failed fetch
  // (the committed toast error handling wins).
  if (!loading && classesLoaded && classes.length === 0 && (user?.role === 'ADMIN' || user?.role === 'TEACHER')) {
    return (
      <div className="space-y-6 max-w-6xl mx-auto">
        <PageHeader
          title="Daily Attendance"
          subtitle="Select a class, section, and date to mark or finalize daily student attendance."
        />
        {user?.role === 'ADMIN' ? (
          <EmptyState
            icon={Calendar}
            variant="first-use"
            title="No classes yet"
            description="Attendance is marked per class section. Add classes and sections in Academics first."
            action={<Button size="sm" onClick={() => navigate('/academics')}>Go to Academics</Button>}
            secondaryAction={<RoleGuideButton />}
          />
        ) : (
          <EmptyState
            icon={Calendar}
            variant="first-use"
            title="No classes assigned"
            description="Your admin hasn't assigned any class sections to you yet. Once assigned, they'll appear here for attendance marking."
            secondaryAction={<RoleGuideButton />}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <PageHeader
        title="Daily Attendance"
        subtitle="Select a class, section, and date to mark or finalize daily student attendance."
      />

      <div className="bg-surface p-5 rounded-2xl border border-hairline flex flex-col sm:flex-row flex-wrap gap-4 items-start sm:items-end">
        {user?.role === 'ADMIN' ? (
          <>
            <div className="w-full sm:flex-1 sm:min-w-filter-md">
              <label className="block text-xs font-semibold text-ink-secondary mb-1.5">Class</label>
              <select 
                value={selectedClassId} 
                onChange={e => { setSelectedClassId(e.target.value); setSelectedSectionId(''); clearFetchedAttendance(); }}
                className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
              >
                <option value="">Select Class</option>
                {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            
            <div className="w-full sm:flex-1 sm:min-w-filter-md">
              <label className="block text-xs font-semibold text-ink-secondary mb-1.5">Section</label>
              <select 
                value={selectedSectionId} 
                onChange={e => { setSelectedSectionId(e.target.value); clearFetchedAttendance(); }}
                disabled={!selectedClassId}
                className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none disabled:opacity-50"
              >
                <option value="">Select Section</option>
                {(classes.find(c => c.id === selectedClassId)?.sections || []).map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          </>
        ) : user?.role === 'TEACHER' ? (
          <div className="w-full sm:flex-1 sm:min-w-filter-lg">
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">Assigned Classes</label>
            <select 
              value={selectedSectionId} 
              onChange={e => {
                const sectionId = e.target.value;
                setSelectedSectionId(sectionId);
                clearFetchedAttendance();
                const cls = classes.find(c => c.sections?.some(s => s.id === sectionId));
                setSelectedClassId(cls ? cls.id : '');
              }}
              className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
            >
              <option value="">Select Assigned Section...</option>
              {(() => {
                const dayName = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'][new Date(date + 'T00:00:00').getDay()];
                const todaysEntries = teacherTimetable.filter(t => t.dayOfWeek === dayName);
                
                const optionsMap = new Map();
                
                classes.forEach(c => {
                  (c.sections || []).forEach(s => {
                    if (s.teacherAssignments && s.teacherAssignments.some(ta => ta.teacher?.user?.id === user?.id)) {
                      optionsMap.set(s.id, `${c.name} - Section ${s.name} (Class Teacher)`);
                    }
                  });
                });
                
                todaysEntries.forEach(entry => {
                  if (!optionsMap.has(entry.sectionId)) {
                    const clsName = entry.class?.name || entry.section?.class?.name || 'Class';
                    const secName = entry.section?.name || '';
                    const subName = entry.subject?.name || '';
                    const label = secName
                      ? `${clsName} - Section ${secName}${subName ? ` (${subName})` : ''}`
                      : `${clsName}${subName ? ` (${subName})` : ''}`;
                    optionsMap.set(entry.sectionId, label);
                  }
                });
                
                return Array.from(optionsMap.entries()).map(([secId, label]) => (
                  <option key={secId} value={secId}>{label}</option>
                ));
              })()}
            </select>
          </div>
        ) : null}

        <div className="w-full sm:flex-1 sm:min-w-filter-md">
          <label className="block text-xs font-semibold text-ink-secondary mb-1.5">Date</label>
          <input 
            type="date" 
            max={getLocalTodayStr()}
            value={date} 
            onChange={e => { setDate(e.target.value); clearFetchedAttendance(); }}
            className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
          />
        </div>

        <Button
          onClick={handleFetchStudents}
          loading={loading}
          disabled={!selectedClassId || (classes.find(c => c.id === selectedClassId)?.sections?.length > 0 && !selectedSectionId)}
          className="w-full sm:w-auto"
        >
          {!loading && <Search className="w-4 h-4" />}
          {loading ? 'Loading...' : 'Fetch List'}
        </Button>
      </div>

      {isNonWorkingDay && (
        <div className={`p-4 rounded-2xl border flex items-start gap-3 ${
          calendarStatus.status === 'VACATION'
            ? 'bg-blue-50 border-blue-200 text-blue-900'
            : 'bg-red-50 border-red-200 text-red-900'
        }`}>
          <AlertTriangle className={`w-5 h-5 shrink-0 mt-0.5 ${
            calendarStatus.status === 'VACATION' ? 'text-blue-700' : 'text-red-700'
          }`} />
          <div className="text-sm">
            <p className="font-semibold">
              {calendarStatus.status === 'VACATION' ? 'Vacation' : 'Holiday'}
              {calendarStatus.reason ? ` — ${calendarStatus.reason}` : ''}
            </p>
            <p className="mt-0.5 opacity-90">
              {nonWorkingMessage} If classes are being held on this date, an admin can add a Working Day override in the Academic Calendar.
            </p>
          </div>
        </div>
      )}

      {students.length > 0 && (
        <div className="bg-surface rounded-2xl border border-hairline overflow-hidden">
          <div className="px-5 py-4 border-b border-hairline flex flex-col sm:flex-row justify-between items-start sm:items-center bg-surface-subtle gap-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="font-heading font-bold text-ink tabular-nums">
                Students ({students.length})
              </h3>
              {isSaved && <Badge tone="primary">Final Saved</Badge>}
              {isLocked && !isSaved && <Badge tone="warning">Locked</Badge>}
              {isNonWorkingDay && (
                <Badge tone={calendarStatus.status === 'VACATION' ? 'primary' : 'danger'}>
                  {calendarStatus.status}
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button disabled={isReadOnly} onClick={() => markAll('PRESENT')} className="px-3 py-1.5 text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors disabled:opacity-50 cursor-pointer">Mark All Present</button>
              <button disabled={isReadOnly} onClick={() => markAll('ABSENT')} className="px-3 py-1.5 text-xs font-semibold bg-red-50 text-red-800 border border-red-200 rounded-lg hover:bg-red-100 transition-colors disabled:opacity-50 cursor-pointer">Mark All Absent</button>
            </div>
          </div>
          
          <div className="divide-y divide-hairline/70">
            {students.map(s => (
              <div key={s.userId} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between hover:bg-surface-subtle/60 transition-colors gap-3">
                <div className="flex items-center">
                  <div className="w-9 h-9 rounded-full bg-surface-muted border border-hairline flex items-center justify-center font-heading font-bold text-sm text-ink-secondary mr-3.5 shrink-0">
                    {s.user?.name?.charAt(0) || 'S'}
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-ink">{s.user?.name}</p>
                    <p className="text-xs text-ink-muted font-mono mt-0.5">{s.user?.erpId}</p>
                  </div>
                </div>
                
                <div className="inline-flex bg-surface-muted border border-hairline p-1 rounded-xl self-start sm:self-auto">
                  <button 
                    onClick={() => updateRecord(s.userId, 'PRESENT')}
                    disabled={isReadOnly}
                    className={`flex items-center px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      attendanceRecords[s.userId] === 'PRESENT' 
                        ? 'bg-surface text-emerald-700 shadow-surface' 
                        : 'text-ink-muted hover:text-ink'
                    } disabled:opacity-60`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" /> Present
                  </button>
                  <button 
                    onClick={() => updateRecord(s.userId, 'ABSENT')}
                    disabled={isReadOnly}
                    className={`flex items-center px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      attendanceRecords[s.userId] === 'ABSENT' 
                        ? 'bg-surface text-red-700 shadow-surface' 
                        : 'text-ink-muted hover:text-ink'
                    } disabled:opacity-60`}
                  >
                    <XCircle className="w-3.5 h-3.5 mr-1.5" /> Absent
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="px-5 py-4 border-t border-hairline bg-surface-subtle flex flex-wrap justify-end gap-2.5">
            {!isLocked && !isSaved && (
              <Button variant="secondary" onClick={() => handleSave(false)} disabled={saving || checkingCalendar || isReadOnly}>
                {saving ? 'Saving...' : 'Save Draft'}
              </Button>
            )}
            {!isLocked && !isSaved && (
              <Button
                onClick={() => handleSave(true)}
                disabled={saving || checkingCalendar || isReadOnly}
                className="bg-amber-600 hover:bg-amber-700"
              >
                Lock Attendance
              </Button>
            )}
            {isLocked && !isSaved && (
              <>
                <Button variant="secondary" onClick={() => handleStateUpdate('unlock', 'Attendance Unlocked!')} disabled={saving}>
                  Unlock
                </Button>
                <Button onClick={() => handleStateUpdate('save', 'Attendance Finalized!')} disabled={saving || checkingCalendar || isNonWorkingDay}>
                  Final Save
                </Button>
              </>
            )}
            {isSaved && (
              <Button variant="secondary" disabled>
                Permanently Saved
              </Button>
            )}
          </div>
        </div>
      )}

      {studentsFetched && !loading && students.length === 0 && (
        <EmptyState
          icon={Users}
          title="No students in this section"
          description="Pick another section, or ask your admin to add students to this class."
        />
      )}
    </div>
  );
}
