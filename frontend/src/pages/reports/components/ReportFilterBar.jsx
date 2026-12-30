import { useState, useEffect } from 'react';
import { Calendar, Users, Building, Filter } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../../lib/api';

import Button from '../../../components/ui/Button';
import Select from '../../../components/ui/Select';
import DatePicker from '../../../components/ui/DatePicker';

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
        <Select
          icon={Calendar}
          value={preset}
          onChange={setPreset}
          options={presets}
          ariaLabel="Date range"
        />
      </div>

      {preset === 'Custom Range' && (
        <>
          <div className="flex-1 min-w-filter-sm">
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">Start Date</label>
            <DatePicker
              value={startDate}
              onChange={setStartDate}
              max={endDate || undefined}
              placeholder="Start date"
              ariaLabel="Start date"
            />
          </div>
          <div className="flex-1 min-w-filter-sm">
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">End Date</label>
            <DatePicker
              value={endDate}
              onChange={setEndDate}
              min={startDate || undefined}
              placeholder="End date"
              ariaLabel="End date"
            />
          </div>
        </>
      )}

      {/* Class & Section filtering via Dropdowns */}
      <div className="flex-1 min-w-filter-sm">
        <label className="block text-xs font-semibold text-ink-secondary mb-1.5">Class (Optional)</label>
        <Select
          icon={Building}
          value={classId}
          onChange={(val) => {
            setClassId(val);
            setSectionId('');
          }}
          emptyLabel="All Classes"
          options={classes.map(c => ({ value: c.id, label: c.name }))}
          ariaLabel="Class"
        />
      </div>

      <div className="flex-1 min-w-filter-sm">
        <label className="block text-xs font-semibold text-ink-secondary mb-1.5">Section (Optional)</label>
        <Select
          icon={Users}
          value={sectionId}
          onChange={setSectionId}
          disabled={!classId || sections.length === 0}
          emptyLabel="All Sections"
          options={sections.map(s => ({ value: s.id, label: s.name }))}
          ariaLabel="Section"
        />
      </div>

      <Button onClick={handleApply} loading={isLoading}>
        {!isLoading && <Filter className="w-4 h-4" />}
        {isLoading ? 'Applying...' : 'Apply Filters'}
      </Button>
    </div>
  );
}
