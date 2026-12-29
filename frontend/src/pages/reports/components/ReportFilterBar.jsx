import { useState, useEffect } from 'react';
import { Calendar, Users, Building, ChevronDown, Filter } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../../lib/api';

import Button from '../../../components/ui/Button';

export default function ReportFilterBar({ onFilterChange, isLoading }) {
  const [preset, setPreset] = useState('This Month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [classes, setClasses] = useState([]);
  
  useEffect(() => {
    const fetchClasses = async () => {
      try {
        const res = await api.get('/classes');
        setClasses(res.data);
      } catch (error) {
        console.error('Failed to fetch classes:', error);
        toast.error(error.response?.data?.message || 'Couldn\'t load classes — class filtering is unavailable.');
      }
    };
    fetchClasses();
  }, []);

  const selectedClass = classes.find(c => c.id === classId);
  const sections = selectedClass?.sections || [];

  const presets = ['Today', 'This Week', 'This Month', 'Last Month', 'This Year', 'Custom Range'];

  const handleApply = () => {
    const filters = { preset };
    if (preset === 'Custom Range') {
      if (!startDate || !endDate) {
        toast.error('Please select both Start Date and End Date for Custom Range.');
        return;
      }
      filters.startDate = startDate;
      filters.endDate = endDate;
    }
    if (classId) filters.classId = classId;
    if (sectionId) filters.sectionId = sectionId;

    onFilterChange(filters);
  };

  return (
    <div className="bg-surface border border-hairline rounded-2xl p-4 mb-6 flex flex-wrap gap-4 items-end">
      <div className="flex-1 min-w-filter-md">
        <label className="block text-xs font-semibold text-ink-secondary mb-1.5">Date Range</label>
        <div className="relative">
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value)}
            className="w-full appearance-none pl-10 pr-8 py-2 bg-surface-subtle border border-hairline rounded-xl text-sm text-ink focus:bg-surface focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-colors"
          >
            {presets.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
          <Calendar className="absolute left-3 top-2.5 w-4 h-4 text-ink-muted" />
          <ChevronDown className="absolute right-3 top-2.5 w-4 h-4 text-ink-muted pointer-events-none" />
        </div>
      </div>

      {preset === 'Custom Range' && (
        <>
          <div className="flex-1 min-w-filter-sm">
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 bg-surface-subtle border border-hairline rounded-xl text-sm text-ink focus:bg-surface focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-colors"
            />
          </div>
          <div className="flex-1 min-w-filter-sm">
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 bg-surface-subtle border border-hairline rounded-xl text-sm text-ink focus:bg-surface focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-colors"
            />
          </div>
        </>
      )}

      {/* Class & Section filtering via Dropdowns */}
      <div className="flex-1 min-w-filter-sm">
        <label className="block text-xs font-semibold text-ink-secondary mb-1.5">Class (Optional)</label>
        <div className="relative">
          <select
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setSectionId('');
            }}
            className="w-full appearance-none pl-10 pr-8 py-2 bg-surface-subtle border border-hairline rounded-xl text-sm text-ink focus:bg-surface focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-colors"
          >
            <option value="">All Classes</option>
            {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <Building className="absolute left-3 top-2.5 w-4 h-4 text-ink-muted" />
          <ChevronDown className="absolute right-3 top-2.5 w-4 h-4 text-ink-muted pointer-events-none" />
        </div>
      </div>
      
      <div className="flex-1 min-w-filter-sm">
        <label className="block text-xs font-semibold text-ink-secondary mb-1.5">Section (Optional)</label>
        <div className="relative">
          <select
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value)}
            disabled={!classId || sections.length === 0}
            className="w-full appearance-none pl-10 pr-8 py-2 bg-surface-subtle border border-hairline rounded-xl text-sm text-ink focus:bg-surface focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <option value="">All Sections</option>
            {sections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <Users className="absolute left-3 top-2.5 w-4 h-4 text-ink-muted" />
          <ChevronDown className="absolute right-3 top-2.5 w-4 h-4 text-ink-muted pointer-events-none" />
        </div>
      </div>

      <Button onClick={handleApply} loading={isLoading}>
        {!isLoading && <Filter className="w-4 h-4" />}
        {isLoading ? 'Applying...' : 'Apply Filters'}
      </Button>
    </div>
  );
}
