import { useState, useEffect } from 'react';
import ReportFilterBar from './components/ReportFilterBar.jsx';
import AttendanceReportTab from './components/AttendanceReportTab.jsx';
import FeeReportTab from './components/FeeReportTab.jsx';
import useAuthStore from '../../store/authStore';
import { toast } from 'sonner';
import PageHeader from '../../components/ui/PageHeader';
import SegmentedTabs from '../../components/ui/SegmentedTabs';
import { AlertTriangle, Calendar, DollarSign } from 'lucide-react';

export default function ReportsDashboard() {
  const user = useAuthStore(state => state.user);
  const [activeTab, setActiveTab] = useState('');
  const [filters, setFilters] = useState({ preset: 'This Month' });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user?.role === 'ACCOUNTS') {
      setActiveTab('fees');
    } else {
      setActiveTab('attendance');
    }
  }, [user]);

  const handleFilterChange = (newFilters) => {
    setFilters(newFilters);
  };

  const handleError = (error) => {
    toast.error(error?.response?.data?.message || 'Failed to fetch report data.');
  };

  if (!user || user.role === 'TEACHER' || user.role === 'STUDENT' || user.role === 'SUPER_ADMIN') {
    return (
      <div className="p-8 flex items-center justify-center min-h-panel">
        <div className="text-center max-w-md bg-surface border border-hairline rounded-2xl p-8">
          <div className="w-12 h-12 bg-red-50 text-red-600 border border-red-200 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="font-heading text-xl font-bold text-ink mb-2">Access Denied</h2>
          <p className="text-ink-muted text-sm">You do not have permission to view reports.</p>
        </div>
      </div>
    );
  }

  const reportTabs = [
    ...(user.role === 'ADMIN' ? [{ value: 'attendance', label: 'Attendance Insights', icon: Calendar }] : []),
    ...((user.role === 'ADMIN' || user.role === 'ACCOUNTS') ? [{ value: 'fees', label: 'Fee Insights', icon: DollarSign }] : []),
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <PageHeader
        title="Reports & Insights"
        subtitle="Analyze attendance trends, collection efficiency, and defaulters across classes."
      />

      {reportTabs.length > 0 && (
        <SegmentedTabs tabs={reportTabs} value={activeTab} onChange={setActiveTab} />
      )}

      <ReportFilterBar onFilterChange={handleFilterChange} isLoading={loading} />

      <div className="min-h-report-body">
        {activeTab === 'attendance' && (
          <AttendanceReportTab 
            filters={filters} 
            setLoading={setLoading} 
            onError={handleError} 
          />
        )}
        {activeTab === 'fees' && (
          <FeeReportTab 
            filters={filters} 
            setLoading={setLoading} 
            onError={handleError} 
          />
        )}
      </div>
    </div>
  );
}
