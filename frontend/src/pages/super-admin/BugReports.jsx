import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Building2, Bug, Clock, CheckCircle2, AlertCircle, RefreshCcw, Search, Image as ImageIcon } from 'lucide-react';
import api from '../../lib/api';
import { toast } from 'sonner';
import FoldToggle from '../../components/ui/FoldToggle';
import EmptyState from '../../components/ui/EmptyState';
import Button from '../../components/ui/Button';
import { PanelSpinner } from '../../components/ui/Spinner';

export default function BugReports() {
  const BUG_FOLD_COUNT = 6;
  const [bugs, setBugs] = useState([]);
  const [isBugsExpanded, setIsBugsExpanded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [selectedImage, setSelectedImage] = useState(null);

  const fetchBugs = async () => {
    try {
      setLoading(true);
      const res = await api.get('/bugs');
      setBugs(res.data.bugs || []);
      setError(false);
    } catch {
      setError(true);
      toast.error('Failed to fetch bug reports');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBugs();
  }, []);

  const updateStatus = async (id, newStatus) => {
    try {
      await api.patch(`/bugs/${id}/status`, { status: newStatus });
      toast.success(`Status updated to ${newStatus}`);
      setBugs(bugs.map(b => b.id === id ? { ...b, status: newStatus } : b));
    } catch {
      toast.error('Failed to update status');
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'OPEN':
        return <span className="px-3 py-1 bg-red-100 text-red-700 rounded-full text-xs font-semibold flex items-center w-fit"><AlertCircle className="w-3 h-3 mr-1"/> Open</span>;
      case 'IN_PROGRESS':
        return <span className="px-3 py-1 bg-amber-100 text-amber-700 rounded-full text-xs font-semibold flex items-center w-fit"><Clock className="w-3 h-3 mr-1"/> In Progress</span>;
      case 'CLOSED':
        return <span className="px-3 py-1 bg-emerald-100 text-emerald-700 rounded-full text-xs font-semibold flex items-center w-fit"><CheckCircle2 className="w-3 h-3 mr-1"/> Closed</span>;
      default:
        return null;
    }
  };

  const filteredBugs = bugs.filter(bug => {
    const matchesSearch = bug.title.toLowerCase().includes(search.toLowerCase()) || 
                          bug.reportedBy?.name.toLowerCase().includes(search.toLowerCase()) ||
                          bug.reportedBy?.school?.name.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = filter === 'ALL' || bug.status === filter;
    return matchesSearch && matchesFilter;
  });

  return (
    <div className="max-w-7xl mx-auto pb-12">
      <div className="mb-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center">
            <Bug className="w-7 h-7 mr-3 text-blue-600" />
            Bug Reports
          </h1>
          <p className="text-sm text-ink-muted mt-2">Manage and track issues reported by users across all schools.</p>
        </div>
        <button 
          onClick={fetchBugs} 
          className="flex items-center px-4 py-2 bg-surface border border-hairline text-ink-secondary rounded-xl hover:bg-surface-subtle transition-colors shadow-surface text-sm font-medium"
        >
          <RefreshCcw className="w-4 h-4 mr-2" />
          Refresh
        </button>
      </div>

      <div className="bg-surface rounded-3xl shadow-card border border-hairline overflow-hidden">
        <div className="p-6 border-b border-hairline flex flex-col sm:flex-row justify-between items-center gap-4 bg-surface-subtle">
          <div className="relative w-full sm:w-96">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-ink-subtle" />
            <input
              type="text"
              placeholder="Search bugs, users, or schools..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 border border-hairline rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm transition-all bg-surface"
            />
          </div>
          <div className="flex bg-surface-muted p-1 rounded-xl w-full sm:w-auto">
            {['ALL', 'OPEN', 'IN_PROGRESS', 'CLOSED'].map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`flex-1 sm:flex-none px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  filter === f ? 'bg-surface text-ink shadow-surface' : 'text-ink-muted hover:text-ink-secondary'
                }`}
              >
                {f.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <PanelSpinner label="Loading bug reports" />
        ) : error ? (
          <div className="p-8">
            <EmptyState
              bare
              variant="error"
              icon={AlertTriangle}
              title="Couldn't load bug reports"
              description="This is usually temporary — check your connection and try again."
              onRetry={fetchBugs}
            />
          </div>
        ) : filteredBugs.length === 0 ? (
          <div className="p-8">
            {search.trim() || filter !== 'ALL' ? (
              <EmptyState
                bare
                variant="no-results"
                icon={Search}
                title="No bugs match your filters"
                description="Try a different search or status filter."
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => { setSearch(''); setFilter('ALL'); }}
                  >
                    Clear search &amp; filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                bare
                variant="default"
                icon={Bug}
                title="No bugs reported"
                description="Bug reports from all schools will appear here."
              />
            )}
          </div>
        ) : (
          <>
            <div className="divide-y divide-hairline">
              {(isBugsExpanded ? filteredBugs : filteredBugs.slice(0, BUG_FOLD_COUNT)).map((bug) => (
              <div key={bug.id} className="p-6 hover:bg-surface-subtle transition-colors">
                <div className="flex flex-col lg:flex-row gap-6">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      {getStatusBadge(bug.status)}
                      <span className="text-xs text-ink-subtle font-medium">
                        {new Date(bug.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-ink mb-2">{bug.title}</h3>
                    <p className="text-ink-secondary text-sm whitespace-pre-wrap mb-4 bg-surface-subtle p-4 rounded-xl border border-hairline">
                      {bug.description}
                    </p>
                    
                    <div className="flex items-center gap-4 text-xs text-ink-muted">
                      <div className="flex items-center">
                        <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold mr-2">
                          {bug.reportedBy?.name.charAt(0)}
                        </div>
                        <span className="font-medium text-ink-secondary mr-1">{bug.reportedBy?.name}</span>
                        ({bug.reportedBy?.role.replace('_', ' ')})
                      </div>
                      <div className="w-1 h-1 rounded-full bg-surface-muted"></div>
                      <div className="flex items-center font-medium text-ink-secondary">
                        <Building2 className="w-3.5 h-3.5 mr-1" />
                        {bug.reportedBy?.school?.name || 'Unknown School'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-4 lg:w-64 shrink-0">
                    <div>
                      <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider mb-2">Update Status</p>
                      <select
                        value={bug.status}
                        onChange={(e) => updateStatus(bug.id, e.target.value)}
                        className={`w-full px-3 py-2 border rounded-xl text-sm font-medium outline-none transition-colors cursor-pointer
                          ${bug.status === 'OPEN' ? 'border-red-200 bg-red-50 text-red-700' : ''}
                          ${bug.status === 'IN_PROGRESS' ? 'border-amber-200 bg-amber-50 text-amber-700' : ''}
                          ${bug.status === 'CLOSED' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : ''}
                        `}
                      >
                        <option value="OPEN" className="text-ink bg-surface">OPEN</option>
                        <option value="IN_PROGRESS" className="text-ink bg-surface">IN PROGRESS</option>
                        <option value="CLOSED" className="text-ink bg-surface">CLOSED</option>
                      </select>
                    </div>

                    {bug.screenshots && bug.screenshots.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider mb-2 flex items-center">
                          <ImageIcon className="w-3.5 h-3.5 mr-1" /> Screenshots ({bug.screenshots.length})
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {bug.screenshots.map((url, i) => (
                            <img 
                              key={i}
                              src={url} 
                              alt={`Screenshot ${i+1}`}
                              className="w-16 h-16 rounded-lg object-cover border border-hairline cursor-pointer hover:opacity-80 transition-opacity"
                              onClick={() => setSelectedImage(url)}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
            </div>
            <FoldToggle
              isExpanded={isBugsExpanded}
              onToggle={() => setIsBugsExpanded((prev) => !prev)}
              totalCount={filteredBugs.length}
              visibleCount={BUG_FOLD_COUNT}
              noun="bug reports"
              className="pb-4 px-6 mt-0"
            />
          </>
        )}
      </div>

      {/* Image Preview Modal */}
      {selectedImage && createPortal(
        <div className="fixed inset-0 z-modal flex items-center justify-center p-4 bg-ink/50 backdrop-blur-sm" onClick={() => setSelectedImage(null)}>
          <div className="relative max-w-5xl w-full flex justify-center animate-in zoom-in duration-200">
            <img src={selectedImage} alt="Full size screenshot" className="max-w-full max-h-image-modal rounded-xl shadow-2xl object-contain" />
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
