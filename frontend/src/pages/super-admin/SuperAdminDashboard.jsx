import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../lib/api';
import { AlertTriangle, Building2, Calendar, Users, Plus } from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { CardGridSkeleton } from '../../components/ui/Skeleton';
import EmptyState from '../../components/ui/EmptyState';
import FoldToggle from '../../components/ui/FoldToggle';

export default function SuperAdminDashboard() {
  const navigate = useNavigate();
  const SCHOOL_FOLD_COUNT = 6;
  const [schools, setSchools] = useState([]);
  const [isSchoolsExpanded, setIsSchoolsExpanded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetchSchools = async () => {
    try {
      const res = await api.get('/schools');
      setSchools(res.data);
      setError(false);
    } catch (error) {
      console.error('Failed to fetch schools', error);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSchools();
  }, []);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <PageHeader
        title="Super Admin Dashboard"
        subtitle="Overview of all tenant schools, active subscriptions, and enrollment counts."
      />

      {loading ? (
        <CardGridSkeleton count={6} />
      ) : error ? (
        <EmptyState
          variant="error"
          icon={AlertTriangle}
          title="Couldn't load schools"
          description="This is usually temporary — check your connection and try again."
          onRetry={fetchSchools}
        />
      ) : schools.length === 0 ? (
        <EmptyState
          variant="first-use"
          icon={Building2}
          title="No schools onboarded yet"
          description="Add your first tenant school to start managing subscriptions, plans, and access."
          action={
            <Button onClick={() => navigate('/super-admin/schools')}>
              <Plus className="w-4 h-4" /> Add School
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {(isSchoolsExpanded ? schools : schools.slice(0, SCHOOL_FOLD_COUNT)).map(school => {
            const isExpired = new Date(school.validUntil) < new Date();
            const statusTone = school.isArchived
              ? 'neutral'
              : isExpired || school.status === 'INACTIVE'
                ? 'danger'
                : 'success';
            const statusLabel = school.isArchived
              ? 'Archived'
              : isExpired
                ? 'Expired'
                : school.status === 'INACTIVE'
                  ? 'Inactive'
                  : 'Active';

            return (
              <div
                key={school.id}
                className="bg-surface rounded-2xl p-6 border border-hairline hover:border-hairline-strong transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex justify-between items-start gap-3 mb-4">
                    <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center border border-blue-200 shrink-0">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <Badge tone={statusTone} dot>{statusLabel}</Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    <h3 className="font-heading font-bold text-lg text-ink leading-snug">{school.name}</h3>
                    <span className="text-xs font-mono font-semibold text-blue-800 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md whitespace-nowrap">
                      {school.code}
                    </span>
                  </div>
                  <p className="text-sm text-ink-muted mb-4 line-clamp-2 leading-relaxed">
                    {school.settings?.description || 'No description provided.'}
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center text-xs text-ink-secondary bg-surface-subtle px-3 py-2 rounded-xl border border-hairline tabular-nums">
                    <Calendar className="w-3.5 h-3.5 mr-2 text-ink-muted shrink-0" />
                    <span className="font-medium">Valid till: {new Date(school.validUntil).toLocaleDateString()}</span>
                  </div>

                  <div className="pt-3 border-t border-hairline flex items-center justify-between text-xs tabular-nums">
                    <div className="flex items-center text-ink-secondary font-semibold">
                      <Users className="w-4 h-4 mr-1.5 text-blue-600" />
                      <span>{school._count?.users || 0} Users</span>
                    </div>
                    <span className="text-ink-muted font-mono">
                      {school.plan?.name || 'Standard'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
          </div>
          <FoldToggle
            isExpanded={isSchoolsExpanded}
            onToggle={() => setIsSchoolsExpanded((prev) => !prev)}
            totalCount={schools.length}
            visibleCount={SCHOOL_FOLD_COUNT}
            noun="schools"
          />
        </div>
      )}
    </div>
  );
}
