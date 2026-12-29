import { useState, useEffect, useRef } from 'react';
import api from '../lib/api';
import useAuthStore from '../store/authStore';
import { toast } from 'sonner';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import ModalShell from '../components/ui/ModalShell';
import EmptyState from '../components/ui/EmptyState';
import FoldToggle from '../components/ui/FoldToggle';
import RoleGuideButton from '../components/ui/RoleGuideButton';
import { CardGridSkeleton } from '../components/ui/Skeleton';
import Spinner from '../components/ui/Spinner';
import { BookOpen, Plus, Users, Trash2, AlertTriangle } from 'lucide-react';

export default function Academics() {
  const { user } = useAuthStore();
  const [classes, setClasses] = useState([]);
  const [timetable, setTimetable] = useState([]);
  const [loading, setLoading] = useState(true);
  const [classesError, setClassesError] = useState(false);
  const [timetableError, setTimetableError] = useState(false);

  // Section Expansion State
  const SUBJECT_FOLD_COUNT = 6;
  const CLASS_FOLD_COUNT = 6;
  const STUDENT_FOLD_COUNT = 8;
  const [isSubjectsExpanded, setIsSubjectsExpanded] = useState(false);
  const [isClassesExpanded, setIsClassesExpanded] = useState(false);
  const [showAllSectionStudents, setShowAllSectionStudents] = useState(false);
  const [expandedSection, setExpandedSection] = useState(null);
  const [sectionStudents, setSectionStudents] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [sectionStudentsError, setSectionStudentsError] = useState(false);
  const sectionReqIdRef = useRef(0);

  // Modals
  const [showClassModal, setShowClassModal] = useState(false);
  const [showSectionModal, setShowSectionModal] = useState(null); // stores classId
  const [showEditClassModal, setShowEditClassModal] = useState(null); // stores class
  const [showEditSectionModal, setShowEditSectionModal] = useState(null); // stores section
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [className, setClassName] = useState('');
  const [sectionName, setSectionName] = useState('');

  const fetchStudentData = async () => {
    setLoading(true);
    try {
      const res = await api.get('/timetable');
      setTimetable(res.data);
      setTimetableError(false);
    } catch (error) {
      console.error('Failed to fetch student timetable', error);
      setTimetableError(true);
    } finally {
      setLoading(false);
    }
  };

  const fetchClasses = async () => {
    setLoading(true);
    try {
      const res = await api.get('/classes');
      setClasses(res.data);
      setClassesError(false);
    } catch (error) {
      console.error('Failed to fetch classes', error);
      setClassesError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'STUDENT') {
      fetchStudentData();
    } else {
      fetchClasses();
    }
  }, [user]);

  const loadSectionStudents = async (sectionId, reqId) => {
    setSectionStudents([]);
    setSectionStudentsError(false);
    setLoadingStudents(true);
    try {
      const res = await api.get(`/classes/sections/${sectionId}/students`);
      if (reqId !== sectionReqIdRef.current) return;
      setSectionStudents(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      if (reqId !== sectionReqIdRef.current) return;
      console.error('Failed to fetch students', error);
      setSectionStudents([]);
      setSectionStudentsError(true);
      toast.error('Failed to load students');
    } finally {
      if (reqId === sectionReqIdRef.current) {
        setLoadingStudents(false);
      }
    }
  };

  const handleSectionClick = async (sectionId) => {
    setShowAllSectionStudents(false);
    if (expandedSection === sectionId) {
      sectionReqIdRef.current += 1;
      setExpandedSection(null);
      setSectionStudents([]);
      setSectionStudentsError(false);
      setLoadingStudents(false);
      return;
    }
    const reqId = ++sectionReqIdRef.current;
    setExpandedSection(sectionId);
    await loadSectionStudents(sectionId, reqId);
  };

  const handleRetrySectionStudents = () => {
    if (!expandedSection) return;
    const reqId = ++sectionReqIdRef.current;
    loadSectionStudents(expandedSection, reqId);
  };

  const handleCreateClass = async (e) => {
    e.preventDefault();
    try {
      await api.post('/classes', { name: className });
      setClassName('');
      setShowClassModal(false);
      fetchClasses();
      toast.success('Class created successfully');
    } catch (error) {
      console.error(error);
      toast.error('Failed to create class');
    }
  };

  const handleCreateSection = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/classes/${showSectionModal}/sections`, { name: sectionName });
      setSectionName('');
      setShowSectionModal(null);
      fetchClasses();
      toast.success('Section created successfully');
    } catch (error) {
      console.error(error);
      toast.error('Failed to create section');
    }
  };

  const handleEditClass = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/classes/${showEditClassModal.id}`, { name: className });
      setClassName('');
      setShowEditClassModal(null);
      fetchClasses();
      toast.success('Class updated successfully');
    } catch (error) {
      console.error(error);
      toast.error('Failed to update class');
    }
  };

  const handleEditSection = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/classes/sections/${showEditSectionModal.id}`, { name: sectionName });
      setSectionName('');
      setShowEditSectionModal(null);
      fetchClasses();
      toast.success('Section updated successfully');
    } catch (error) {
      console.error(error);
      toast.error('Failed to update section');
    }
  };

  const handleDeleteClick = (sectionId) => {
    setDeleteTarget(sectionId);
    setShowDeleteConfirm(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/classes/sections/${deleteTarget}`);
      toast.success('Section deleted successfully');
      fetchClasses();
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || 'Failed to delete section');
    } finally {
      setShowDeleteConfirm(false);
      setDeleteTarget(null);
    }
  };

  const subjectMap = new Map();
  timetable.forEach(entry => {
    if (!subjectMap.has(entry.subject.id)) {
      subjectMap.set(entry.subject.id, {
        name: entry.subject.name,
        teachers: new Set()
      });
    }
    subjectMap.get(entry.subject.id).teachers.add(entry.teacher.user.name);
  });
  const subjectEntries = Array.from(subjectMap.entries());
  const visibleSubjects = isSubjectsExpanded
    ? subjectEntries
    : subjectEntries.slice(0, SUBJECT_FOLD_COUNT);

  const visibleClassesPool = classes.filter(cls => {
    if (user?.role === 'TEACHER') {
      return cls.sections?.some(sec => sec.teacherAssignments?.some(ta => ta.teacher?.user?.id === user?.id));
    }
    return true;
  });
  const visibleClasses = isClassesExpanded
    ? visibleClassesPool
    : visibleClassesPool.slice(0, CLASS_FOLD_COUNT);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <PageHeader
        title="Academics"
        subtitle="Manage classes, sections, enrolled students, and assigned subjects."
        actions={
          user?.role === 'ADMIN' && (
            <Button onClick={() => { setClassName(''); setShowClassModal(true); }}>
              <Plus className="w-4 h-4" /> Add Class
            </Button>
          )
        }
      />

      {loading ? (
        <CardGridSkeleton count={6} />
      ) : user?.role === 'STUDENT' ? (
        timetable.length === 0 ? (
          timetableError ? (
            <EmptyState
              variant="error"
              icon={AlertTriangle}
              title="Couldn't load subjects"
              description="This is usually temporary — check your connection and try again."
              onRetry={fetchStudentData}
            />
          ) : (
            <EmptyState
              icon={BookOpen}
              title="No subjects assigned yet"
              description="Your enrolled subjects and teachers will appear here once your timetable is published."
            />
          )
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {visibleSubjects.map(([id, subject]) => (
                <div key={id} className="bg-surface rounded-2xl border border-hairline p-5 flex flex-col justify-between">
                  <div>
                    <div className="w-10 h-10 bg-blue-50 border border-blue-200 text-blue-700 rounded-xl flex items-center justify-center mb-4">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <h3 className="font-heading text-lg font-bold text-ink">{subject.name}</h3>
                  </div>
                  <div className="mt-4 pt-4 border-t border-hairline flex items-start space-x-2">
                    <Users className="w-4 h-4 text-ink-muted mt-0.5 shrink-0" />
                    <div>
                      <p className="text-2xs text-ink-muted font-semibold uppercase tracking-wider mb-0.5">Assigned Teachers</p>
                      <p className="text-sm font-medium text-ink-secondary">{Array.from(subject.teachers).join(', ')}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <FoldToggle
              isExpanded={isSubjectsExpanded}
              onToggle={() => setIsSubjectsExpanded((prev) => !prev)}
              totalCount={subjectEntries.length}
              visibleCount={SUBJECT_FOLD_COUNT}
              noun="subjects"
            />
          </div>
        )
      ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5 items-start">
              {visibleClasses.map(cls => (
            <div key={cls.id} className="bg-surface rounded-2xl border border-hairline overflow-hidden">
              <div className="px-5 py-4 border-b border-hairline flex justify-between items-center bg-surface-subtle">
                <div className="flex items-center space-x-2">
                  <h3 className="font-heading text-base font-bold text-ink">Class {cls.name}</h3>
                  {user?.role === 'ADMIN' && (
                    <button onClick={() => { setClassName(cls.name); setShowEditClassModal(cls); }} className="text-blue-700 hover:text-blue-800 text-xs font-semibold ml-1 cursor-pointer bg-transparent border-0">Edit</button>
                  )}
                </div>
                <Badge tone="primary" className="tabular-nums">
                  {cls.sections?.length || 0} Sections
                </Badge>
              </div>
              
              <div className="p-4 space-y-2.5">
                {cls.sections?.length === 0 ? (
                  <p className="text-sm text-ink-muted italic text-center py-4">No sections added yet.</p>
                ) : (
                  cls.sections?.filter(sec => {
                    if (user?.role === 'TEACHER') {
                      return sec.teacherAssignments?.some(ta => ta.teacher?.user?.id === user?.id);
                    }
                    return true;
                  }).map(sec => (
                    <div key={sec.id} className="flex flex-col rounded-xl border border-hairline hover:border-blue-300 transition-colors overflow-hidden">
                      <div 
                        className={`flex items-center justify-between p-3 cursor-pointer ${expandedSection === sec.id ? 'bg-blue-50/50' : 'hover:bg-surface-subtle'}`}
                        onClick={() => handleSectionClick(sec.id)}
                      >
                        <div className="flex items-center">
                          <div className="w-8 h-8 rounded-lg bg-surface-muted border border-hairline text-ink font-heading font-bold text-xs flex items-center justify-center mr-3">
                            {sec.name}
                          </div>
                          <span className="text-sm font-semibold text-ink">Section {sec.name}</span>
                        </div>
                        <div className="flex items-center text-ink-muted text-xs font-semibold space-x-3 tabular-nums">
                          <span className="flex items-center"><Users className="w-3.5 h-3.5 mr-1" />{sec._count?.students || 0}</span>
                          {user?.role === 'ADMIN' && (
                            <div className="flex items-center space-x-1" onClick={(e) => e.stopPropagation()}>
                              <button onClick={() => { setSectionName(sec.name); setShowEditSectionModal(sec); }} className="p-1 hover:text-blue-700 hover:bg-blue-50 rounded transition-colors cursor-pointer" title="Edit Section">
                                <BookOpen className="w-3.5 h-3.5" />
                              </button>
                              <button onClick={() => handleDeleteClick(sec.id)} className="p-1 hover:text-red-700 hover:bg-red-50 rounded transition-colors cursor-pointer" title="Delete Section">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                      
                      {expandedSection === sec.id && (
                        <div className="bg-surface-subtle p-3 border-t border-hairline">
                          {loadingStudents ? (
                            <div className="flex justify-center py-4">
                              <Spinner className="w-5 h-5" label="Loading students" />
                            </div>
                          ) : sectionStudentsError ? (
                            <div className="flex items-center justify-center gap-1.5 py-2 text-xs text-ink-muted">
                              <span>Couldn't load students.</span>
                              <button
                                onClick={handleRetrySectionStudents}
                                className="font-semibold text-blue-700 hover:text-blue-800 cursor-pointer bg-transparent border-0"
                              >
                                Try again
                              </button>
                            </div>
                          ) : sectionStudents.length === 0 ? (
                            <p className="text-xs text-ink-muted italic text-center py-2">No students in this section.</p>
                          ) : (
                            <div className="space-y-2">
                              {(showAllSectionStudents
                                ? sectionStudents
                                : sectionStudents.slice(0, STUDENT_FOLD_COUNT)
                              ).map(student => (
                                <div key={student.id} className="flex justify-between items-center bg-surface p-2.5 rounded-xl border border-hairline">
                                  <div className="flex items-center space-x-2.5">
                                    <div className="w-7 h-7 rounded-full bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center text-xs font-bold">
                                      {student.user.name.charAt(0).toUpperCase()}
                                    </div>
                                    <span className="text-sm font-medium text-ink">{student.user.name}</span>
                                  </div>
                                  <span className="text-xs font-mono font-medium text-ink-muted bg-surface-subtle px-2 py-0.5 rounded-md border border-hairline">{student.user.erpId}</span>
                                </div>
                              ))}
                              <FoldToggle
                                isExpanded={showAllSectionStudents}
                                onToggle={() => setShowAllSectionStudents((prev) => !prev)}
                                totalCount={sectionStudents.length}
                                visibleCount={STUDENT_FOLD_COUNT}
                                noun="students"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
                
                {user?.role === 'ADMIN' && (
                  <button 
                    onClick={() => { setSectionName(''); setShowSectionModal(cls.id); }}
                    className="w-full mt-2 py-2 flex items-center justify-center text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors border border-blue-200 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" /> Add Section
                  </button>
                )}
              </div>
            </div>
          ))}
          {visibleClassesPool.length === 0 && (
            <div className="col-span-full">
              {classesError ? (
                <EmptyState
                  variant="error"
                  icon={AlertTriangle}
                  title="Couldn't load classes"
                  description="This is usually temporary — check your connection and try again."
                  onRetry={fetchClasses}
                />
              ) : (
                <EmptyState
                  icon={BookOpen}
                  title="No classes found"
                  description={user?.role === 'ADMIN' ? 'Add your first class to start organizing sections and timetables.' : 'No classes are available yet.'}
                  action={user?.role === 'ADMIN' && (
                    <Button onClick={() => { setClassName(''); setShowClassModal(true); }}>
                      <Plus className="w-4 h-4" /> Add Class
                    </Button>
                  )}
                  secondaryAction={<RoleGuideButton />}
                />
              )}
            </div>
          )}
            </div>
            <FoldToggle
              isExpanded={isClassesExpanded}
              onToggle={() => setIsClassesExpanded((prev) => !prev)}
              totalCount={visibleClassesPool.length}
              visibleCount={CLASS_FOLD_COUNT}
              noun="classes"
            />
          </div>
      )}

      {/* ADD CLASS MODAL */}
      <ModalShell
        isOpen={showClassModal}
        onClose={() => { setShowClassModal(false); setClassName(''); }}
        title="Add New Class"
        size="sm"
      >
        <form onSubmit={handleCreateClass} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-ink mb-1.5">Class Name</label>
            <input required type="text" value={className} onChange={e => setClassName(e.target.value)} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" placeholder="e.g. 10, 11, XII" />
          </div>
          <Button type="submit" className="w-full">Create Class</Button>
        </form>
      </ModalShell>

      {/* ADD SECTION MODAL */}
      <ModalShell
        isOpen={Boolean(showSectionModal)}
        onClose={() => { setShowSectionModal(null); setSectionName(''); }}
        title="Add Section"
        size="sm"
      >
        <form onSubmit={handleCreateSection} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-ink mb-1.5">Section Name</label>
            <input required type="text" value={sectionName} onChange={e => setSectionName(e.target.value)} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" placeholder="e.g. A, B, Science" />
          </div>
          <Button type="submit" className="w-full">Create Section</Button>
        </form>
      </ModalShell>

      {/* EDIT CLASS MODAL */}
      <ModalShell
        isOpen={Boolean(showEditClassModal)}
        onClose={() => { setShowEditClassModal(null); setClassName(''); }}
        title="Edit Class"
        size="sm"
      >
        <form onSubmit={handleEditClass} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-ink mb-1.5">Class Name</label>
            <input required type="text" value={className} onChange={e => setClassName(e.target.value)} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" />
          </div>
          <Button type="submit" className="w-full">Save Changes</Button>
        </form>
      </ModalShell>

      {/* EDIT SECTION MODAL */}
      <ModalShell
        isOpen={Boolean(showEditSectionModal)}
        onClose={() => { setShowEditSectionModal(null); setSectionName(''); }}
        title="Edit Section"
        size="sm"
      >
        <form onSubmit={handleEditSection} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-ink mb-1.5">Section Name</label>
            <input required type="text" value={sectionName} onChange={e => setSectionName(e.target.value)} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" />
          </div>
          <Button type="submit" className="w-full">Save Changes</Button>
        </form>
      </ModalShell>

      <ConfirmDialog
        isOpen={showDeleteConfirm}
        title="Delete Section"
        message="Are you sure you want to delete this section? This will remove all students and timetable associated with it. This action cannot be undone."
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
