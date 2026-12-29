import { useState, useEffect } from 'react';
import api from '../lib/api';
import { unwrapPaginated } from '../lib/unwrapPaginated';
import useAuthStore from '../store/authStore';
import { toast } from 'sonner';
import { BookOpen, Plus, FileText, Calendar, AlertTriangle } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import ModalShell from '../components/ui/ModalShell';
import EmptyState from '../components/ui/EmptyState';
import FoldToggle from '../components/ui/FoldToggle';
import Spinner from '../components/ui/Spinner';
import { CardGridSkeleton } from '../components/ui/Skeleton';

const getSafeHref = (url) => {
  try {
    const parsed = new URL(String(url || '').trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
};

export default function Assignments() {
  const { user } = useAuthStore();
  const [assignments, setAssignments] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [assignmentsError, setAssignmentsError] = useState(false);
  
  // Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(null);
  
  const [formData, setFormData] = useState({ title: '', description: '', dueDate: '', classId: '', sectionId: '', file: null });
  const [submitFile, setSubmitFile] = useState(null);
  const [submitUrl, setSubmitUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Lazy loading submissions states
  const ASSIGNMENT_FOLD_COUNT = 6;
  const SUBMISSION_FOLD_COUNT = 5;
  const [isAssignmentsExpanded, setIsAssignmentsExpanded] = useState(false);
  const [expandedAssignmentId, setExpandedAssignmentId] = useState(null);
  const [submissionsMap, setSubmissionsMap] = useState({});
  const [expandedSubmissionsLists, setExpandedSubmissionsLists] = useState({});
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [submissionsError, setSubmissionsError] = useState(false);

  const handleToggleSubmissions = async (assignmentId, force = false) => {
    if (expandedAssignmentId === assignmentId && !force) {
      setExpandedAssignmentId(null);
      return;
    }
    setExpandedAssignmentId(assignmentId);
    setSubmissionsError(false);
    if (!submissionsMap[assignmentId] || force) {
      setLoadingSubmissions(true);
      try {
        const res = await api.get(`/assignments/${assignmentId}/submissions`);
        setSubmissionsMap(prev => ({ ...prev, [assignmentId]: res.data }));
      } catch {
        setSubmissionsError(true);
        toast.error('Failed to load submissions');
      } finally {
        setLoadingSubmissions(false);
      }
    }
  };

  const fetchAssignments = async () => {
    setLoading(true);
    try {
      const res = await api.get('/assignments');
      setAssignments(unwrapPaginated(res).data || []);
      setAssignmentsError(false);
    } catch (error) {
      console.error(error);
      setAssignmentsError(true);
    } finally {
      setLoading(false);
    }
  };

  const fetchClasses = async () => {
    try {
      const res = await api.get('/classes');
      setClasses(res.data);
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    fetchAssignments();
    if (user?.role === 'TEACHER' || user?.role === 'ADMIN') {
      fetchClasses();
    }
  }, [user]);

  const handleCreateAssignment = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    const data = new FormData();
    data.append('title', formData.title);
    data.append('description', formData.description);
    data.append('dueDate', formData.dueDate);
    data.append('sectionId', formData.sectionId);
    if (formData.file) data.append('file', formData.file);

    try {
      await api.post('/assignments', data, { headers: { 'Content-Type': 'multipart/form-data' } });
      setShowAddModal(false);
      setFormData({ title: '', description: '', dueDate: '', classId: '', sectionId: '', file: null });
      fetchAssignments();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to post assignment');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitAssignment = async (e) => {
    e.preventDefault();
    if (!submitFile && !submitUrl.trim()) {
      toast.error('Please upload a file or provide a submission URL.');
      return;
    }
    setSubmitting(true);
    const data = new FormData();
    if (submitFile) data.append('file', submitFile);
    if (submitUrl.trim()) data.append('fileUrl', submitUrl.trim());

    try {
      await api.post(`/assignments/${showSubmitModal}/submit`, data, { headers: { 'Content-Type': 'multipart/form-data' } });
      setShowSubmitModal(null);
      setSubmitFile(null);
      setSubmitUrl('');
      fetchAssignments();
      toast.success('Assignment submitted successfully');
    } catch {
      toast.error('Failed to submit assignment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <PageHeader
        title="Assignments"
        subtitle="Manage classwork, deadlines, and student submissions."
        actions={
          (user?.role === 'TEACHER' || user?.role === 'ADMIN') && (
            <Button onClick={() => setShowAddModal(true)}>
              <Plus className="w-4 h-4" /> New Assignment
            </Button>
          )
        }
      />

      {loading ? (
        <CardGridSkeleton count={4} />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {(isAssignmentsExpanded ? assignments : assignments.slice(0, ASSIGNMENT_FOLD_COUNT)).map(assign => (
            <div key={assign.id} className="bg-surface rounded-2xl p-5 sm:p-6 border border-hairline flex flex-col justify-between">
              <div>
                <h3 className="font-heading font-bold text-lg text-ink mb-2 leading-snug">{assign.title}</h3>
                <p className="text-ink-secondary text-sm mb-4 line-clamp-2 leading-relaxed">{assign.description}</p>
                
                <div className="flex items-center text-xs text-ink-secondary mb-4 bg-surface-subtle px-3 py-2 rounded-xl border border-hairline tabular-nums w-fit">
                  <Calendar className="w-3.5 h-3.5 mr-2 text-blue-600" />
                  <span className="font-semibold">Due: {new Date(assign.dueDate).toLocaleDateString()}</span>
                </div>
              </div>
              
              <div className="flex justify-between items-center pt-4 border-t border-hairline gap-3">
                <div className="text-xs text-ink-muted font-medium">
                  {assign.teacher?.name ? `By ${assign.teacher.name} • ` : ''}Class {assign.section?.class?.name || assign.class?.name || 'N/A'} {assign.section ? `(${assign.section.name})` : ''}
                </div>
                
                {getSafeHref(assign.fileUrl) && (
                  <a href={getSafeHref(assign.fileUrl)} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-blue-700 hover:text-blue-800 flex items-center shrink-0">
                    <FileText className="w-3.5 h-3.5 mr-1" /> View Resource
                  </a>
                )}
              </div>

              {user?.role === 'STUDENT' ? (
                <div className="mt-4 pt-4 border-t border-hairline">
                  {assign.submissions?.length > 0 ? (
                    <Badge tone="success">✓ Submitted</Badge>
                  ) : (
                    <Button variant="soft" className="w-full" onClick={() => setShowSubmitModal(assign.id)}>
                      Turn In Work
                    </Button>
                  )}
                </div>
              ) : (
                <div className="mt-4 pt-4 border-t border-hairline">
                  <div className="flex justify-between items-center mb-2">
                    <h4 className="text-xs font-bold text-ink-secondary uppercase tracking-wider tabular-nums">Submissions ({assign._count?.submissions || 0})</h4>
                    {(assign._count?.submissions || 0) > 0 && (
                      <button 
                        onClick={() => handleToggleSubmissions(assign.id)}
                        className="text-xs font-semibold text-blue-700 hover:text-blue-800 cursor-pointer bg-transparent border-0"
                      >
                        {expandedAssignmentId === assign.id ? 'Hide Submissions' : 'View Submissions'}
                      </button>
                    )}
                  </div>
                  
                  {expandedAssignmentId === assign.id && (
                    <div className="mt-2 space-y-2">
                      {loadingSubmissions && !submissionsMap[assign.id] ? (
                        <div className="py-2 flex items-center justify-center">
                          <Spinner className="w-4 h-4" label="Loading submissions" />
                        </div>
                      ) : submissionsError ? (
                        <div className="py-2 flex items-center justify-center gap-1.5 text-xs text-ink-muted">
                          <span>Couldn't load submissions.</span>
                          <button
                            onClick={() => handleToggleSubmissions(assign.id, true)}
                            className="font-semibold text-blue-700 hover:text-blue-800 cursor-pointer bg-transparent border-0"
                          >
                            Try again
                          </button>
                        </div>
                      ) : submissionsMap[assign.id] && submissionsMap[assign.id].length > 0 ? (
                        <div className="space-y-2">
                          {(expandedSubmissionsLists[assign.id]
                            ? submissionsMap[assign.id]
                            : submissionsMap[assign.id].slice(0, SUBMISSION_FOLD_COUNT)
                          ).map(sub => (
                            <div key={sub.id} className="flex justify-between items-center bg-surface-subtle p-2.5 rounded-xl border border-hairline">
                              <div>
                                <p className="text-sm font-semibold text-ink">{sub.student?.name}</p>
                                <p className="text-xs text-ink-muted font-mono">{sub.student?.erpId}</p>
                              </div>
                              {getSafeHref(sub.fileUrl) ? (
                                <a href={getSafeHref(sub.fileUrl)} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-blue-700 hover:text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors flex items-center">
                                  <FileText className="w-3 h-3 mr-1" /> View
                                </a>
                              ) : (
                                <span className="text-xs text-ink-subtle italic">Invalid URL</span>
                              )}
                            </div>
                          ))}
                          <FoldToggle
                            isExpanded={Boolean(expandedSubmissionsLists[assign.id])}
                            onToggle={() =>
                              setExpandedSubmissionsLists((prev) => ({
                                ...prev,
                                [assign.id]: !prev[assign.id],
                              }))
                            }
                            totalCount={submissionsMap[assign.id].length}
                            visibleCount={SUBMISSION_FOLD_COUNT}
                            noun="submissions"
                          />
                        </div>
                      ) : (
                        <p className="text-xs text-ink-muted italic">No submissions yet.</p>
                      )}
                    </div>
                  )}
                  {(!assign._count?.submissions || assign._count.submissions === 0) && expandedAssignmentId !== assign.id && (
                    <p className="text-xs text-ink-muted italic">No submissions yet.</p>
                  )}
                </div>
              )}
            </div>
          ))}
          {assignments.length === 0 && (
            <div className="col-span-full">
              {assignmentsError ? (
                <EmptyState
                  variant="error"
                  icon={AlertTriangle}
                  title="Couldn't load assignments"
                  description="This is usually temporary — check your connection and try again."
                  onRetry={fetchAssignments}
                />
              ) : (
                <EmptyState
                  icon={BookOpen}
                  title="No assignments found"
                  description="Assignments posted for your classes will appear here."
                />
              )}
            </div>
          )}
          </div>
          <FoldToggle
            isExpanded={isAssignmentsExpanded}
            onToggle={() => setIsAssignmentsExpanded((prev) => !prev)}
            totalCount={assignments.length}
            visibleCount={ASSIGNMENT_FOLD_COUNT}
            noun="assignments"
          />
        </div>
      )}

      {/* Add Modal */}
      <ModalShell
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        title="New Assignment"
        disableClose={submitting}
      >
        <form onSubmit={handleCreateAssignment} className="space-y-4">
          <input required type="text" placeholder="Title" value={formData.title} onChange={e=>setFormData({...formData, title: e.target.value})} className="w-full px-3.5 py-2.5 border border-hairline bg-surface-subtle rounded-xl text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" />
          <textarea required rows="3" placeholder="Instructions" value={formData.description} onChange={e=>setFormData({...formData, description: e.target.value})} className="w-full px-3.5 py-2.5 border border-hairline bg-surface-subtle rounded-xl text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none resize-none" />
          <input required type="date" value={formData.dueDate} onChange={e=>setFormData({...formData, dueDate: e.target.value})} className="w-full px-3.5 py-2.5 border border-hairline bg-surface-subtle rounded-xl text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" />
          
          <select required value={formData.classId} onChange={e=>setFormData({...formData, classId: e.target.value, sectionId: ''})} className="w-full px-3.5 py-2.5 border border-hairline bg-surface-subtle rounded-xl text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none">
            <option value="">Select Class</option>
            {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>

          <select required value={formData.sectionId} onChange={e=>setFormData({...formData, sectionId: e.target.value})} disabled={!formData.classId} className="w-full px-3.5 py-2.5 border border-hairline bg-surface-subtle rounded-xl text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none disabled:opacity-50">
            <option value="">Select Section</option>
            {formData.classId && classes.find(c => c.id === formData.classId)?.sections?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>

          <input type="file" accept=".pdf,.doc,.docx,image/jpeg,image/png,image/webp" onChange={e=>setFormData({...formData, file: e.target.files[0]})} className="w-full p-2 border border-hairline bg-surface-subtle rounded-xl text-xs text-ink-secondary" />
          
          <div className="flex justify-end gap-2.5 pt-3 border-t border-hairline">
            <Button variant="secondary" onClick={() => setShowAddModal(false)} disabled={submitting}>Cancel</Button>
            <Button type="submit" loading={submitting}>{submitting ? 'Posting...' : 'Post Assignment'}</Button>
          </div>
        </form>
      </ModalShell>

      {/* Submit Modal */}
      <ModalShell
        isOpen={Boolean(showSubmitModal)}
        onClose={() => { setShowSubmitModal(null); setSubmitFile(null); setSubmitUrl(''); }}
        title="Submit Assignment"
        size="sm"
        disableClose={submitting}
      >
        <form onSubmit={handleSubmitAssignment} className="space-y-4">
          <input type="url" placeholder="Paste URL (Google Drive, Docs, etc.)" value={submitUrl} onChange={e=>setSubmitUrl(e.target.value)} className="w-full px-3.5 py-2.5 border border-hairline bg-surface-subtle rounded-xl text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" />
          <div className="text-center text-xs font-semibold text-ink-muted">OR</div>
          <input type="file" accept=".pdf,.doc,.docx,image/jpeg,image/png,image/webp" onChange={e=>setSubmitFile(e.target.files[0])} className="w-full p-2 border border-hairline bg-surface-subtle rounded-xl text-xs text-ink-secondary" />
          
          <div className="flex justify-end gap-2.5 pt-3 border-t border-hairline">
            <Button variant="secondary" onClick={() => { setShowSubmitModal(null); setSubmitFile(null); setSubmitUrl(''); }} disabled={submitting}>Cancel</Button>
            <Button type="submit" loading={submitting}>{submitting ? 'Submitting...' : 'Turn In'}</Button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}
