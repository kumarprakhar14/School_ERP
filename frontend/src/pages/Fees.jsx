import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import api from '../lib/api';
import { unwrapPaginated } from '../lib/unwrapPaginated';
import useAuthStore from '../store/authStore';
import useDebounce from '../hooks/useDebounce';
import { toast } from 'sonner';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import ResponsiveTable from '../components/ui/ResponsiveTable';
import EntityCombobox from '../components/ui/EntityCombobox';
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
      console.error(error);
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
      console.error(error);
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
      <div className="mt-3 p-4 bg-gray-50 border border-gray-200 rounded-xl flex flex-col gap-2 shadow-inner">
        <div className="flex justify-between items-center">
          <span className="text-sm text-gray-500">Class</span>
          <span className="text-sm font-medium text-gray-900">{s.classDetails}</span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-sm text-gray-500">Admission No</span>
          <span className="text-sm font-mono text-gray-900">{s.erpId}</span>
        </div>
        <div className="flex justify-between items-center pt-2 border-t border-gray-200 mt-1">
          <span className="text-sm font-medium text-gray-700">Outstanding Fees</span>
          {summary ? (
            <span className={`text-sm font-mono font-bold ${summary.dueAmount > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
              ₹{(summary.dueAmount / 100).toFixed(2)}
            </span>
          ) : loadState === 'error' ? (
            <span className="text-xs text-gray-500 italic">Balance unavailable</span>
          ) : (
            <span className="text-xs text-gray-400 italic">Loading balance...</span>
          )}
        </div>
      </div>
    );
  };

  const renderComboboxItem = (s) => {
    const summary = feeSummary.find(x => x.student.id === s.id) || studentSummaryMap[s.id];
    const dueAmount = summary?.dueAmount;
    
    return (
      <div className="flex flex-col w-full pr-2">
        <div className="flex justify-between items-center">
          <span className="font-bold text-gray-900">{s.name}</span>
          {dueAmount === undefined ? null : dueAmount > 0 ? (
            <span className="text-[10px] font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-100">Due: ₹{(dueAmount / 100).toFixed(2)}</span>
          ) : (
            <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">No Dues</span>
          )}
        </div>
        <div className="flex items-center gap-2 mt-1">
          <span className="text-xs font-mono text-gray-500 bg-white px-1.5 py-0.5 rounded border border-gray-200">{s.erpId}</span>
          {s.classDetails && <span className="text-xs text-gray-500">{s.classDetails}</span>}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center mr-4 shadow-sm border border-emerald-200/50">
            <DollarSign className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Accounts & Fees</h1>
            <p className="text-sm text-gray-500 mt-1">Manage student fee records and transactions</p>
          </div>
        </div>
        
        {(user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') && (
          <button 
            onClick={handleOpenAddModal}
            className="flex items-center px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-xl shadow-md hover:shadow-lg transition-all font-medium text-sm"
          >
            <Plus className="w-4 h-4 mr-2" /> Add Transaction
          </button>
        )}
      </div>

      <div className="flex space-x-2 border-b border-gray-200">
        <button
          onClick={() => setActiveTab('summary')}
          className={`pb-3 px-4 text-sm font-medium transition-colors border-b-2 ${activeTab === 'summary' ? 'border-emerald-500 text-emerald-700' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
        >
          Student Fee Summary
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`pb-3 px-4 text-sm font-medium transition-colors border-b-2 ${activeTab === 'history' ? 'border-emerald-500 text-emerald-700' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
        >
          Transaction History
        </button>
        {(user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') && (
          <button
            onClick={() => setActiveTab('verification')}
            className={`pb-3 px-4 text-sm font-medium transition-colors border-b-2 flex items-center ${activeTab === 'verification' ? 'border-emerald-500 text-emerald-700' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
          >
            <ShieldCheck className="w-4 h-4 mr-1.5" /> Verification
          </button>
        )}
      </div>

      <>
          {/* TAB A: SUMMARY */}
          {activeTab === 'summary' && (
            <div className="space-y-4">
              <div className="flex flex-col xl:flex-row gap-3 bg-white p-3 rounded-2xl shadow-sm border border-gray-100 justify-between items-start xl:items-center">
                <div className="relative w-full xl:w-72 shrink-0">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input 
                    type="text" 
                    placeholder="Search student or ERP ID..." 
                    value={searchSummary}
                    onChange={(e) => setSearchSummary(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-gray-50 border-none rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    { val: 'NO_FEES', label: 'NO FEES', Icon: FileText, active: 'bg-gray-100 text-gray-700 border-gray-300' },
                    { val: 'PAID', label: 'PAID', Icon: CheckCircle, active: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
                    { val: 'PARTIALLY_PAID', label: 'PARTIAL', Icon: DollarSign, active: 'bg-blue-50 text-blue-700 border-blue-200' },
                    { val: 'PENDING', label: 'PENDING', Icon: Clock, active: 'bg-amber-50 text-amber-700 border-amber-200' },
                    { val: 'OVERDUE', label: 'OVERDUE', Icon: AlertCircle, active: 'bg-red-50 text-red-700 border-red-200' }
                  ].map(opt => (
                    <button
                      key={opt.val}
                      onClick={() => { setSummaryPage(1); setStatusFilter(statusFilter === opt.val ? 'ALL' : opt.val); }}
                      className={`flex items-center px-3 py-1.5 rounded-lg border text-xs font-bold transition-all ${
                        statusFilter === opt.val 
                          ? opt.active + ' shadow-sm' 
                          : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50 hover:text-gray-700'
                      }`}
                    >
                      <opt.Icon className={`w-3.5 h-3.5 mr-1.5 ${statusFilter === opt.val ? '' : 'opacity-70'}`} />
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              
              {summaryLoading && summaryPage === 1 ? (
                <div className="flex justify-center p-12">
                  <span className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin"></span>
                </div>
              ) : (
                <ResponsiveTable
                  data={filteredSummary}
                  hasMore={summaryPagination?.totalPages > summaryPage}
                  onLoadMore={() => setSummaryPage(p => p + 1)}
                  keyExtractor={(item) => item.student.id}
                  emptyMessage="No student records found matching your search."
                  emptyIcon={Search}
                  columns={[
                    {
                      header: 'Student',
                      render: (summary) => (
                        <div>
                          <p className="font-bold text-gray-900">{summary.student.name}</p>
                          <p className="text-xs text-gray-500 font-mono mt-0.5">{summary.student.erpId}</p>
                        </div>
                      )
                    },
                    { header: 'Class/Sec', render: (s) => <span className="text-sm text-gray-600">{s.student.classDetails}</span> },
                    { header: 'Total Billed', render: (s) => <span className="font-mono font-medium text-gray-600">₹{(s.totalAmount / 100).toFixed(2)}</span> },
                    { header: 'Amount Due', render: (s) => <span className="font-mono font-bold text-gray-900">₹{(s.dueAmount / 100).toFixed(2)}</span> },
                    { header: 'Due Date', render: (s) => <span className="text-sm text-gray-600">{s.dueDate ? new Date(s.dueDate).toLocaleDateString() : '-'}</span> },
                    {
                      header: 'Status',
                      render: (summary) => (
                        <>
                          {summary.status === 'NO_FEES' && <span className="px-2.5 py-1 bg-gray-100 text-gray-600 text-xs font-bold rounded-md border border-gray-200 flex w-fit items-center"><FileText className="w-3 h-3 mr-1"/> NO FEES</span>}
                          {summary.status === 'PAID' && <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-md border border-emerald-100 flex w-fit items-center"><CheckCircle className="w-3 h-3 mr-1"/> PAID</span>}
                          {summary.status === 'PARTIALLY_PAID' && <span className="px-2.5 py-1 bg-blue-50 text-blue-700 text-xs font-bold rounded-md border border-blue-100 flex w-fit items-center"><DollarSign className="w-3 h-3 mr-1"/> PARTIAL</span>}
                          {summary.status === 'PENDING' && <span className="px-2.5 py-1 bg-amber-50 text-amber-700 text-xs font-bold rounded-md border border-amber-100 flex w-fit items-center"><Clock className="w-3 h-3 mr-1"/> PENDING</span>}
                          {summary.status === 'OVERDUE' && <span className="px-2.5 py-1 bg-red-50 text-red-700 text-xs font-bold rounded-md border border-red-100 flex w-fit items-center"><AlertCircle className="w-3 h-3 mr-1"/> OVERDUE</span>}
                        </>
                      )
                    },
                    {
                      header: 'Action',
                      align: 'right',
                      render: (summary) => (
                        summary.status === 'NO_FEES' ? (
                          (user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') ? (
                            <button onClick={() => handleQuickInvoice(summary.student.id)} className="text-blue-600 hover:text-blue-700 text-xs font-medium bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors">
                              Create Invoice
                            </button>
                          ) : (
                            <span className="text-gray-400 text-xs">-</span>
                          )
                        ) : (
                          <button onClick={() => { setHistoryPage(1); setSearchHistory(summary.student.erpId); setActiveTab('history'); }} className="text-emerald-600 hover:text-emerald-700 text-xs font-medium bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg transition-colors">
                            View History
                          </button>
                        )
                      )
                    }
                  ]}
                  renderMobileCard={(summary) => (
                    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 space-y-3">
                      <div className="flex justify-between items-start border-b border-gray-50 pb-3">
                        <div>
                          <h3 className="font-bold text-gray-900">{summary.student.name}</h3>
                          <p className="text-xs text-gray-500 font-mono">ID: {summary.student.erpId}</p>
                        </div>
                        <div>
                          {summary.status === 'NO_FEES' && <span className="px-2.5 py-1 bg-gray-100 text-gray-600 text-xs font-bold rounded-md border border-gray-200 flex w-fit items-center"><FileText className="w-3 h-3 mr-1"/> NO FEES</span>}
                          {summary.status === 'PAID' && <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-md border border-emerald-100 flex w-fit items-center"><CheckCircle className="w-3 h-3 mr-1"/> PAID</span>}
                          {summary.status === 'PARTIALLY_PAID' && <span className="px-2.5 py-1 bg-blue-50 text-blue-700 text-xs font-bold rounded-md border border-blue-100 flex w-fit items-center"><DollarSign className="w-3 h-3 mr-1"/> PARTIAL</span>}
                          {summary.status === 'PENDING' && <span className="px-2.5 py-1 bg-amber-50 text-amber-700 text-xs font-bold rounded-md border border-amber-100 flex w-fit items-center"><Clock className="w-3 h-3 mr-1"/> PENDING</span>}
                          {summary.status === 'OVERDUE' && <span className="px-2.5 py-1 bg-red-50 text-red-700 text-xs font-bold rounded-md border border-red-100 flex w-fit items-center"><AlertCircle className="w-3 h-3 mr-1"/> OVERDUE</span>}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        <div><span className="text-gray-500 text-xs block">Total Billed</span><span className="font-mono font-medium text-gray-600">₹{(summary.totalAmount / 100).toFixed(2)}</span></div>
                        <div><span className="text-gray-500 text-xs block">Amount Due</span><span className="font-mono font-bold text-gray-900">₹{(summary.dueAmount / 100).toFixed(2)}</span></div>
                        <div><span className="text-gray-500 text-xs block">Due Date</span><span>{summary.dueDate ? new Date(summary.dueDate).toLocaleDateString() : '-'}</span></div>
                        <div><span className="text-gray-500 text-xs block">Class</span><span>{summary.student.classDetails}</span></div>
                      </div>
                      <div className="pt-2">
                        {summary.status === 'NO_FEES' ? (
                          (user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') ? (
                            <button onClick={() => handleQuickInvoice(summary.student.id)} className="w-full text-center text-blue-600 hover:text-blue-700 text-xs font-medium bg-blue-50 hover:bg-blue-100 px-3 py-2 rounded-lg transition-colors">
                              Create Invoice
                            </button>
                          ) : null
                        ) : (
                          <button onClick={() => { setHistoryPage(1); setSearchHistory(summary.student.erpId); setActiveTab('history'); }} className="w-full text-center text-emerald-600 hover:text-emerald-700 text-xs font-medium bg-emerald-50 hover:bg-emerald-100 px-3 py-2 rounded-lg transition-colors">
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
              <div className="flex flex-col sm:flex-row gap-3 bg-white p-3 rounded-2xl shadow-sm border border-gray-100 justify-between items-start sm:items-center">
                <div className="relative w-full sm:w-72 shrink-0">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input 
                    type="text" 
                    placeholder="Search student, ERP ID, Ref No, or Invoice..." 
                    value={searchHistory}
                    onChange={(e) => setSearchHistory(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-gray-50 border-none rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    { val: 'INVOICE', label: 'INVOICES', Icon: user?.role === 'STUDENT' ? ArrowDownLeft : ArrowUpRight, active: 'bg-amber-50 text-amber-700 border-amber-200' },
                    { val: 'PAYMENT', label: 'PAYMENTS', Icon: user?.role === 'STUDENT' ? ArrowUpRight : ArrowDownLeft, active: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
                  ].map(opt => (
                    <button
                      key={opt.val}
                      onClick={() => { setHistoryPage(1); setTypeFilter(typeFilter === opt.val ? 'ALL' : opt.val); }}
                      className={`flex items-center px-3 py-1.5 rounded-lg border text-xs font-bold transition-all ${
                        typeFilter === opt.val 
                          ? opt.active + ' shadow-sm' 
                          : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50 hover:text-gray-700'
                      }`}
                    >
                      <opt.Icon className={`w-3.5 h-3.5 mr-1.5 ${typeFilter === opt.val ? '' : 'opacity-70'}`} />
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {historyLoading && historyPage === 1 ? (
                <div className="flex justify-center p-12">
                  <span className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin"></span>
                </div>
              ) : (
                <ResponsiveTable
                  data={filteredHistory}
                  hasMore={historyPagination?.totalPages > historyPage}
                  onLoadMore={() => setHistoryPage(p => p + 1)}
                  keyExtractor={(item) => item.id}
                  emptyMessage="No fee records found for this student."
                  emptyIcon={FileText}
                  columns={[
                    {
                      header: 'Transaction',
                      render: (fee) => (
                        <div className="flex items-center gap-3">
                          {fee.type === 'Invoice' ? (
                            <div className="w-8 h-8 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0" title="Invoice (Charge)">
                              {user?.role === 'STUDENT' ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                            </div>
                          ) : fee.status === 'REJECTED' ? (
                            <div className="w-8 h-8 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0" title="Payment (Rejected)">
                              <X className="w-4 h-4" />
                            </div>
                          ) : fee.status === 'PENDING_VERIFICATION' ? (
                            <div className="w-8 h-8 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0" title="Payment (Pending Verification)">
                              <Clock className="w-4 h-4" />
                            </div>
                          ) : fee.status === 'SUCCESS' ? (
                            <div className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0" title="Payment (Received)">
                              {user?.role === 'STUDENT' ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownLeft className="w-4 h-4" />}
                            </div>
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center shrink-0" title={`Payment (${fee.status || 'Unknown'})`}>
                              <Clock className="w-4 h-4" />
                            </div>
                          )}
                          <div>
                            <p className="font-bold text-gray-900">{fee.student?.name}</p>
                            <p className="text-xs text-gray-500 font-mono mt-0.5">{fee.student?.erpId}</p>
                          </div>
                        </div>
                      )
                    },
                    {
                      header: 'Amount',
                      render: (fee) => {
                        const colorClass = fee.type !== 'Payment'
                          ? 'text-gray-900'
                          : fee.status === 'SUCCESS'
                            ? 'text-emerald-600'
                            : fee.status === 'REJECTED'
                              ? 'text-red-600'
                              : fee.status === 'PENDING_VERIFICATION'
                                ? 'text-amber-600'
                                : 'text-gray-600';
                        const prefix = fee.type === 'Payment' && fee.status === 'SUCCESS' ? '+' : '';
                        return (
                          <span className={`font-mono font-bold ${colorClass}`}>
                            {prefix}₹{(fee.amount / 100).toFixed(2)}
                          </span>
                        );
                      }
                    },
                    {
                      header: 'Details',
                      render: (fee) => (
                        <div className="flex flex-col space-y-1">
                          <span className="text-xs font-bold text-gray-700 font-mono">{fee.invoiceNumber}</span>
                          {fee.type === 'Invoice' ? (
                            <span className="text-xs text-gray-500">Bill: {monthNames[fee.month - 1]} {fee.year}</span>
                          ) : (
                            <>
                              {fee.paymentMode && <span className="text-xs text-gray-500 font-medium">via {fee.paymentMode}</span>}
                              {fee.utr && <span className="text-xs text-gray-500 font-mono">UTR: {fee.utr}</span>}
                              {fee.referenceNo && <span className="text-xs text-gray-400 font-mono">Ref: {fee.referenceNo}</span>}
                              {fee.status === 'PENDING_VERIFICATION' && (
                                <span className="inline-flex items-center w-fit px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold">
                                  Pending Verification
                                </span>
                              )}
                              {fee.status === 'REJECTED' && (
                                <span className="inline-flex items-center w-fit px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold">
                                  Rejected
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      )
                    },
                    { header: 'Remarks', render: (fee) => <span className="text-sm text-gray-500">{fee.remarks || '-'}</span> },
                    { header: 'Date', render: (fee) => <span className="text-sm text-gray-500">{new Date(fee.date).toLocaleDateString()}</span> },
                    ...((user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') ? [{
                      header: 'Actions',
                      align: 'right',
                      render: (fee) => (
                        <div className="flex justify-end gap-2">
                          <button onClick={() => navigate(fee.type === 'Invoice' ? `/invoices/${fee.id}` : `/payments/${fee.id}`)} className="p-1.5 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors" title="View Document">
                            <FileText className="w-4 h-4" />
                          </button>
                          <button onClick={() => handleEdit(fee)} className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="Edit">
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button onClick={() => handleDeleteClick(fee)} className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Delete">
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
                            <button onClick={() => navigate(fee.type === 'Invoice' ? `/invoices/${fee.id}` : `/payments/${fee.id}`)} className="p-1.5 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors" title="View Document">
                              <FileText className="w-4 h-4" />
                            </button>
                            {(() => {
                              if (fee.type !== 'Invoice') return null;
                              const totalPaid = typeof fee.paidAmount === 'number'
                                ? fee.paidAmount
                                : feeHistory.filter(h => h.type === 'Payment' && h.invoiceNumber === fee.invoiceNumber && h.status === 'SUCCESS').reduce((sum, p) => sum + p.amount, 0);
                              if (totalPaid >= fee.amount) return <span className="text-emerald-600 text-xs font-bold">Paid</span>;
                              
                              const pendingPayment = fee.hasPendingVerification ?? feeHistory.some(h => h.type === 'Payment' && h.invoiceNumber === fee.invoiceNumber && h.status === 'PENDING_VERIFICATION');
                              if (pendingPayment) {
                                return <span className="text-amber-600 text-xs font-bold px-3 py-1.5 bg-amber-50 rounded-lg flex items-center justify-center border border-amber-200 w-fit ml-auto"><Clock className="w-3.5 h-3.5 mr-1" /> Verification Pending</span>;
                              }

                              return (
                                <button 
                                  onClick={() => setSelectedInvoiceForUpi({ id: fee.id, expectedAmountPaise: Math.max(0, fee.amount - totalPaid) })}
                                  className="flex items-center text-emerald-600 hover:text-emerald-700 text-xs font-medium bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg transition-colors ml-auto"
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
                    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 space-y-3">
                      <div className="flex justify-between items-start border-b border-gray-50 pb-3">
                        <div className="flex items-center gap-3">
                          {fee.type === 'Invoice' ? (
                            <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                              {user?.role === 'STUDENT' ? <ArrowDownLeft className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}
                            </div>
                          ) : fee.status === 'REJECTED' ? (
                            <div className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                              <X className="w-5 h-5" />
                            </div>
                          ) : fee.status === 'PENDING_VERIFICATION' ? (
                            <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                              <Clock className="w-5 h-5" />
                            </div>
                          ) : fee.status === 'SUCCESS' ? (
                            <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                              {user?.role === 'STUDENT' ? <ArrowUpRight className="w-5 h-5" /> : <ArrowDownLeft className="w-5 h-5" />}
                            </div>
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center shrink-0">
                              <Clock className="w-5 h-5" />
                            </div>
                          )}
                          <div>
                            <h3 className="font-bold text-gray-900">{fee.student?.name}</h3>
                            <p className="text-xs text-gray-500 font-mono">ID: {fee.student?.erpId}</p>
                          </div>
                        </div>
                        <div className="flex flex-col items-end">
                          <span className={`font-mono font-bold text-lg ${
                            fee.type !== 'Payment'
                              ? 'text-gray-900'
                              : fee.status === 'SUCCESS'
                                ? 'text-emerald-600'
                                : fee.status === 'REJECTED'
                                  ? 'text-red-600'
                                  : fee.status === 'PENDING_VERIFICATION'
                                    ? 'text-amber-600'
                                    : 'text-gray-600'
                          }`}>
                            {fee.type === 'Payment' && fee.status === 'SUCCESS' ? '+' : ''}₹{(fee.amount / 100).toFixed(2)}
                          </span>
                          {fee.type === 'Payment' && fee.status === 'PENDING_VERIFICATION' && (
                            <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded mt-0.5">Pending</span>
                          )}
                          {fee.type === 'Payment' && fee.status === 'REJECTED' && (
                            <span className="text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded mt-0.5">Rejected</span>
                          )}
                          <span className="text-xs text-gray-400 font-medium">{new Date(fee.date).toLocaleDateString()}</span>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-sm bg-gray-50 p-3 rounded-lg border border-gray-100/50">
                        <div className="col-span-2">
                          <span className="text-gray-500 text-xs block">Invoice/Ref</span>
                          <span className="font-mono text-gray-700">{fee.invoiceNumber}</span>
                        </div>
                        {fee.type === 'Invoice' ? (
                          <>
                            <div><span className="text-gray-500 text-xs block">Billing Period</span><span>{monthNames[fee.month - 1]} {fee.year}</span></div>
                            <div><span className="text-gray-500 text-xs block">Remarks</span><span>{fee.remarks || '-'}</span></div>
                          </>
                        ) : (
                          <>
                            <div><span className="text-gray-500 text-xs block">Mode</span><span className="font-medium">{fee.paymentMode || '-'}</span></div>
                            <div><span className="text-gray-500 text-xs block">Reference</span><span className="font-mono">{fee.referenceNo || '-'}</span></div>
                            {fee.utr && (
                              <div className="col-span-2"><span className="text-gray-500 text-xs block">UTR</span><span className="font-mono">{fee.utr}</span></div>
                            )}
                          </>
                        )}
                      </div>
                      {(user?.role === 'ADMIN' || user?.role === 'ACCOUNTS') ? (
                        <div className="pt-2 flex justify-end gap-2 border-t border-gray-50 mt-2">
                          <button onClick={() => navigate(fee.type === 'Invoice' ? `/invoices/${fee.id}` : `/payments/${fee.id}`)} className="flex items-center text-emerald-600 hover:bg-emerald-50 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors">
                            <FileText className="w-3.5 h-3.5 mr-1" /> View Document
                          </button>
                          <button onClick={() => handleEdit(fee)} className="flex items-center text-blue-600 hover:bg-blue-50 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors">
                            <Edit2 className="w-3.5 h-3.5 mr-1" /> Edit
                          </button>
                          <button onClick={() => handleDeleteClick(fee)} className="flex items-center text-red-600 hover:bg-red-50 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors">
                            <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete
                          </button>
                        </div>
                      ) : (
                        <div className="pt-2 flex justify-end gap-2 border-t border-gray-50 mt-2">
                          <button onClick={() => navigate(fee.type === 'Invoice' ? `/invoices/${fee.id}` : `/payments/${fee.id}`)} className="flex items-center text-emerald-600 hover:bg-emerald-50 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors">
                            <FileText className="w-3.5 h-3.5 mr-1" /> View Document
                          </button>
                          {fee.type === 'Invoice' && (() => {
                            const totalPaid = typeof fee.paidAmount === 'number'
                              ? fee.paidAmount
                              : feeHistory.filter(h => h.type === 'Payment' && h.invoiceNumber === fee.invoiceNumber && h.status === 'SUCCESS').reduce((sum, p) => sum + p.amount, 0);
                            if (totalPaid >= fee.amount) return <span className="text-emerald-600 text-xs font-bold px-3 py-1.5">Paid</span>;
                            
                            const pendingPayment = fee.hasPendingVerification ?? feeHistory.some(h => h.type === 'Payment' && h.invoiceNumber === fee.invoiceNumber && h.status === 'PENDING_VERIFICATION');
                            if (pendingPayment) {
                              return (
                                  <span className="flex items-center text-amber-600 text-xs font-bold bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200"><Clock className="w-3.5 h-3.5 mr-1" /> Verification Pending</span>
                              );
                            }

                            return (
                                <button 
                                  onClick={() => setSelectedInvoiceForUpi({ id: fee.id, expectedAmountPaise: Math.max(0, fee.amount - totalPaid) })}
                                  className="flex items-center text-emerald-600 hover:bg-emerald-50 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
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
      {showAddModal && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-900/40 backdrop-blur-sm p-4 sm:p-6">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg flex flex-col max-h-[90vh] overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center shrink-0 bg-gray-50/50">
              <h2 className="text-lg font-bold text-gray-900 flex items-center"><FileText className="w-5 h-5 mr-2 text-emerald-600" /> {isEditing ? 'Edit Transaction' : 'Add Transaction'}</h2>
              <button onClick={() => { setShowAddModal(false); resetForms(); }} className="text-gray-400 hover:text-gray-600 p-1 rounded hover:bg-gray-100 transition-colors"><X className="w-5 h-5"/></button>
            </div>
            
            <div className="px-6 pt-4">
              <div className="flex p-1 bg-gray-100 rounded-xl">
                <button 
                  disabled={isEditing}
                  onClick={() => setTransactionType('INVOICE')}
                  className={`flex-1 py-1.5 text-sm font-medium rounded-lg transition-colors ${transactionType === 'INVOICE' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'} ${isEditing && transactionType !== 'INVOICE' ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  {isEditing && transactionType === 'INVOICE' ? 'Edit Invoice' : 'Create Invoice'}
                </button>
                <button 
                  disabled={isEditing}
                  onClick={() => setTransactionType('PAYMENT')}
                  className={`flex-1 py-1.5 text-sm font-medium rounded-lg transition-colors ${transactionType === 'PAYMENT' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'} ${isEditing && transactionType !== 'PAYMENT' ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  {isEditing && transactionType === 'PAYMENT' ? 'Edit Payment' : 'Record Payment'}
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto custom-scrollbar">
              {transactionType === 'INVOICE' ? (
                <form onSubmit={handleCreateInvoice} className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="col-span-1 sm:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-1">Student</label>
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
                      <label className="block text-sm font-medium text-gray-700 mb-1">Amount (₹)</label>
                      <input required type="number" step="0.01" value={invoiceForm.amount} onChange={e => setInvoiceForm({...invoiceForm, amount: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 outline-none" placeholder="e.g. 1500.00" />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Due Date (Optional)</label>
                      <input type="date" value={invoiceForm.dueDate} onChange={e => setInvoiceForm({...invoiceForm, dueDate: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 outline-none" />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Billing Month</label>
                      <select required value={invoiceForm.month} onChange={e => setInvoiceForm({...invoiceForm, month: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
                        {monthNames.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                      </select>
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Billing Year</label>
                      <input required type="number" value={invoiceForm.year} onChange={e => setInvoiceForm({...invoiceForm, year: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 outline-none" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Remarks</label>
                    <input type="text" value={invoiceForm.remarks} onChange={e => setInvoiceForm({...invoiceForm, remarks: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 outline-none" placeholder="e.g. Tuition Fee" />
                  </div>
                  
                  <div className="pt-2 flex justify-end space-x-3">
                    <button type="button" onClick={() => { setShowAddModal(false); resetForms(); }} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 transition-colors">Cancel</button>
                    <button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-xl font-medium hover:bg-emerald-700 transition-colors">
                      {isEditing ? 'Save Changes' : 'Create Invoice'}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleRecordPayment} className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="col-span-1 sm:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-1">Student</label>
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
                      <label className="block text-sm font-medium text-gray-700 mb-1">Outstanding Invoice</label>
                      <select disabled={isEditing} required={!isEditing} value={paymentForm.invoiceId} onChange={e => setPaymentForm({...paymentForm, invoiceId: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 outline-none bg-white disabled:bg-gray-50 disabled:text-gray-400">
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
                      <label className="block text-sm font-medium text-gray-700 mb-1">Amount Paid (₹)</label>
                      <input required type="number" step="0.01" value={paymentForm.amount} onChange={e => setPaymentForm({...paymentForm, amount: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 outline-none" placeholder="e.g. 500.00" />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Payment Mode</label>
                      <select required value={paymentForm.paymentMode} onChange={e => setPaymentForm({...paymentForm, paymentMode: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 outline-none bg-white">
                        <option value="">Select Mode...</option>
                        <option value="CASH">Cash</option>
                        <option value="UPI">UPI</option>
                        <option value="ONLINE">Online Transfer</option>
                        <option value="CHEQUE">Cheque</option>
                        <option value="CARD">Credit/Debit Card</option>
                      </select>
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Reference No.</label>
                      <input type="text" value={paymentForm.referenceNo} onChange={e => setPaymentForm({...paymentForm, referenceNo: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 outline-none" placeholder="(Optional)" />
                    </div>

                    {isEditing && (paymentForm.paymentMode === 'UPI' || Boolean(paymentForm.utr) || editingHasUtr) && (
                      <div className="col-span-1 sm:col-span-2">
                        <label className="block text-sm font-medium text-gray-700 mb-1">UTR Number</label>
                        <input
                          type="text"
                          value={paymentForm.utr}
                          onChange={e => setPaymentForm({...paymentForm, utr: e.target.value})}
                          className="w-full border border-gray-200 rounded-xl p-2.5 text-sm font-mono focus:ring-2 focus:ring-emerald-500 outline-none"
                          placeholder="e.g. 412345678901"
                        />
                      </div>
                    )}

                    <div className="col-span-1 sm:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-1">Remarks</label>
                      <input type="text" value={paymentForm.remarks} onChange={e => setPaymentForm({...paymentForm, remarks: e.target.value})} className="w-full border border-gray-200 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 outline-none" placeholder="Optional notes" />
                    </div>
                  </div>
                  
                  <div className="pt-2 flex justify-end space-x-3">
                    <button type="button" onClick={() => { setShowAddModal(false); resetForms(); }} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 transition-colors">Cancel</button>
                    <button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-xl font-medium hover:bg-emerald-700 transition-colors">
                      {isEditing ? 'Save Changes' : 'Record Payment'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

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
