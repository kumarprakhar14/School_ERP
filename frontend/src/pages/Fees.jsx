import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api';
import { unwrapPaginated } from '../lib/unwrapPaginated';
import useAuthStore from '../store/authStore';
import useDebounce from '../hooks/useDebounce';
import { toast } from 'sonner';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import ResponsiveTable from '../components/ui/ResponsiveTable';
import EntityCombobox from '../components/ui/EntityCombobox';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import SegmentedTabs from '../components/ui/SegmentedTabs';
import ModalShell from '../components/ui/ModalShell';
import { TableSkeleton } from '../components/ui/Skeleton';
import { DollarSign, CheckCircle, Clock, Plus, X, Search, AlertCircle, FileText, ArrowDownLeft, ArrowUpRight, Edit2, Trash2, QrCode, ShieldCheck } from 'lucide-react';
import UpiPaymentModal from '../components/UpiPaymentModal';
import PaymentVerification from '../components/PaymentVerification';

const formatDateInput = (value) => {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.slice(0, 10);
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export default function Fees() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [activeTab, setActiveTab] = useState('summary'); // 'summary' or 'history'
  const [feeSummary, setFeeSummary] = useState([]);
  const [feeHistory, setFeeHistory] = useState([]);
  const [students, setStudents] = useState([]);
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  const [studentSummaryMap, setStudentSummaryMap] = useState({});
  const [studentSummaryStatus, setStudentSummaryStatus] = useState({});
  const [selectedStudentInvoices, setSelectedStudentInvoices] = useState([]);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  
  const [searchSummary, setSearchSummary] = useState('');
  const [searchHistory, setSearchHistory] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [summaryPage, setSummaryPage] = useState(1);
  const [summaryPagination, setSummaryPagination] = useState(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPagination, setHistoryPagination] = useState(null);
  const debouncedSearchSummary = useDebounce(searchSummary, 350);
  const debouncedSearchHistory = useDebounce(searchHistory, 350);
  const debouncedStudentQuery = useDebounce(studentSearchQuery, 300);
  const summaryReqIdRef = useRef(0);
  const historyReqIdRef = useRef(0);
  const outstandingReqIdRef = useRef(0);
  const lastSummaryQueryRef = useRef(debouncedSearchSummary);
  const lastHistoryQueryRef = useRef(debouncedSearchHistory);

  // True when any search/filter control on the tab is active (drives the no-results empty state)
  const hasSummaryFilters = Boolean(searchSummary.trim()) || statusFilter !== 'ALL';
  const hasHistoryFilters = Boolean(searchHistory.trim()) || typeFilter !== 'ALL';

  // Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [transactionType, setTransactionType] = useState('INVOICE'); // 'INVOICE' or 'PAYMENT'
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editingHasUtr, setEditingHasUtr] = useState(false);

  // Delete Confirm State
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [recordToDelete, setRecordToDelete] = useState(null);
  const [deleteMessage, setDeleteMessage] = useState('');
  
  const [selectedInvoiceForUpi, setSelectedInvoiceForUpi] = useState(null);

  const [invoiceForm, setInvoiceForm] = useState({
    studentId: '', amount: '', month: new Date().getMonth() + 1, year: new Date().getFullYear(), dueDate: '', remarks: ''
  });

  const [paymentForm, setPaymentForm] = useState({
    studentId: '', invoiceId: '', amount: '', paymentMode: '', referenceNo: '', utr: '', remarks: ''
  });

  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  const fetchStudentsData = async (q = '') => {
    if (user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') {
      try {
        const params = { role: 'STUDENT', limit: 50 };
        if (q && q.trim()) params.q = q.trim();
        const studentsRes = await api.get('/users', { params });
        const unwrappedStudents = unwrapPaginated(studentsRes);
        const arr = unwrappedStudents.data || studentsRes.data;
        const formattedStudents = (Array.isArray(arr) ? arr : []).map(student => {
          const section = student.studentProfile?.section;
          const className = section?.class?.name || '';
          const sectionName = section?.name || '';
          return { ...student, classDetails: section ? `${className} ${sectionName}`.trim() : '' };
        });
        setStudents(prev => {
          const selectedIds = new Set([invoiceForm.studentId, paymentForm.studentId].filter(Boolean));
          const preserved = prev.filter(s => selectedIds.has(s.id) && !formattedStudents.some(f => f.id === s.id));
          return [...preserved, ...formattedStudents];
        });
      } catch (error) {
        console.error(error);
        toast.error(error.response?.data?.message || 'Couldn\'t load students.');
      }
    }
  };

  const fetchStudentOutstandingInvoices = async (studentId) => {
    const reqId = ++outstandingReqIdRef.current;
    if (!studentId) {
      setSelectedStudentInvoices([]);
      return;
    }
    try {
      const firstRes = await api.get('/fees/history', {
        params: { studentId, type: 'INVOICE', limit: 100, page: 1 }
      });
      if (reqId !== outstandingReqIdRef.current) return;

      const firstUnwrapped = unwrapPaginated(firstRes);
      const collected = Array.isArray(firstUnwrapped.data) ? [...firstUnwrapped.data] : [];
      const totalPages = Math.min(20, Math.max(1, firstUnwrapped.pagination?.totalPages || 1));

      if (totalPages > 1) {
        const restPages = [];
        for (let p = 2; p <= totalPages; p += 1) {
          restPages.push(
            api.get('/fees/history', {
              params: { studentId, type: 'INVOICE', limit: 100, page: p }
            })
          );
        }
        const restResponses = await Promise.all(restPages);
        if (reqId !== outstandingReqIdRef.current) return;
        restResponses.forEach((res) => {
          const pageData = unwrapPaginated(res).data;
          if (Array.isArray(pageData)) collected.push(...pageData);
        });
      }

      const seen = new Set();
      const deduped = collected.filter((inv) => {
        if (!inv?.id || seen.has(inv.id)) return false;
        seen.add(inv.id);
        return true;
      });
      setSelectedStudentInvoices(deduped);
    } catch (error) {
      if (reqId !== outstandingReqIdRef.current) return;
      console.error(error);
      setSelectedStudentInvoices([]);
      toast.error(error.response?.data?.message || 'Couldn\'t load invoices for this student.');
    }
  };

  const ensureStudentSummaryLoaded = async (studentId) => {
    if (!studentId) return;
    if (feeSummary.some(x => x.student?.id === studentId) || studentSummaryMap[studentId]) {
      setStudentSummaryStatus(prev => (prev[studentId] === 'loaded' ? prev : { ...prev, [studentId]: 'loaded' }));
      return;
    }
    if (studentSummaryStatus[studentId] === 'loading') return;

    setStudentSummaryStatus(prev => ({ ...prev, [studentId]: 'loading' }));
    try {
      const res = await api.get('/fees/summary', { params: { studentId, limit: 1, page: 1 } });
      const rows = unwrapPaginated(res).data || [];
      const match = rows.find(r => r.student?.id === studentId);
      if (match) {
        setStudentSummaryMap(prev => ({ ...prev, [studentId]: match }));
        setStudentSummaryStatus(prev => ({ ...prev, [studentId]: 'loaded' }));
      } else {
        setStudentSummaryStatus(prev => ({ ...prev, [studentId]: 'error' }));
      }
    } catch (error) {
      console.error(error);
      setStudentSummaryStatus(prev => ({ ...prev, [studentId]: 'error' }));
    }
  };

  const fetchSummaryData = async (opts = {}) => {
    const reqId = ++summaryReqIdRef.current;
    const sPage = opts.summaryPage ?? summaryPage;
    const qSummary = opts.debouncedSearchSummary ?? debouncedSearchSummary;
    const sStatus = opts.statusFilter ?? statusFilter;
    
    if (sPage === 1) setSummaryLoading(true);
    try {
      const summaryParams = { page: sPage, limit: 20 };
      if (qSummary) summaryParams.q = qSummary;
      if (sStatus && sStatus !== 'ALL') summaryParams.status = sStatus;
      
      const summaryRes = await api.get('/fees/summary', { params: summaryParams });
      if (reqId !== summaryReqIdRef.current) return;
      setSummaryError(false);
      const sumUnwrapped = unwrapPaginated(summaryRes);
      const rows = sumUnwrapped.data || [];
      
      if (sPage === 1) {
        setFeeSummary(rows);
      } else {
        setFeeSummary(prev => {
          const seen = new Set(prev.map(item => item.student?.id).filter(Boolean));
          const uniqueNew = rows.filter(item => !item.student?.id || !seen.has(item.student.id));
          return [...prev, ...uniqueNew];
        });
      }
      setSummaryPagination(sumUnwrapped.pagination);
      if (rows.length > 0) {
        setStudentSummaryMap(prev => {
          const next = { ...prev };
          rows.forEach(r => { if (r.student?.id) next[r.student.id] = r; });
          return next;
        });
      }
    } catch (error) {
      if (reqId !== summaryReqIdRef.current) return;
      console.error(error);
      setSummaryError(true);
      toast.error(error.response?.data?.message || 'Failed to load fee summaries.');
    } finally {
      if (reqId === summaryReqIdRef.current) {
        setSummaryLoading(false);
      }
    }
  };

  const fetchHistoryData = async (opts = {}) => {
    const reqId = ++historyReqIdRef.current;
    const hPage = opts.historyPage ?? historyPage;
    const qHistory = opts.debouncedSearchHistory ?? debouncedSearchHistory;
    const hType = opts.typeFilter ?? typeFilter;
    
    if (hPage === 1) setHistoryLoading(true);
    try {
      const historyParams = { page: hPage, limit: 20 };
      if (qHistory) historyParams.q = qHistory;
      if (hType && hType !== 'ALL') historyParams.type = hType;
      
      const historyRes = await api.get('/fees/history', { params: historyParams });
      if (reqId !== historyReqIdRef.current) return;
      setHistoryError(false);
      const histUnwrapped = unwrapPaginated(historyRes);
      
      if (hPage === 1) {
        setFeeHistory(histUnwrapped.data || []);
      } else {
        const nextRows = histUnwrapped.data || [];
        setFeeHistory(prev => {
          const seen = new Set(prev.map(item => `${item.type}-${item.id}`));
          const uniqueNew = nextRows.filter(item => !seen.has(`${item.type}-${item.id}`));
          return [...prev, ...uniqueNew];
        });
      }
      setHistoryPagination(histUnwrapped.pagination);
    } catch (error) {
      if (reqId !== historyReqIdRef.current) return;
      console.error(error);
      setHistoryError(true);
      toast.error(error.response?.data?.message || 'Failed to load fee history.');
    } finally {
      if (reqId === historyReqIdRef.current) {
        setHistoryLoading(false);
      }
    }
  };

  // Search students for combobox
  useEffect(() => {
    if (user) {
      fetchStudentsData(debouncedStudentQuery);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, debouncedStudentQuery]);

  // Fetch Summary when user, page, search, or status changes
  useEffect(() => {
    if (!user) return;
    if (lastSummaryQueryRef.current !== debouncedSearchSummary && summaryPage !== 1) {
      lastSummaryQueryRef.current = debouncedSearchSummary;
      setSummaryPage(1);
      return;
    }
    lastSummaryQueryRef.current = debouncedSearchSummary;
    fetchSummaryData({ summaryPage, debouncedSearchSummary, statusFilter });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, summaryPage, debouncedSearchSummary, statusFilter]);

  // Fetch History when user, page, search, or type changes
  useEffect(() => {
    if (!user) return;
    if (lastHistoryQueryRef.current !== debouncedSearchHistory && historyPage !== 1) {
      lastHistoryQueryRef.current = debouncedSearchHistory;
      setHistoryPage(1);
      return;
    }
    lastHistoryQueryRef.current = debouncedSearchHistory;
    fetchHistoryData({ historyPage, debouncedSearchHistory, typeFilter });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, historyPage, debouncedSearchHistory, typeFilter]);

  // Fetch full outstanding invoices & summary whenever modal student selection changes
  useEffect(() => {
    if (paymentForm.studentId) {
      fetchStudentOutstandingInvoices(paymentForm.studentId);
      ensureStudentSummaryLoaded(paymentForm.studentId);
    } else {
      setSelectedStudentInvoices([]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentForm.studentId]);

  useEffect(() => {
    if (invoiceForm.studentId) {
      ensureStudentSummaryLoaded(invoiceForm.studentId);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceForm.studentId]);

  const resetForms = () => {
    setInvoiceForm({ studentId: '', amount: '', month: new Date().getMonth() + 1, year: new Date().getFullYear(), dueDate: '', remarks: '' });
    setPaymentForm({ studentId: '', invoiceId: '', amount: '', paymentMode: '', referenceNo: '', utr: '', remarks: '' });
    setIsEditing(false);
    setEditingId(null);
    setEditingHasUtr(false);
  };

  const handleOpenAddModal = () => {
    resetForms();
    setShowAddModal(true);
  };

  const handleQuickInvoice = (studentId) => {
    resetForms();
    setTransactionType('INVOICE');
    setInvoiceForm(prev => ({ ...prev, studentId }));
    setShowAddModal(true);
  };

  const refreshAfterMutation = () => {
    setStudentSummaryMap({});
    setStudentSummaryStatus({});
    if (summaryPage === 1) {
      fetchSummaryData({ summaryPage: 1, debouncedSearchSummary, statusFilter });
    } else {
      setSummaryPage(1);
    }
    if (historyPage === 1) {
      fetchHistoryData({ historyPage: 1, debouncedSearchHistory, typeFilter });
    } else {
      setHistoryPage(1);
    }
  };

  const handleCreateInvoice = async (e) => {
    e.preventDefault();
    try {
      if (isEditing) {
        await api.put(`/fees/invoice/${editingId}`, invoiceForm);
        toast.success('Invoice updated successfully');
      } else {
        await api.post('/fees/invoice', invoiceForm);
        toast.success('Invoice created successfully');
      }
      setShowAddModal(false);
      resetForms();
      refreshAfterMutation();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to save invoice');
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    try {
      if (isEditing) {
        const updatePayload = {
          amount: paymentForm.amount,
          paymentMode: paymentForm.paymentMode,
          referenceNo: paymentForm.referenceNo,
          remarks: paymentForm.remarks,
        };
        if (paymentForm.paymentMode === 'UPI' || paymentForm.utr || editingHasUtr) {
          updatePayload.utr = paymentForm.utr.trim() || null;
        }
        await api.put(`/fees/payment/${editingId}`, updatePayload);
        toast.success('Payment updated successfully');
      } else {
        await api.post('/fees/payment', paymentForm);
        toast.success('Payment recorded successfully');
      }
      setShowAddModal(false);
      resetForms();
      refreshAfterMutation();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to save payment');
    }
  };

  const handleEdit = (fee) => {
    setIsEditing(true);
    setEditingId(fee.id);
    if (fee.type === 'Invoice') {
      setTransactionType('INVOICE');
      setInvoiceForm({
        studentId: fee.student.id,
        amount: (fee.amount / 100).toString(),
        month: fee.month,
        year: fee.year,
        dueDate: formatDateInput(fee.dueDate),
        remarks: fee.remarks || ''
      });
    } else {
      setTransactionType('PAYMENT');
      setEditingHasUtr(Boolean(fee.utr));
      setPaymentForm({
        studentId: fee.student.id,
        invoiceId: '',
        amount: (fee.amount / 100).toString(),
        paymentMode: fee.paymentMode || (fee.utr ? 'UPI' : ''),
        referenceNo: fee.referenceNo || '',
        utr: fee.utr || '',
        remarks: fee.remarks || ''
      });
    }
    setShowAddModal(true);
  };

  const handleDeleteClick = (fee) => {
    setRecordToDelete(fee);
    if (fee.type === 'Invoice') {
      if (typeof fee.paymentCount === 'number') {
        const totalPayments = fee.paymentCount;
        const totalAmount = typeof fee.allPaymentsAmount === 'number' ? fee.allPaymentsAmount : 0;
        if (totalPayments > 0) {
          setDeleteMessage(`This invoice contains ${totalPayments} payment record(s) totaling ₹${(totalAmount / 100).toFixed(2)}. Deleting the invoice will also remove all associated payments and may affect financial reports. This action cannot be undone.`);
        } else {
          setDeleteMessage('Are you sure you want to delete this invoice? This action cannot be undone.');
        }
      } else {
        setDeleteMessage('Deleting this invoice will also remove any associated payment records and may affect financial reports. This action cannot be undone.');
      }
    } else {
      setDeleteMessage('Are you sure you want to delete this payment? This action cannot be undone.');
    }
    setShowDeleteConfirm(true);
  };

  const handleConfirmDelete = async () => {
    try {
      if (recordToDelete.type === 'Invoice') {
        await api.delete(`/fees/invoice/${recordToDelete.id}`);
        toast.success('Invoice deleted successfully');
      } else {
        await api.delete(`/fees/payment/${recordToDelete.id}`);
        toast.success('Payment deleted successfully');
      }
      setShowDeleteConfirm(false);
      setRecordToDelete(null);
      fetchStudentsData(debouncedStudentQuery);
      refreshAfterMutation();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete record');
    }
  };

  // Server-driven when paginated, fallback client filter during transition
  const filteredSummary = feeSummary;
  const filteredHistory = feeHistory;

  const outstandingInvoices = selectedStudentInvoices
    .map(inv => {
      const paid = typeof inv.paidAmount === 'number'
        ? inv.paidAmount
        : feeHistory
            .filter(h => h.type === 'Payment' && h.invoiceNumber === inv.invoiceNumber && h.status === 'SUCCESS')
            .reduce((sum, p) => sum + p.amount, 0);
      return { ...inv, outstandingAmount: Math.max(0, inv.amount - paid) };
    })
    .filter(inv => inv.outstandingAmount > 0);

  const renderStudentDetailsCard = (selectedStudentId) => {
    if (!selectedStudentId) return null;
    const s = students.find(x => x.id === selectedStudentId);
    if (!s) return null;
    const summary = feeSummary.find(x => x.student.id === selectedStudentId) || studentSummaryMap[selectedStudentId];
    const loadState = studentSummaryStatus[selectedStudentId];
    
    return (
      <div className="mt-3 p-4 bg-surface-subtle border border-hairline rounded-xl flex flex-col gap-2 tabular-nums">
        <div className="flex justify-between items-center">
          <span className="text-xs text-ink-muted">Class</span>
          <span className="text-sm font-medium text-ink">{s.classDetails}</span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-xs text-ink-muted">Admission No</span>
          <span className="text-sm font-mono text-ink">{s.erpId}</span>
        </div>
        <div className="flex justify-between items-center pt-2 border-t border-hairline mt-1">
          <span className="text-xs font-semibold text-ink-secondary">Outstanding Fees</span>
          {summary ? (
            <span className={`text-sm font-mono font-bold ${summary.dueAmount > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
              ₹{(summary.dueAmount / 100).toFixed(2)}
            </span>
          ) : loadState === 'error' ? (
            <span className="text-xs text-ink-muted italic">Balance unavailable</span>
          ) : (
            <span className="text-xs text-ink-subtle italic">Loading balance...</span>
          )}
        </div>
      </div>
    );
  };

  const renderComboboxItem = (s) => {
    const summary = feeSummary.find(x => x.student.id === s.id) || studentSummaryMap[s.id];
    const dueAmount = summary?.dueAmount;
    
    return (
      <div className="flex flex-col w-full pr-2 tabular-nums">
        <div className="flex justify-between items-center gap-2">
          <span className="font-semibold text-ink">{s.name}</span>
          {dueAmount === undefined ? null : dueAmount > 0 ? (
            <Badge tone="danger">Due: ₹{(dueAmount / 100).toFixed(2)}</Badge>
          ) : (
            <Badge tone="success">No Dues</Badge>
          )}
        </div>
        <div className="flex items-center gap-2 mt-1">
          <span className="text-xs font-mono text-ink-muted bg-surface px-1.5 py-0.5 rounded border border-hairline">{s.erpId}</span>
          {s.classDetails && <span className="text-xs text-ink-muted">{s.classDetails}</span>}
        </div>
      </div>
    );
  };

  const feeTabs = [
    { value: 'summary', label: 'Student Fee Summary' },
    { value: 'history', label: 'Transaction History' },
    ...((user?.role === 'ADMIN' || user?.role === 'ACCOUNTS')
      ? [{ value: 'verification', label: 'Verification', icon: ShieldCheck }]
      : []),
  ];

  const renderSummaryStatusBadge = (status) => {
    if (status === 'NO_FEES') return <Badge tone="neutral">No Fees</Badge>;
    if (status === 'PAID') return <Badge tone="success">Paid</Badge>;
    if (status === 'PARTIALLY_PAID') return <Badge tone="primary">Partial</Badge>;
    if (status === 'PENDING') return <Badge tone="warning">Pending</Badge>;
    if (status === 'OVERDUE') return <Badge tone="danger">Overdue</Badge>;
    return null;
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <PageHeader
        title="Accounts & Fees"
        subtitle="Manage student fee summaries, invoices, manual receipts, and UPI verifications."
        actions={
          (user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') && (
            <Button onClick={handleOpenAddModal}>
              <Plus className="w-4 h-4" /> Add Transaction
            </Button>
          )
        }
      />

      <SegmentedTabs tabs={feeTabs} value={activeTab} onChange={setActiveTab} />

      <>
          {/* TAB A: SUMMARY */}
          {activeTab === 'summary' && (
            <div className="space-y-4">
              <div className="flex flex-col xl:flex-row gap-3 bg-surface p-3.5 rounded-2xl border border-hairline justify-between items-start xl:items-center">
                <div className="relative w-full xl:w-72 shrink-0">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
                  <input 
                    type="text" 
                    placeholder="Search student or ERP ID..." 
                    value={searchSummary}
                    onChange={(e) => setSearchSummary(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-surface-subtle border border-hairline rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-colors"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    { val: 'NO_FEES', label: 'No Fees', Icon: FileText, active: 'bg-surface-muted text-ink border-hairline-strong' },
                    { val: 'PAID', label: 'Paid', Icon: CheckCircle, active: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
                    { val: 'PARTIALLY_PAID', label: 'Partial', Icon: DollarSign, active: 'bg-blue-50 text-blue-800 border-blue-200' },
                    { val: 'PENDING', label: 'Pending', Icon: Clock, active: 'bg-amber-50 text-amber-800 border-amber-200' },
                    { val: 'OVERDUE', label: 'Overdue', Icon: AlertCircle, active: 'bg-red-50 text-red-800 border-red-200' }
                  ].map(opt => (
                    <button
                      key={opt.val}
                      onClick={() => { setSummaryPage(1); setStatusFilter(statusFilter === opt.val ? 'ALL' : opt.val); }}
                      className={`flex items-center px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        statusFilter === opt.val 
                          ? opt.active
                          : 'bg-surface text-ink-muted border-hairline hover:bg-surface-subtle hover:text-ink'
                      }`}
                    >
                      <opt.Icon className="w-3.5 h-3.5 mr-1.5" />
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              
              {summaryLoading && summaryPage === 1 ? (
                <TableSkeleton rows={6} columns={7} />
              ) : (
                <ResponsiveTable
                  data={filteredSummary}
                  hasMore={summaryPagination?.totalPages > summaryPage}
                  onLoadMore={() => setSummaryPage(p => p + 1)}
                  keyExtractor={(item) => item.student.id}
                  error={summaryError}
                  onRetry={() => fetchSummaryData()}
                  emptyVariant={hasSummaryFilters ? 'no-results' : 'default'}
                  emptyTitle={hasSummaryFilters ? 'No students match your filters' : undefined}
                  emptyMessage={hasSummaryFilters
                    ? 'Try a different search term or clear the status filter.'
                    : 'Student fee summaries will appear here once billing starts.'}
                  emptyIcon={hasSummaryFilters ? Search : DollarSign}
                  emptyAction={hasSummaryFilters ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => { setSearchSummary(''); setStatusFilter('ALL'); setSummaryPage(1); }}
                    >
                      Clear search &amp; filters
                    </Button>
                  ) : undefined}
                  columns={[
                    {
                      header: 'Student',
                      render: (summary) => (
                        <div>
                          <p className="font-semibold text-ink">{summary.student.name}</p>
                          <p className="text-xs text-ink-muted font-mono mt-0.5">{summary.student.erpId}</p>
                        </div>
                      )
                    },
                    { header: 'Class/Sec', render: (s) => <span className="text-sm text-ink-secondary">{s.student.classDetails}</span> },
                    { header: 'Total Billed', render: (s) => <span className="font-mono font-medium text-ink-secondary tabular-nums">₹{(s.totalAmount / 100).toFixed(2)}</span> },
                    { header: 'Amount Due', render: (s) => <span className="font-mono font-bold text-ink tabular-nums">₹{(s.dueAmount / 100).toFixed(2)}</span> },
                    { header: 'Due Date', render: (s) => <span className="text-sm text-ink-secondary tabular-nums">{s.dueDate ? new Date(s.dueDate).toLocaleDateString() : '-'}</span> },
                    {
                      header: 'Status',
                      render: (summary) => renderSummaryStatusBadge(summary.status)
                    },
                    {
                      header: 'Action',
                      align: 'right',
                      render: (summary) => (
                        summary.status === 'NO_FEES' ? (
                          (user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') ? (
                            <button onClick={() => handleQuickInvoice(summary.student.id)} className="text-blue-700 hover:text-blue-800 text-xs font-semibold bg-blue-50 border border-blue-200 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors cursor-pointer">
                              Create Invoice
                            </button>
                          ) : (
                            <span className="text-ink-subtle text-xs">-</span>
                          )
                        ) : (
                          <button onClick={() => { setHistoryPage(1); setSearchHistory(summary.student.erpId); setActiveTab('history'); }} className="text-emerald-800 hover:text-emerald-900 text-xs font-semibold bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 px-3 py-1.5 rounded-lg transition-colors cursor-pointer">
                            View History
                          </button>
                        )
                      )
                    }
                  ]}
                  renderMobileCard={(summary) => (
                    <div className="bg-surface rounded-2xl border border-hairline p-4 space-y-3">
                      <div className="flex justify-between items-start border-b border-hairline pb-3">
                        <div>
                          <h3 className="font-semibold text-ink">{summary.student.name}</h3>
                          <p className="text-xs text-ink-muted font-mono">ID: {summary.student.erpId}</p>
                        </div>
                        <div>{renderSummaryStatusBadge(summary.status)}</div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-sm tabular-nums">
                        <div><span className="text-ink-muted text-xs block">Total Billed</span><span className="font-mono font-medium text-ink-secondary">₹{(summary.totalAmount / 100).toFixed(2)}</span></div>
                        <div><span className="text-ink-muted text-xs block">Amount Due</span><span className="font-mono font-bold text-ink">₹{(summary.dueAmount / 100).toFixed(2)}</span></div>
                        <div><span className="text-ink-muted text-xs block">Due Date</span><span>{summary.dueDate ? new Date(summary.dueDate).toLocaleDateString() : '-'}</span></div>
                        <div><span className="text-ink-muted text-xs block">Class</span><span>{summary.student.classDetails}</span></div>
                      </div>
                      <div className="pt-1">
                        {summary.status === 'NO_FEES' ? (
                          (user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') ? (
                            <button onClick={() => handleQuickInvoice(summary.student.id)} className="w-full text-center text-blue-700 text-xs font-semibold bg-blue-50 border border-blue-200 hover:bg-blue-100 px-3 py-2 rounded-xl transition-colors cursor-pointer">
                              Create Invoice
                            </button>
                          ) : null
                        ) : (
                          <button onClick={() => { setHistoryPage(1); setSearchHistory(summary.student.erpId); setActiveTab('history'); }} className="w-full text-center text-emerald-800 text-xs font-semibold bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 px-3 py-2 rounded-xl transition-colors cursor-pointer">
                            View History
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                />
              )}
            </div>
          )}

          {/* TAB B: HISTORY */}
          {activeTab === 'history' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3 bg-surface p-3.5 rounded-2xl border border-hairline justify-between items-start sm:items-center">
                <div className="relative w-full sm:w-80 shrink-0">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
                  <input 
                    type="text" 
                    placeholder="Search student, ERP ID, Ref No, or Invoice..." 
                    value={searchHistory}
                    onChange={(e) => setSearchHistory(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-surface-subtle border border-hairline rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-colors"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    { val: 'INVOICE', label: 'Invoices', Icon: user?.role === 'STUDENT' ? ArrowDownLeft : ArrowUpRight, active: 'bg-amber-50 text-amber-800 border-amber-200' },
                    { val: 'PAYMENT', label: 'Payments', Icon: user?.role === 'STUDENT' ? ArrowUpRight : ArrowDownLeft, active: 'bg-emerald-50 text-emerald-800 border-emerald-200' }
                  ].map(opt => (
                    <button
                      key={opt.val}
                      onClick={() => { setHistoryPage(1); setTypeFilter(typeFilter === opt.val ? 'ALL' : opt.val); }}
                      className={`flex items-center px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        typeFilter === opt.val 
                          ? opt.active
                          : 'bg-surface text-ink-muted border-hairline hover:bg-surface-subtle hover:text-ink'
                      }`}
                    >
                      <opt.Icon className="w-3.5 h-3.5 mr-1.5" />
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {historyLoading && historyPage === 1 ? (
                <TableSkeleton rows={6} columns={6} />
              ) : (
                <ResponsiveTable
                  data={filteredHistory}
                  hasMore={historyPagination?.totalPages > historyPage}
                  onLoadMore={() => setHistoryPage(p => p + 1)}
                  keyExtractor={(item) => item.id}
                  error={historyError}
                  onRetry={() => fetchHistoryData()}
                  emptyVariant={hasHistoryFilters ? 'no-results' : 'default'}
                  emptyTitle={hasHistoryFilters ? 'No transactions match your filters' : undefined}
                  emptyMessage={hasHistoryFilters
                    ? 'Try a different search term or switch the invoices/payments filter.'
                    : 'Invoices and payments will appear here as fees are billed and collected.'}
                  emptyIcon={hasHistoryFilters ? Search : FileText}
                  emptyAction={hasHistoryFilters ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => { setSearchHistory(''); setTypeFilter('ALL'); setHistoryPage(1); }}
                    >
                      Clear search &amp; filters
                    </Button>
                  ) : undefined}
                  columns={[
                    {
                      header: 'Transaction',
                      render: (fee) => (
                        <div className="flex items-center gap-3">
                          {fee.type === 'Invoice' ? (
                            <div className="w-8 h-8 rounded-full bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0" title="Invoice (Charge)">
                              {user?.role === 'STUDENT' ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                            </div>
                          ) : fee.status === 'REJECTED' ? (
                            <div className="w-8 h-8 rounded-full bg-red-50 border border-red-200 text-red-700 flex items-center justify-center shrink-0" title="Payment (Rejected)">
                              <X className="w-4 h-4" />
                            </div>
                          ) : fee.status === 'PENDING_VERIFICATION' ? (
                            <div className="w-8 h-8 rounded-full bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0" title="Payment (Pending Verification)">
                              <Clock className="w-4 h-4" />
                            </div>
                          ) : fee.status === 'SUCCESS' ? (
                            <div className="w-8 h-8 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0" title="Payment (Received)">
                              {user?.role === 'STUDENT' ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownLeft className="w-4 h-4" />}
                            </div>
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-surface-muted border border-hairline text-ink-muted flex items-center justify-center shrink-0" title={`Payment (${fee.status || 'Unknown'})`}>
                              <Clock className="w-4 h-4" />
                            </div>
                          )}
                          <div>
                            <p className="font-semibold text-ink">{fee.student?.name}</p>
                            <p className="text-xs text-ink-muted font-mono mt-0.5">{fee.student?.erpId}</p>
                          </div>
                        </div>
                      )
                    },
                    {
                      header: 'Amount',
                      render: (fee) => {
                        const colorClass = fee.type !== 'Payment'
                          ? 'text-ink'
                          : fee.status === 'SUCCESS'
                            ? 'text-emerald-700'
                            : fee.status === 'REJECTED'
                              ? 'text-red-700'
                              : fee.status === 'PENDING_VERIFICATION'
                                ? 'text-amber-700'
                                : 'text-ink-secondary';
                        const prefix = fee.type === 'Payment' && fee.status === 'SUCCESS' ? '+' : '';
                        return (
                          <span className={`font-mono font-bold tabular-nums ${colorClass}`}>
                            {prefix}₹{(fee.amount / 100).toFixed(2)}
                          </span>
                        );
                      }
                    },
                    {
                      header: 'Details',
                      render: (fee) => (
                        <div className="flex flex-col space-y-1">
                          <span className="text-xs font-semibold text-ink font-mono">{fee.invoiceNumber}</span>
                          {fee.type === 'Invoice' ? (
                            <span className="text-xs text-ink-muted">Bill: {monthNames[fee.month - 1]} {fee.year}</span>
                          ) : (
                            <>
                              {fee.paymentMode && <span className="text-xs text-ink-secondary font-medium">via {fee.paymentMode}</span>}
                              {fee.utr && <span className="text-xs text-ink-muted font-mono">UTR: {fee.utr}</span>}
                              {fee.referenceNo && <span className="text-xs text-ink-subtle font-mono">Ref: {fee.referenceNo}</span>}
                              {fee.status === 'PENDING_VERIFICATION' && (
                                <Badge tone="warning" className="w-fit">Pending Verification</Badge>
                              )}
                              {fee.status === 'REJECTED' && (
                                <Badge tone="danger" className="w-fit">Rejected</Badge>
                              )}
                            </>
                          )}
                        </div>
                      )
                    },
                    { header: 'Remarks', render: (fee) => <span className="text-sm text-ink-muted">{fee.remarks || '-'}</span> },
                    { header: 'Date', render: (fee) => <span className="text-sm text-ink-muted tabular-nums">{new Date(fee.date).toLocaleDateString()}</span> },
                    ...((user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') ? [{
                      header: 'Actions',
                      align: 'right',
                      render: (fee) => (
                        <div className="flex justify-end gap-1.5">
                          <button onClick={() => navigate(fee.type === 'Invoice' ? `/invoices/${fee.id}` : `/payments/${fee.id}`)} className="p-1.5 text-ink-muted hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer" title="View Document">
                            <FileText className="w-4 h-4" />
                          </button>
                          <button onClick={() => handleEdit(fee)} className="p-1.5 text-ink-muted hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer" title="Edit">
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button onClick={() => handleDeleteClick(fee)} className="p-1.5 text-ink-muted hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer" title="Delete">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )
                    }] : [{
                      header: 'Actions',
                      align: 'right',
                      render: (fee) => {
                        return (
                          <div className="flex justify-end gap-2 items-center">
                            <button onClick={() => navigate(fee.type === 'Invoice' ? `/invoices/${fee.id}` : `/payments/${fee.id}`)} className="p-1.5 text-ink-muted hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer" title="View Document">
                              <FileText className="w-4 h-4" />
                            </button>
                            {(() => {
                              if (fee.type !== 'Invoice') return null;
                              const totalPaid = typeof fee.paidAmount === 'number'
                                ? fee.paidAmount
                                : feeHistory.filter(h => h.type === 'Payment' && h.invoiceNumber === fee.invoiceNumber && h.status === 'SUCCESS').reduce((sum, p) => sum + p.amount, 0);
                              if (totalPaid >= fee.amount) return <Badge tone="success">Paid</Badge>;
                              
                              const pendingPayment = fee.hasPendingVerification ?? feeHistory.some(h => h.type === 'Payment' && h.invoiceNumber === fee.invoiceNumber && h.status === 'PENDING_VERIFICATION');
                              if (pendingPayment) {
                                return <Badge tone="warning"><Clock className="w-3 h-3" /> Verification Pending</Badge>;
                              }

                              return (
                                <button 
                                  onClick={() => setSelectedInvoiceForUpi({ id: fee.id, expectedAmountPaise: Math.max(0, fee.amount - totalPaid) })}
                                  className="inline-flex items-center text-emerald-800 hover:text-emerald-900 text-xs font-semibold bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 px-3 py-1.5 rounded-lg transition-colors ml-auto cursor-pointer"
                                >
                                  <QrCode className="w-3.5 h-3.5 mr-1" /> Pay via UPI
                                </button>
                              );
                            })()}
                          </div>
                        );
                      }
                    }])
                  ]}
                  renderMobileCard={(fee) => (
                    <div className="bg-surface rounded-2xl border border-hairline p-4 space-y-3">
                      <div className="flex justify-between items-start border-b border-hairline pb-3">
                        <div className="flex items-center gap-3">
                          {fee.type === 'Invoice' ? (
                            <div className="w-9 h-9 rounded-full bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                              {user?.role === 'STUDENT' ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                            </div>
                          ) : fee.status === 'REJECTED' ? (
                            <div className="w-9 h-9 rounded-full bg-red-50 border border-red-200 text-red-700 flex items-center justify-center shrink-0">
                              <X className="w-4 h-4" />
                            </div>
                          ) : fee.status === 'PENDING_VERIFICATION' ? (
                            <div className="w-9 h-9 rounded-full bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                              <Clock className="w-4 h-4" />
                            </div>
                          ) : fee.status === 'SUCCESS' ? (
                            <div className="w-9 h-9 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                              {user?.role === 'STUDENT' ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownLeft className="w-4 h-4" />}
                            </div>
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-surface-muted border border-hairline text-ink-muted flex items-center justify-center shrink-0">
                              <Clock className="w-4 h-4" />
                            </div>
                          )}
                          <div>
                            <h3 className="font-semibold text-ink">{fee.student?.name}</h3>
                            <p className="text-xs text-ink-muted font-mono">ID: {fee.student?.erpId}</p>
                          </div>
                        </div>
                        <div className="flex flex-col items-end tabular-nums">
                          <span className={`font-mono font-bold text-base ${
                            fee.type !== 'Payment'
                              ? 'text-ink'
                              : fee.status === 'SUCCESS'
                                ? 'text-emerald-700'
                                : fee.status === 'REJECTED'
                                  ? 'text-red-700'
                                  : fee.status === 'PENDING_VERIFICATION'
                                    ? 'text-amber-700'
                                    : 'text-ink-secondary'
                          }`}>
                            {fee.type === 'Payment' && fee.status === 'SUCCESS' ? '+' : ''}₹{(fee.amount / 100).toFixed(2)}
                          </span>
                          {fee.type === 'Payment' && fee.status === 'PENDING_VERIFICATION' && (
                            <Badge tone="warning" className="mt-0.5">Pending</Badge>
                          )}
                          {fee.type === 'Payment' && fee.status === 'REJECTED' && (
                            <Badge tone="danger" className="mt-0.5">Rejected</Badge>
                          )}
                          <span className="text-xs text-ink-muted mt-0.5">{new Date(fee.date).toLocaleDateString()}</span>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-sm bg-surface-subtle p-3 rounded-xl border border-hairline">
                        <div className="col-span-2">
                          <span className="text-ink-muted text-xs block">Invoice/Ref</span>
                          <span className="font-mono text-ink text-xs">{fee.invoiceNumber}</span>
                        </div>
                        {fee.type === 'Invoice' ? (
                          <>
                            <div><span className="text-ink-muted text-xs block">Billing Period</span><span>{monthNames[fee.month - 1]} {fee.year}</span></div>
                            <div><span className="text-ink-muted text-xs block">Remarks</span><span>{fee.remarks || '-'}</span></div>
                          </>
                        ) : (
                          <>
                            <div><span className="text-ink-muted text-xs block">Mode</span><span className="font-medium">{fee.paymentMode || '-'}</span></div>
                            <div><span className="text-ink-muted text-xs block">Reference</span><span className="font-mono">{fee.referenceNo || '-'}</span></div>
                            {fee.utr && (
                              <div className="col-span-2"><span className="text-ink-muted text-xs block">UTR</span><span className="font-mono">{fee.utr}</span></div>
                            )}
                          </>
                        )}
                      </div>
                      {(user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') ? (
                        <div className="pt-2 flex justify-end gap-2 border-t border-hairline">
                          <button onClick={() => navigate(fee.type === 'Invoice' ? `/invoices/${fee.id}` : `/payments/${fee.id}`)} className="flex items-center text-emerald-700 hover:bg-emerald-50 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer">
                            <FileText className="w-3.5 h-3.5 mr-1" /> View Document
                          </button>
                          <button onClick={() => handleEdit(fee)} className="flex items-center text-blue-700 hover:bg-blue-50 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer">
                            <Edit2 className="w-3.5 h-3.5 mr-1" /> Edit
                          </button>
                          <button onClick={() => handleDeleteClick(fee)} className="flex items-center text-red-700 hover:bg-red-50 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer">
                            <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete
                          </button>
                        </div>
                      ) : (
                        <div className="pt-2 flex justify-end gap-2 border-t border-hairline">
                          <button onClick={() => navigate(fee.type === 'Invoice' ? `/invoices/${fee.id}` : `/payments/${fee.id}`)} className="flex items-center text-emerald-700 hover:bg-emerald-50 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer">
                            <FileText className="w-3.5 h-3.5 mr-1" /> View Document
                          </button>
                          {fee.type === 'Invoice' && (() => {
                            const totalPaid = typeof fee.paidAmount === 'number'
                              ? fee.paidAmount
                              : feeHistory.filter(h => h.type === 'Payment' && h.invoiceNumber === fee.invoiceNumber && h.status === 'SUCCESS').reduce((sum, p) => sum + p.amount, 0);
                            if (totalPaid >= fee.amount) return <Badge tone="success">Paid</Badge>;
                            
                            const pendingPayment = fee.hasPendingVerification ?? feeHistory.some(h => h.type === 'Payment' && h.invoiceNumber === fee.invoiceNumber && h.status === 'PENDING_VERIFICATION');
                            if (pendingPayment) {
                              return <Badge tone="warning"><Clock className="w-3 h-3" /> Verification Pending</Badge>;
                            }

                            return (
                              <button 
                                onClick={() => setSelectedInvoiceForUpi({ id: fee.id, expectedAmountPaise: Math.max(0, fee.amount - totalPaid) })}
                                className="flex items-center text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                              >
                                <QrCode className="w-3.5 h-3.5 mr-1" /> Pay via UPI
                              </button>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  )}
                />
              )}
            </div>
          )}

          {/* TAB C: VERIFICATION */}
          {activeTab === 'verification' && (user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') && (
            <PaymentVerification />
          )}
        </>

      {selectedInvoiceForUpi && (
        <UpiPaymentModal 
          invoiceId={selectedInvoiceForUpi.id} 
          expectedAmountPaise={selectedInvoiceForUpi.expectedAmountPaise}
          onClose={() => setSelectedInvoiceForUpi(null)}
          onSuccess={() => {
            setSelectedInvoiceForUpi(null);
            refreshAfterMutation();
          }}
        />
      )}

      {/* ADD TRANSACTION MODAL */}
      <ModalShell
        isOpen={showAddModal}
        onClose={() => { setShowAddModal(false); resetForms(); }}
        title={isEditing ? 'Edit Transaction' : 'Add Transaction'}
      >
        <div className="space-y-5">
          <div className="flex p-1 bg-surface-muted border border-hairline rounded-xl">
            <button 
              type="button"
              disabled={isEditing}
              onClick={() => setTransactionType('INVOICE')}
              className={`flex-1 py-1.5 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${transactionType === 'INVOICE' ? 'bg-surface text-ink shadow-surface' : 'text-ink-muted hover:text-ink'} ${isEditing && transactionType !== 'INVOICE' ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              {isEditing && transactionType === 'INVOICE' ? 'Edit Invoice' : 'Create Invoice'}
            </button>
            <button 
              type="button"
              disabled={isEditing}
              onClick={() => setTransactionType('PAYMENT')}
              className={`flex-1 py-1.5 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${transactionType === 'PAYMENT' ? 'bg-surface text-ink shadow-surface' : 'text-ink-muted hover:text-ink'} ${isEditing && transactionType !== 'PAYMENT' ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              {isEditing && transactionType === 'PAYMENT' ? 'Edit Payment' : 'Record Payment'}
            </button>
          </div>

          {transactionType === 'INVOICE' ? (
            <form onSubmit={handleCreateInvoice} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="col-span-1 sm:col-span-2">
                  <label className="block text-sm font-semibold text-ink mb-1.5">Student</label>
                  <EntityCombobox
                    options={students}
                    value={invoiceForm.studentId}
                    onChange={(val) => setInvoiceForm({...invoiceForm, studentId: val})}
                    onSearchChange={setStudentSearchQuery}
                    disabled={isEditing}
                    placeholder="Select Student..."
                    searchPlaceholder="Search by name or ERP ID..."
                    getDisplayValue={(s) => `${s.name} (${s.erpId})`}
                    filterFn={(options, query) => options.filter(s => 
                      s.name.toLowerCase().includes(query.toLowerCase()) || 
                      s.erpId.toLowerCase().includes(query.toLowerCase())
                    )}
                    renderItem={renderComboboxItem}
                  />
                  {renderStudentDetailsCard(invoiceForm.studentId)}
                </div>
                
                <div>
                  <label className="block text-sm font-semibold text-ink mb-1.5">Amount (₹)</label>
                  <input required type="number" step="0.01" value={invoiceForm.amount} onChange={e => setInvoiceForm({...invoiceForm, amount: e.target.value})} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" placeholder="e.g. 1500.00" />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-ink mb-1.5">Due Date (Optional)</label>
                  <input type="date" value={invoiceForm.dueDate} onChange={e => setInvoiceForm({...invoiceForm, dueDate: e.target.value})} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-ink mb-1.5">Billing Month</label>
                  <select required value={invoiceForm.month} onChange={e => setInvoiceForm({...invoiceForm, month: e.target.value})} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none">
                    {monthNames.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                  </select>
                </div>
                
                <div>
                  <label className="block text-sm font-semibold text-ink mb-1.5">Billing Year</label>
                  <input required type="number" value={invoiceForm.year} onChange={e => setInvoiceForm({...invoiceForm, year: e.target.value})} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-ink mb-1.5">Remarks</label>
                <input type="text" value={invoiceForm.remarks} onChange={e => setInvoiceForm({...invoiceForm, remarks: e.target.value})} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" placeholder="e.g. Tuition Fee" />
              </div>
              
              <div className="pt-3 border-t border-hairline flex justify-end gap-2.5">
                <Button variant="secondary" onClick={() => { setShowAddModal(false); resetForms(); }}>Cancel</Button>
                <Button type="submit">{isEditing ? 'Save Changes' : 'Create Invoice'}</Button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRecordPayment} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="col-span-1 sm:col-span-2">
                  <label className="block text-sm font-semibold text-ink mb-1.5">Student</label>
                  <EntityCombobox
                    options={students}
                    value={paymentForm.studentId}
                    onChange={(val) => setPaymentForm({...paymentForm, studentId: val, invoiceId: ''})}
                    onSearchChange={setStudentSearchQuery}
                    disabled={isEditing}
                    placeholder="Select Student..."
                    searchPlaceholder="Search by name or ERP ID..."
                    getDisplayValue={(s) => `${s.name} (${s.erpId})`}
                    filterFn={(options, query) => options.filter(s => 
                      s.name.toLowerCase().includes(query.toLowerCase()) || 
                      s.erpId.toLowerCase().includes(query.toLowerCase())
                    )}
                    renderItem={renderComboboxItem}
                  />
                  {renderStudentDetailsCard(paymentForm.studentId)}
                </div>

                <div className="col-span-1 sm:col-span-2">
                  <label className="block text-sm font-semibold text-ink mb-1.5">Outstanding Invoice</label>
                  <select disabled={isEditing} required={!isEditing} value={paymentForm.invoiceId} onChange={e => setPaymentForm({...paymentForm, invoiceId: e.target.value})} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none disabled:opacity-60">
                    {isEditing ? (
                      <option value="">(Invoice locked during edit)</option>
                    ) : (
                      <>
                        <option value="">Select Invoice...</option>
                        {outstandingInvoices.map(inv => (
                          <option key={inv.id} value={inv.id}>
                            {inv.invoiceNumber} ({monthNames[inv.month - 1]} {inv.year}) - Due: ₹{(inv.outstandingAmount / 100).toFixed(2)}
                          </option>
                        ))}
                      </>
                    )}
                  </select>
                </div>
                
                <div className="col-span-1 sm:col-span-2">
                  <label className="block text-sm font-semibold text-ink mb-1.5">Amount Paid (₹)</label>
                  <input required type="number" step="0.01" value={paymentForm.amount} onChange={e => setPaymentForm({...paymentForm, amount: e.target.value})} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" placeholder="e.g. 500.00" />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-ink mb-1.5">Payment Mode</label>
                  <select required value={paymentForm.paymentMode} onChange={e => setPaymentForm({...paymentForm, paymentMode: e.target.value})} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none">
                    <option value="">Select Mode...</option>
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="ONLINE">Online Transfer</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="CARD">Credit/Debit Card</option>
                  </select>
                </div>
                
                <div>
                  <label className="block text-sm font-semibold text-ink mb-1.5">Reference No.</label>
                  <input type="text" value={paymentForm.referenceNo} onChange={e => setPaymentForm({...paymentForm, referenceNo: e.target.value})} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" placeholder="(Optional)" />
                </div>

                {isEditing && (paymentForm.paymentMode === 'UPI' || Boolean(paymentForm.utr) || editingHasUtr) && (
                  <div className="col-span-1 sm:col-span-2">
                    <label className="block text-sm font-semibold text-ink mb-1.5">UTR Number</label>
                    <input
                      type="text"
                      value={paymentForm.utr}
                      onChange={e => setPaymentForm({...paymentForm, utr: e.target.value})}
                      className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm font-mono text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                      placeholder="e.g. 412345678901"
                    />
                  </div>
                )}

                <div className="col-span-1 sm:col-span-2">
                  <label className="block text-sm font-semibold text-ink mb-1.5">Remarks</label>
                  <input type="text" value={paymentForm.remarks} onChange={e => setPaymentForm({...paymentForm, remarks: e.target.value})} className="w-full border border-hairline bg-surface-subtle rounded-xl px-3.5 py-2.5 text-sm text-ink focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" placeholder="Optional notes" />
                </div>
              </div>
              
              <div className="pt-3 border-t border-hairline flex justify-end gap-2.5">
                <Button variant="secondary" onClick={() => { setShowAddModal(false); resetForms(); }}>Cancel</Button>
                <Button type="submit">{isEditing ? 'Save Changes' : 'Record Payment'}</Button>
              </div>
            </form>
          )}
        </div>
      </ModalShell>

      <ConfirmDialog 
        isOpen={showDeleteConfirm}
        title={recordToDelete?.type === 'Invoice' ? 'Delete Invoice' : 'Delete Payment'}
        message={deleteMessage}
        confirmText={recordToDelete?.type === 'Invoice' && deleteMessage.includes('payment record') ? 'Delete Invoice + Payments' : 'Delete'}
        confirmColor="red"
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setShowDeleteConfirm(false);
          setRecordToDelete(null);
        }}
      />
    </div>
  );
}
