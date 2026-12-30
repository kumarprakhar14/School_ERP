import { useState } from 'react';
import { Upload, FileSpreadsheet, CheckCircle2, AlertCircle } from 'lucide-react';
import api from '../../lib/api';
import { toast } from 'sonner';
import Button from '../../components/ui/Button';
import EntityCombobox from '../../components/ui/EntityCombobox';

export default function FeeImportWizard() {
  const [currentStep, setCurrentStep] = useState(1);
  const [jobId, setJobId] = useState(null);
  const [file, setFile] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  
  // Step 2-3 data
  const [matchingStats, setMatchingStats] = useState(null);
  const [ambiguousRows, setAmbiguousRows] = useState([]);
  const [allStudents, setAllStudents] = useState([]);
  const [resolutions, setResolutions] = useState({}); // rowNumber -> studentId
  
  // Step 4 data
  const [previewData, setPreviewData] = useState(null);

  // STEP 1: Upload
  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      toast.error('Please select a file');
      return;
    }
    
    const formData = new FormData();
    formData.append('file', file);
    
    setIsProcessing(true);
    try {
      // 1. Upload
      const uploadRes = await api.post('/import/fees/upload', formData);
      const newJobId = uploadRes.data.jobId;
      setJobId(newJobId);
      
      // 2. Validate
      await api.post(`/import/fees/${newJobId}/validate`);
      
      // 3. Match
      await api.post(`/import/fees/${newJobId}/match`);
      
      // 4. Reconcile
      const reconcileRes = await api.post(`/import/fees/${newJobId}/reconcile-matching`);
      setMatchingStats(reconcileRes.data);
      
      if (reconcileRes.data.status === 'AWAITING_RESOLUTION') {
        // Fetch ambiguous rows
        const ambRes = await api.get(`/import/fees/${newJobId}/ambiguous-rows`);
        setAmbiguousRows(ambRes.data);
        
        // Fetch all students for dropdown mapping (unpaginated array)
        const stuRes = await api.get('/users?role=STUDENT');
        setAllStudents(Array.isArray(stuRes.data) ? stuRes.data : (stuRes.data?.data || []));
        
        setCurrentStep(2);
      } else {
        // Perfect match
        await fetchPreview(newJobId);
      }
      
    } catch (error) {
      const msg = error.response?.data?.message || error.message || 'Validation failed';
      toast.error(msg);
      setJobId(null);
    } finally {
      setIsProcessing(false);
    }
  };

  // STEP 2: Resolve Ambiguity
  const handleResolve = (rowNumber, studentId) => {
    setResolutions(prev => {
      const next = { ...prev };
      if (studentId) {
        next[rowNumber] = studentId;
      } else {
        delete next[rowNumber];
      }
      return next;
    });
  };

  const submitResolutions = async () => {
    const validEntries = Object.entries(resolutions).filter(([, resolvedStudentId]) => Boolean(resolvedStudentId));
    // Only allow proceeding if all rows are resolved
    if (validEntries.length < ambiguousRows.length) {
      toast.error('Please map all ambiguous rows before proceeding');
      return;
    }

    setIsProcessing(true);
    try {
      const resArray = validEntries.map(([rowNumber, resolvedStudentId]) => ({
        rowNumber: parseInt(rowNumber, 10),
        resolvedStudentId
      }));

      const res = await api.post(`/import/fees/${jobId}/resolve`, { resolutions: resArray });
      
      if (res.data.status === 'READY_FOR_PREVIEW') {
        await fetchPreview(jobId);
      } else {
        toast.error('Failed to fully resolve. Please check again.');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Error resolving ambiguity');
    } finally {
      setIsProcessing(false);
    }
  };

  // STEP 3: Preview
  const fetchPreview = async (id) => {
    setIsProcessing(true);
    try {
      const res = await api.post(`/import/fees/${id}/preview`);
      setPreviewData(res.data);
      setCurrentStep(3);
    } catch (error) {
      const msg = error.response?.data?.message || 'Failed to generate preview';
      toast.error(msg);
      throw error;
    } finally {
      setIsProcessing(false);
    }
  };

  // STEP 4: Confirm
  const handleConfirm = async () => {
    setIsProcessing(true);
    try {
      const res = await api.post(`/import/fees/${jobId}/confirm`);
      toast.success(res.data.message);
      setCurrentStep(4);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to confirm import');
    } finally {
      setIsProcessing(false);
    }
  };

  const downloadTemplate = async () => {
    try {
      const response = await api.get('/import/template/fees', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'fees_template.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error('Failed to download template');
    }
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
        <div>
          <h2 className="text-xl font-bold text-ink capitalize">Fee Import Wizard</h2>
          <p className="text-ink-muted text-sm mt-1">Multi-stage onboarding to ensure 100% financial correctness.</p>
        </div>
        {currentStep === 1 && (
          <Button variant="soft" size="sm" onClick={downloadTemplate}>
            Download Template
          </Button>
        )}
      </div>

      {/* STEP 1: Upload */}
      {currentStep === 1 && (
        <form onSubmit={handleUpload}>
          <div className={`border-2 border-dashed rounded-3xl p-10 text-center transition-all duration-300 relative ${file ? 'border-blue-400 bg-blue-50/30' : 'border-hairline hover:border-blue-400 hover:bg-surface-subtle'}`}>
            <input 
              type="file" 
              accept=".xlsx, .csv" 
              onChange={e => setFile(e.target.files[0])}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
            />
            <div className="pointer-events-none">
              <div className={`mx-auto w-16 h-16 mb-4 rounded-full flex items-center justify-center transition-colors ${file ? 'bg-blue-100 text-blue-600' : 'bg-surface-subtle text-ink-subtle'}`}>
                {file ? <FileSpreadsheet className="w-8 h-8" /> : <Upload className="w-8 h-8" />}
              </div>
              {file ? (
                <div>
                  <p className="text-lg font-semibold text-ink mb-1">{file.name}</p>
                  <p className="text-sm text-ink-muted">Ready to validate & match</p>
                </div>
              ) : (
                <div>
                  <p className="text-lg font-semibold text-ink mb-1">Click or drag file to upload</p>
                  <p className="text-sm text-ink-muted">Support for .xlsx, .csv</p>
                </div>
              )}
            </div>
          </div>

          <div className="mt-8 flex justify-end">
            <Button type="submit" size="lg" disabled={!file} loading={isProcessing}>
              {isProcessing ? 'Processing...' : 'Upload & Validate'}
            </Button>
          </div>
        </form>
      )}

      {/* STEP 2: Ambiguity Resolution */}
      {currentStep === 2 && (
        <div className="space-y-6">
          <div className="bg-amber-50 p-4 rounded-xl border border-amber-100 flex items-start">
            <AlertCircle className="w-5 h-5 text-amber-600 mr-3 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-amber-900">Manual Mapping Required</h3>
              <p className="text-sm text-amber-700 mt-1">
                Matched {matchingStats?.matchedRows} rows perfectly, but {ambiguousRows.length} rows could not be matched automatically. Please select the correct student for each row below.
              </p>
            </div>
          </div>

          <div className="border border-hairline rounded-xl overflow-hidden max-h-scroll-list overflow-y-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-subtle sticky top-0 border-b border-hairline">
                <tr>
                  <th className="p-3 font-semibold text-ink-secondary">Row</th>
                  <th className="p-3 font-semibold text-ink-secondary">Spreadsheet Data</th>
                  <th className="p-3 font-semibold text-ink-secondary">Map To Student</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {ambiguousRows.map((row) => (
                  <tr key={row.rowNumber}>
                    <td className="p-3 text-ink-muted font-mono">#{row.rowNumber}</td>
                    <td className="p-3">
                      <div className="font-medium text-ink">{row.studentName || 'No Name'}</div>
                      <div className="text-xs text-ink-muted">ERP: {row.erpId || '-'} | Class: {row.className} {row.section}</div>
                    </td>
                    <td className="p-3">
                      <EntityCombobox
                        options={allStudents}
                        value={resolutions[row.rowNumber] || ''}
                        onChange={(val) => handleResolve(row.rowNumber, val)}
                        placeholder="Select Student..."
                        searchPlaceholder="Search by name or ERP ID..."
                        getDisplayValue={(s) => `${s.name} (${s.erpId}) - ${s.studentProfile?.section?.class?.name || ''}`}
                        filterFn={(options, query) => options.filter(s =>
                          s.name.toLowerCase().includes(query.toLowerCase()) ||
                          (s.erpId || '').toLowerCase().includes(query.toLowerCase())
                        )}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end pt-4">
            <Button size="lg" onClick={submitResolutions} disabled={Object.keys(resolutions).length < ambiguousRows.length} loading={isProcessing}>
              {isProcessing ? 'Resolving...' : 'Confirm Mapping & Preview'}
            </Button>
          </div>
        </div>
      )}

      {/* STEP 3: Preview */}
      {currentStep === 3 && previewData && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-ink">Financial Reconciliation Preview</h3>
            <span className="px-3 py-1 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-full">Ready for Commit</span>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-5 bg-surface-subtle rounded-2xl border border-hairline text-center">
              <div className="text-sm font-semibold text-ink-muted mb-1">Total Fee Invoices</div>
              <div className="text-2xl font-black text-ink">₹{(previewData.totalInvoiceAmount / 100).toLocaleString('en-IN')}</div>
              <div className="text-xs text-ink-subtle mt-2">{previewData.invoiceCount} invoices to generate</div>
            </div>
            <div className="p-5 bg-emerald-50 rounded-2xl border border-emerald-100 text-center">
              <div className="text-sm font-semibold text-emerald-700 mb-1">Total Paid</div>
              <div className="text-2xl font-black text-emerald-700">₹{(previewData.totalPaymentAmount / 100).toLocaleString('en-IN')}</div>
              <div className="text-xs text-emerald-600/70 mt-2">{previewData.paymentCount} payments recorded</div>
            </div>
            <div className="p-5 bg-amber-50 rounded-2xl border border-amber-100 text-center">
              <div className="text-sm font-semibold text-amber-700 mb-1">Outstanding Balance</div>
              <div className="text-2xl font-black text-amber-700">₹{(previewData.outstanding / 100).toLocaleString('en-IN')}</div>
              <div className="text-xs text-amber-600/70 mt-2">To be collected</div>
            </div>
          </div>

          <div className="flex justify-end pt-4">
            <Button size="lg" onClick={handleConfirm} loading={isProcessing}>
              {isProcessing ? 'Committing...' : 'Confirm & Import Data'}
            </Button>
          </div>
        </div>
      )}

      {/* STEP 4: Completed */}
      {currentStep === 4 && (
        <div className="text-center py-8">
          <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 className="w-10 h-10 text-emerald-600" />
          </div>
          <h2 className="text-2xl font-black text-ink mb-2">Import Successful!</h2>
          <p className="text-ink-muted mb-8">All fee records and payments have been permanently saved to the database.</p>
          <Button
            variant="secondary"
            size="lg"
            onClick={() => {
              setFile(null);
              setJobId(null);
              setCurrentStep(1);
            }}
          >
            Import Another File
          </Button>
        </div>
      )}
    </div>
  );
}
