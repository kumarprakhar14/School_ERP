import { useState } from 'react';
import { Upload, Download, FileSpreadsheet, CheckCircle2, AlertCircle } from 'lucide-react';
import api from '../../lib/api';
import { toast } from 'sonner';
import FeeImportWizard from './FeeImportWizard';
import PageHeader from '../../components/ui/PageHeader';
import SegmentedTabs from '../../components/ui/SegmentedTabs';
import Button from '../../components/ui/Button';

export default function BulkImport() {
  const [activeTab, setActiveTab] = useState('students');
  const [file, setFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [result, setResult] = useState(null);

  const tabs = [
    { id: 'students', label: 'Students', desc: 'Import student records and map them to classes/sections.' },
    { id: 'teachers', label: 'Teachers', desc: 'Import teacher records and assign them to sections.' },
    { id: 'fees', label: 'Fee Records', desc: 'Import historical or current fee records for students.' },
  ];

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setResult(null); // Clear previous results
    }
  };

  const downloadTemplate = async () => {
    try {
      const response = await api.get(`/import/template/${activeTab}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${activeTab}_template.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error('Failed to download template');
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      toast.error('Please select a file first.');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    setIsUploading(true);
    setResult(null);

    const startTime = Date.now();

    try {
      const response = await api.post(`/import/${activeTab}`, formData);
      
      const duration = ((Date.now() - startTime) / 1000).toFixed(1);
      
      setResult({
        success: true,
        message: response.data.message,
        count: response.data.count,
        duration: duration
      });
      toast.success(response.data.message);
      setFile(null); // Reset file
      
    } catch (error) {
      const duration = ((Date.now() - startTime) / 1000).toFixed(1);
      
      if (error.response && error.response.status === 400 && error.response.data) {
        if (typeof error.response.data === 'string') {
          // Validation failed, backend sends CSV string
          setResult({
            success: false,
            csvString: error.response.data,
            duration: duration
          });
          toast.error('Validation failed. Please review the error report.');
        } else {
          toast.error(error.response.data.message || 'Validation failed.');
        }
      } else {
        toast.error('An unexpected error occurred during import.');
      }
    } finally {
      setIsUploading(false);
    }
  };

  const downloadErrorReport = () => {
    if (!result?.csvString) return;
    const blob = new Blob([result.csvString], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${activeTab}_import_errors.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="max-w-5xl mx-auto pb-12 space-y-6">
      <PageHeader
        title="Bulk Data Import"
        subtitle="Onboard student, teacher, and fee records using Excel (.xlsx) or CSV templates."
      />

      <SegmentedTabs
        value={activeTab}
        onChange={(id) => {
          setActiveTab(id);
          setFile(null);
          setResult(null);
        }}
        tabs={tabs.map((t) => ({ value: t.id, label: t.label }))}
      />

      {activeTab === 'fees' ? (
        <FeeImportWizard />
      ) : (
        <div className="bg-surface rounded-2xl border border-hairline overflow-hidden">
          <div className="p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
              <div>
                <h2 className="font-heading text-lg font-bold text-ink capitalize">Import {tabs.find(t=>t.id===activeTab)?.label}</h2>
                <p className="text-ink-muted text-sm mt-1">{tabs.find(t=>t.id===activeTab)?.desc}</p>
              </div>
              <Button variant="soft" size="sm" onClick={downloadTemplate}>
                <Download className="w-4 h-4" />
                Download Template
              </Button>
            </div>

            <form onSubmit={handleUpload}>
              <div 
                className={`border-2 border-dashed rounded-2xl p-10 text-center transition-colors relative ${
                  file ? 'border-blue-400 bg-blue-50/40' : 'border-hairline-strong hover:border-blue-400 hover:bg-surface-subtle'
                }`}
              >
                <input 
                  type="file" 
                  accept=".xlsx, .csv" 
                  onChange={handleFileChange}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                />
                
                <div className="pointer-events-none">
                  <div className={`mx-auto w-14 h-14 mb-4 rounded-2xl flex items-center justify-center border transition-colors ${file ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-surface-subtle border-hairline text-ink-muted'}`}>
                    {file ? <FileSpreadsheet className="w-7 h-7" /> : <Upload className="w-7 h-7" />}
                  </div>
                  
                  {file ? (
                    <div>
                      <p className="text-base font-semibold text-ink mb-1">{file.name}</p>
                      <p className="text-xs text-ink-muted tabular-nums">{(file.size / 1024).toFixed(1)} KB • Ready to upload</p>
                    </div>
                  ) : (
                    <div>
                      <p className="text-base font-semibold text-ink mb-1">Click or drag file here to upload</p>
                      <p className="text-xs text-ink-muted">Support for single .xlsx or .csv upload (max 5 MB).</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-6 flex justify-end">
                <Button type="submit" disabled={!file} loading={isUploading} size="lg">
                  {!isUploading && <Upload className="w-4 h-4" />}
                  {isUploading ? 'Processing Import...' : 'Start Import'}
                </Button>
              </div>
            </form>
          </div>

          {/* Results Area */}
          {result && (
            <div className={`p-6 sm:p-8 border-t ${result.success ? 'bg-emerald-50/70 border-emerald-200' : 'bg-red-50/70 border-red-200'}`}>
              <div className="flex items-start">
                <div className={`mt-0.5 mr-4 p-2 rounded-xl border ${result.success ? 'bg-emerald-100 border-emerald-200 text-emerald-700' : 'bg-red-100 border-red-200 text-red-700'}`}>
                  {result.success ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
                </div>
                <div className="flex-1">
                  <h3 className={`font-heading text-base font-bold mb-1 ${result.success ? 'text-emerald-900' : 'text-red-900'}`}>
                    {result.success ? 'Import Successful' : 'Import Failed: Validation Errors Found'}
                  </h3>
                  
                  {result.success ? (
                    <div>
                      <p className="text-emerald-800 text-sm mb-4">
                        {result.message}. All records were saved safely to the database.
                      </p>
                      <div className="flex flex-wrap gap-4 tabular-nums">
                        <div className="bg-surface px-4 py-3 rounded-xl border border-emerald-200">
                          <p className="text-2xs text-emerald-700 font-bold uppercase tracking-wider mb-1">Records Imported</p>
                          <p className="font-heading text-2xl font-bold text-emerald-900">{result.count}</p>
                        </div>
                        <div className="bg-surface px-4 py-3 rounded-xl border border-emerald-200">
                          <p className="text-2xs text-emerald-700 font-bold uppercase tracking-wider mb-1">Time Taken</p>
                          <p className="font-heading text-2xl font-bold text-emerald-900">{result.duration}s</p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <p className="text-red-800 text-sm mb-4">
                        The entire import transaction was rolled back to prevent partial data corruption. 
                        Please download the error report, fix the issues in your file, and try again.
                      </p>
                      <Button variant="danger-soft" size="sm" onClick={downloadErrorReport}>
                        <Download className="w-4 h-4" />
                        Download Error Report (CSV)
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
