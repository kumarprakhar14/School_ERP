import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { router } from 'expo-router';
import {
  formatDateIST,
  formatINR,
  toISTDateParts,
  toISTDateString,
  type AuthUser,
  type FeeHistoryItem,
  type FeeSummaryItem,
  type FeeSummaryStatus,
} from '@schoolchakra/shared';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Edit2,
  FileText,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react-native';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
  Select,
  Text,
  type BadgeVariant,
} from '@/components/primitives';
import { PaymentVerification } from '@/components/fees/PaymentVerification';
import { UpiPaymentModal } from '@/components/fees/UpiPaymentModal';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { EmptyState } from '@/components/ui/EmptyState';
import { MonthPickerField } from '@/components/ui/MonthPickerField';
import { PageHeader } from '@/components/ui/PageHeader';
import { SegmentedTabs, type SegmentedTabItem } from '@/components/ui/SegmentedTabs';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { apis } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, screenLayout, semanticColors, spacing } from '@/theme/tokens';

type FeesTab = 'summary' | 'history' | 'verification';
type TxType = 'INVOICE' | 'PAYMENT';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const PAYMENT_MODES = [
  { label: 'Cash', value: 'CASH' },
  { label: 'Online Transfer', value: 'ONLINE' },
  { label: 'Cheque', value: 'CHEQUE' },
  { label: 'Credit/Debit Card', value: 'CARD' },
];

const STATUS_FILTERS: { val: FeeSummaryStatus; label: string }[] = [
  { val: 'NO_FEES', label: 'NO FEES' },
  { val: 'PAID', label: 'PAID' },
  { val: 'PARTIALLY_PAID', label: 'PARTIAL' },
  { val: 'PENDING', label: 'PENDING' },
  { val: 'OVERDUE', label: 'OVERDUE' },
];

interface FormattedStudent extends AuthUser {
  classDetails: string;
}

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

function getSummaryStatusBadge(status: FeeSummaryStatus): { label: string; variant: BadgeVariant } {
  switch (status) {
    case 'NO_FEES':
      return { label: 'NO FEES', variant: 'neutral' };
    case 'PAID':
      return { label: 'PAID', variant: 'success' };
    case 'PARTIALLY_PAID':
      return { label: 'PARTIAL', variant: 'brand' };
    case 'PENDING':
      return { label: 'PENDING', variant: 'warning' };
    case 'OVERDUE':
      return { label: 'OVERDUE', variant: 'danger' };
  }
}

export default function FeesScreen() {
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);
  const canManage = user?.role === 'ADMIN' || user?.role === 'ACCOUNTS';
  const istNow = useMemo(() => toISTDateParts(new Date()) ?? { month: 1, year: 2026 }, []);

  const [activeTab, setActiveTab] = useState<FeesTab>('summary');
  const [feeSummary, setFeeSummary] = useState<FeeSummaryItem[]>([]);
  const [feeHistory, setFeeHistory] = useState<FeeHistoryItem[]>([]);
  const [students, setStudents] = useState<FormattedStudent[]>([]);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [summaryError, setSummaryError] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [searchSummary, setSearchSummary] = useState('');
  const [searchHistory, setSearchHistory] = useState('');
  const [statusFilter, setStatusFilter] = useState<FeeSummaryStatus | 'ALL'>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'INVOICE' | 'PAYMENT'>('ALL');

  const [summaryPage, setSummaryPage] = useState(1);
  const [summaryTotalPages, setSummaryTotalPages] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);

  const debouncedSummarySearch = useDebouncedValue(searchSummary, 350);
  const debouncedHistorySearch = useDebouncedValue(searchHistory, 350);

  const hasSummaryFilters = Boolean(debouncedSummarySearch.trim()) || statusFilter !== 'ALL';
  const hasHistoryFilters = Boolean(debouncedHistorySearch.trim()) || typeFilter !== 'ALL';

  // Add/Edit Transaction Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [txType, setTxType] = useState<TxType>('INVOICE');
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [invStudentId, setInvStudentId] = useState('');
  const [invAmount, setInvAmount] = useState('');
  const [invMonth, setInvMonth] = useState(String(istNow.month));
  const [invYear, setInvYear] = useState(String(istNow.year));
  const [invDueDate, setInvDueDate] = useState('');
  const [invRemarks, setInvRemarks] = useState('');

  const [payStudentId, setPayStudentId] = useState('');
  const [payInvoiceId, setPayInvoiceId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('');
  const [payRef, setPayRef] = useState('');
  const [payRemarks, setPayRemarks] = useState('');

  // UPI & Delete Confirm
  const [upiInvoiceId, setUpiInvoiceId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    item: FeeHistoryItem;
    message: string;
  } | null>(null);

  const fetchFormattedStudents = useCallback(async (): Promise<FormattedStudent[]> => {
    if (!canManage) return [];
    const res = await apis.users.list({ role: 'STUDENT', limit: 100 });
    return (res.data ?? []).map((s) => {
      const sp = s.studentProfile as
        | { section?: { name?: string; class?: { name?: string } } }
        | null
        | undefined;
      const clsName = sp?.section?.class?.name || '';
      const secName = sp?.section?.name || '';
      return {
        ...s,
        classDetails: sp?.section ? `${clsName} ${secName}`.trim() : '',
      };
    });
  }, [canManage]);

  useEffect(() => {
    if (!user || !canManage) return;
    let active = true;
    void (async () => {
      try {
        const formatted = await fetchFormattedStudents();
        if (active) setStudents(formatted);
      } catch {
        // Non-blocking
      }
    })();
    return () => {
      active = false;
    };
  }, [canManage, fetchFormattedStudents, user]);

  const loadSummary = useCallback(
    async (pageNum: number, append: boolean) => {
      if (!append) setLoadingSummary(true);
      try {
        const res = await apis.fees.getSummary({
          page: pageNum,
          limit: 20,
          ...(debouncedSummarySearch.trim() ? { q: debouncedSummarySearch.trim() } : {}),
          ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
        });
        setFeeSummary((prev) => (append ? [...prev, ...res.data] : res.data));
        setSummaryPage(pageNum);
        setSummaryTotalPages(res.pagination?.totalPages ?? 1);
        setSummaryError(false);
      } catch {
        setSummaryError(true);
        triggerToast('Failed to load fee summary', 'error');
      } finally {
        setLoadingSummary(false);
      }
    },
    [debouncedSummarySearch, statusFilter]
  );

  const loadHistory = useCallback(
    async (pageNum: number, append: boolean) => {
      if (!append) setLoadingHistory(true);
      try {
        const res = await apis.fees.getHistory({
          page: pageNum,
          limit: 20,
          ...(debouncedHistorySearch.trim() ? { q: debouncedHistorySearch.trim() } : {}),
        });
        setFeeHistory((prev) => (append ? [...prev, ...res.data] : res.data));
        setHistoryPage(pageNum);
        setHistoryTotalPages(res.pagination?.totalPages ?? 1);
        setHistoryError(false);
      } catch {
        setHistoryError(true);
        triggerToast('Failed to load transaction history', 'error');
      } finally {
        setLoadingHistory(false);
      }
    },
    [debouncedHistorySearch]
  );

  useEffect(() => {
    if (!user) return;
    let active = true;
    void (async () => {
      try {
        const res = await apis.fees.getSummary({
          page: 1,
          limit: 20,
          ...(debouncedSummarySearch.trim() ? { q: debouncedSummarySearch.trim() } : {}),
          ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
        });
        if (!active) return;
        setFeeSummary(res.data);
        setSummaryPage(1);
        setSummaryTotalPages(res.pagination?.totalPages ?? 1);
        setSummaryError(false);
      } catch {
        if (active) {
          setSummaryError(true);
          triggerToast('Failed to load fee summary', 'error');
        }
      } finally {
        if (active) setLoadingSummary(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [debouncedSummarySearch, statusFilter, user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void (async () => {
      try {
        const res = await apis.fees.getHistory({
          page: 1,
          limit: 20,
          ...(debouncedHistorySearch.trim() ? { q: debouncedHistorySearch.trim() } : {}),
        });
        if (!active) return;
        setFeeHistory(res.data);
        setHistoryPage(1);
        setHistoryTotalPages(res.pagination?.totalPages ?? 1);
        setHistoryError(false);
      } catch {
        if (active) {
          setHistoryError(true);
          triggerToast('Failed to load transaction history', 'error');
        }
      } finally {
        if (active) setLoadingHistory(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [debouncedHistorySearch, user]);

  const handleRefreshAll = useCallback(async () => {
    setRefreshing(true);
    try {
      const [, , refreshedStudents] = await Promise.all([
        loadSummary(1, false),
        loadHistory(1, false),
        fetchFormattedStudents().catch(() => null),
      ]);
      if (refreshedStudents) setStudents(refreshedStudents);
    } finally {
      setRefreshing(false);
    }
  }, [fetchFormattedStudents, loadHistory, loadSummary]);

  const resetForms = () => {
    setInvStudentId('');
    setInvAmount('');
    setInvMonth(String(istNow.month));
    setInvYear(String(istNow.year));
    setInvDueDate('');
    setInvRemarks('');
    setPayStudentId('');
    setPayInvoiceId('');
    setPayAmount('');
    setPayMode('');
    setPayRef('');
    setPayRemarks('');
    setIsEditing(false);
    setEditingId(null);
  };

  const handleSaveInvoice = async () => {
    if (!invStudentId || !invAmount.trim() || !invMonth || !invYear) {
      triggerToast('Please fill all required invoice fields', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        studentId: invStudentId,
        amount: invAmount.trim(),
        month: Number(invMonth),
        year: Number(invYear),
        dueDate: invDueDate || null,
        remarks: invRemarks.trim() || null,
      };
      if (isEditing && editingId) {
        await apis.fees.updateInvoice(editingId, payload);
        triggerToast('Invoice updated successfully', 'success');
      } else {
        await apis.fees.createInvoice(payload);
        triggerToast('Invoice created successfully', 'success');
      }
      setShowAddModal(false);
      resetForms();
      await Promise.all([loadSummary(1, false), loadHistory(1, false)]);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to save invoice';
      triggerToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSavePayment = async () => {
    if ((!isEditing && !payInvoiceId) || !payAmount.trim() || !payMode) {
      triggerToast('Please select an invoice, amount, and payment mode', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (isEditing && editingId) {
        await apis.fees.updatePayment(editingId, {
          amount: payAmount.trim(),
          paymentMode: payMode,
          referenceNo: payRef.trim() || undefined,
          remarks: payRemarks.trim() || null,
        });
        triggerToast('Payment updated successfully', 'success');
      } else {
        await apis.fees.recordPayment({
          invoiceId: payInvoiceId,
          amount: payAmount.trim(),
          paymentMode: payMode,
          referenceNo: payRef.trim() || undefined,
          remarks: payRemarks.trim() || null,
        });
        triggerToast('Payment recorded successfully', 'success');
      }
      setShowAddModal(false);
      resetForms();
      await Promise.all([loadSummary(1, false), loadHistory(1, false)]);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to save payment';
      triggerToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditHistoryItem = (fee: FeeHistoryItem) => {
    setIsEditing(true);
    setEditingId(fee.id);
    if (fee.type === 'Invoice') {
      setTxType('INVOICE');
      setInvStudentId(fee.student?.id || '');
      setInvAmount((fee.amount / 100).toFixed(2));
      setInvMonth(String(fee.month || istNow.month));
      setInvYear(String(fee.year || istNow.year));
      setInvDueDate(fee.dueDate ? toISTDateString(fee.dueDate) : '');
      setInvRemarks(fee.remarks || '');
    } else {
      setTxType('PAYMENT');
      setPayStudentId(fee.student?.id || '');
      setPayInvoiceId('');
      setPayAmount((fee.amount / 100).toFixed(2));
      setPayMode(fee.paymentMode || '');
      setPayRef(fee.referenceNo || '');
      setPayRemarks(fee.remarks || '');
    }
    setShowAddModal(true);
  };

  const handleRequestDelete = (fee: FeeHistoryItem) => {
    let message =
      fee.type === 'Invoice'
        ? 'Are you sure you want to delete this invoice? This action cannot be undone.'
        : 'Are you sure you want to delete this payment? This action cannot be undone.';

    if (fee.type === 'Invoice') {
      const associated = feeHistory.filter(
        (h) => h.type === 'Payment' && h.invoiceNumber === fee.invoiceNumber
      );
      if (associated.length > 0) {
        const total = associated.reduce((sum, p) => sum + p.amount, 0);
        message = `This invoice contains ${associated.length} payment record(s) totaling ${formatINR(total, { fromPaise: true, decimals: 2 })}. Deleting the invoice will also remove all associated payments and may affect financial reports. This action cannot be undone.`;
      }
    }
    setDeleteTarget({ item: fee, message });
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      if (deleteTarget.item.type === 'Invoice') {
        await apis.fees.deleteInvoice(deleteTarget.item.id);
        triggerToast('Invoice deleted successfully', 'success');
      } else {
        await apis.fees.deletePayment(deleteTarget.item.id);
        triggerToast('Payment deleted successfully', 'success');
      }
      setDeleteTarget(null);
      await handleRefreshAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to delete record';
      triggerToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredHistory = useMemo(() => {
    if (typeFilter === 'ALL') return feeHistory;
    return feeHistory.filter((h) => h.type.toUpperCase() === typeFilter);
  }, [feeHistory, typeFilter]);

  const studentOptions = useMemo(
    () =>
      students.map((s) => {
        const sum = feeSummary.find((x) => x.student.id === s.id);
        const due = sum?.dueAmount ?? 0;
        const dueLabel =
          due > 0
            ? `Due ${formatINR(due, { fromPaise: true, decimals: 0 })}`
            : 'No Dues';
        return {
          label: `${s.name} (${s.erpId})`,
          value: s.id,
          subtitle: `${s.classDetails ? `${s.classDetails} • ` : ''}${dueLabel}`,
        };
      }),
    [feeSummary, students]
  );

  const outstandingInvoices = useMemo(() => {
    if (!payStudentId) return [];
    return feeHistory
      .filter((h) => h.type === 'Invoice' && h.student?.id === payStudentId)
      .map((inv) => {
        const paid = feeHistory
          .filter(
            (h) =>
              h.type === 'Payment' &&
              h.invoiceNumber === inv.invoiceNumber &&
              h.status !== 'REJECTED'
          )
          .reduce((sum, p) => sum + p.amount, 0);
        return {
          ...inv,
          outstandingAmount: inv.amount - paid,
        };
      })
      .filter((inv) => inv.outstandingAmount > 0);
  }, [feeHistory, payStudentId]);

  const renderStudentPreview = (studentId: string) => {
    if (!studentId) return null;
    const s = students.find((x) => x.id === studentId);
    if (!s) return null;
    const sum = feeSummary.find((x) => x.student.id === studentId);
    const due = sum?.dueAmount ?? 0;

    return (
      <View
        style={[
          styles.studentPreview,
          { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border },
        ]}
      >
        <View style={styles.previewRow}>
          <Text variant="caption" color={theme.semantic.textMuted}>Class</Text>
          <Text variant="caption" weight="semibold">{s.classDetails || 'N/A'}</Text>
        </View>
        <View style={styles.previewRow}>
          <Text variant="caption" color={theme.semantic.textMuted}>Admission No</Text>
          <Text variant="caption" weight="semibold">{s.erpId}</Text>
        </View>
        <View style={[styles.previewRow, { borderTopWidth: 1, borderTopColor: theme.semantic.border, paddingTop: theme.spacing[1.5], marginTop: theme.spacing[0.5] }]}>
          <Text variant="caption" weight="bold">Outstanding Fees</Text>
          <Text
            variant="bodySmall"
            weight="bold"
            color={due > 0 ? theme.colors.red[600] : theme.colors.emerald[600]}
          >
            {formatINR(due, { fromPaise: true, decimals: 2 })}
          </Text>
        </View>
      </View>
    );
  };

  if (!user) return null;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefreshAll}
            colors={[theme.blue[600]]}
          />
        }
      >
        <PageHeader
          title="Accounts & Fees"
          subtitle="Manage student fee summaries, invoices, manual receipts, and UPI verifications."
          actions={
            canManage ? (
              <Button
                title="Add Transaction"
                size="sm"
                leftIcon={<Plus size={15} color={theme.colors.white} />}
                onPress={() => {
                  resetForms();
                  setTxType('INVOICE');
                  setShowAddModal(true);
                }}
              />
            ) : null
          }
        />

        <SegmentedTabs
          value={activeTab}
          onChange={setActiveTab}
          tabs={
            [
              { value: 'summary', label: 'Fee Summary' },
              { value: 'history', label: 'Transaction History' },
              ...(canManage ? [{ value: 'verification', label: 'Verification', icon: ShieldCheck }] : []),
            ] as SegmentedTabItem<FeesTab>[]
          }
        />

        {/* TAB 1: STUDENT FEE SUMMARY */}
        {activeTab === 'summary' ? (
          <View style={{ gap: theme.spacing[3.5] }}>
            <Card padding={3}>
              <Input
                placeholder="Search student or ERP ID..."
                value={searchSummary}
                onChangeText={setSearchSummary}
                leftIcon={<Search size={16} color={theme.semantic.textSubtle} />}
              />

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                {STATUS_FILTERS.map((opt) => {
                  const selected = statusFilter === opt.val;
                  return (
                    <Pressable
                      key={opt.val}
                      onPress={() => setStatusFilter(selected ? 'ALL' : opt.val)}
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: selected ? theme.colors.emerald[50] : theme.semantic.surface,
                          borderColor: selected ? theme.colors.emerald[200] : theme.semantic.border,
                        },
                      ]}
                    >
                      <Text
                        variant="caption"
                        weight="bold"
                        color={selected ? theme.colors.emerald[700] : theme.semantic.textMuted}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </Card>

            {loadingSummary && summaryPage === 1 ? (
              <TableSkeleton rows={6} columns={4} />
            ) : summaryError ? (
              <EmptyState
                icon={AlertCircle}
                variant="error"
                title="Couldn't load fee summary"
                description="Check your connection and try again."
                onRetry={() => void loadSummary(1, false)}
              />
            ) : feeSummary.length === 0 ? (
              hasSummaryFilters ? (
                <EmptyState
                  icon={Search}
                  variant="no-results"
                  title="No matching records"
                  description="No student fee records match your search or status filter."
                  action={
                    <Button
                      title="Clear search & filters"
                      size="sm"
                      variant="secondary"
                      onPress={() => {
                        setSearchSummary('');
                        setStatusFilter('ALL');
                      }}
                    />
                  }
                />
              ) : (
                <EmptyState
                  icon={FileText}
                  variant="first-use"
                  title="No fee records yet"
                  description="Student fee summaries will appear here once invoices and payments are recorded."
                />
              )
            ) : (
              <View style={{ gap: theme.spacing[3] }}>
                {feeSummary.map((summary) => {
                  const statusMeta = getSummaryStatusBadge(summary.status);
                  return (
                    <Card key={summary.student.id} padding={4}>
                      <View style={[styles.cardTop, { borderBottomColor: theme.semantic.borderSubtle }]}>
                        <View style={{ flex: 1 }}>
                          <Text variant="body" weight="bold">{summary.student.name}</Text>
                          <Text variant="caption" color={theme.semantic.textMuted}>
                            ID: {summary.student.erpId}
                          </Text>
                        </View>
                        <Badge label={statusMeta.label} variant={statusMeta.variant} />
                      </View>

                      <View style={styles.metricsGrid}>
                        <View style={styles.metricCell}>
                          <Text variant="caption" color={theme.semantic.textMuted}>Total Billed</Text>
                          <Text variant="bodySmall" weight="semibold" style={{ marginTop: theme.spacing[0.5] }}>
                            {formatINR(summary.totalAmount, { fromPaise: true, decimals: 2 })}
                          </Text>
                        </View>
                        <View style={styles.metricCell}>
                          <Text variant="caption" color={theme.semantic.textMuted}>Amount Due</Text>
                          <Text variant="bodySmall" weight="bold" style={{ marginTop: theme.spacing[0.5] }}>
                            {formatINR(summary.dueAmount, { fromPaise: true, decimals: 2 })}
                          </Text>
                        </View>
                        <View style={styles.metricCell}>
                          <Text variant="caption" color={theme.semantic.textMuted}>Due Date</Text>
                          <Text variant="caption" weight="semibold" style={{ marginTop: theme.spacing[0.5] }}>
                            {summary.dueDate ? formatDateIST(summary.dueDate, 'medium') : '-'}
                          </Text>
                        </View>
                        <View style={styles.metricCell}>
                          <Text variant="caption" color={theme.semantic.textMuted}>Class</Text>
                          <Text variant="caption" weight="semibold" style={{ marginTop: theme.spacing[0.5] }}>
                            {summary.student.classDetails || 'N/A'}
                          </Text>
                        </View>
                      </View>

                      <View style={{ marginTop: theme.spacing[3] }}>
                        {summary.status === 'NO_FEES' ? (
                          canManage ? (
                            <Button
                              title="Create Invoice"
                              size="sm"
                              variant="outline"
                              onPress={() => {
                                resetForms();
                                setTxType('INVOICE');
                                setInvStudentId(summary.student.id);
                                setShowAddModal(true);
                              }}
                              fullWidth
                            />
                          ) : null
                        ) : (
                          <Button
                            title="View History"
                            size="sm"
                            variant="outline"
                            onPress={() => {
                              setSearchHistory(summary.student.erpId);
                              setActiveTab('history');
                            }}
                            fullWidth
                          />
                        )}
                      </View>
                    </Card>
                  );
                })}

                {summaryPage < summaryTotalPages ? (
                  <Button
                    title="Load More"
                    variant="secondary"
                    size="sm"
                    onPress={() => loadSummary(summaryPage + 1, true)}
                    fullWidth
                  />
                ) : null}
              </View>
            )}
          </View>
        ) : null}

        {/* TAB 2: TRANSACTION HISTORY */}
        {activeTab === 'history' ? (
          <View style={{ gap: theme.spacing[3.5] }}>
            <Card padding={3}>
              <Input
                placeholder="Search student, ERP ID, Ref No, or Invoice..."
                value={searchHistory}
                onChangeText={setSearchHistory}
                leftIcon={<Search size={16} color={theme.semantic.textSubtle} />}
              />

              <View style={styles.chipsRow}>
                {(
                  [
                    { val: 'INVOICE', label: 'INVOICES' },
                    { val: 'PAYMENT', label: 'PAYMENTS' },
                  ] as const
                ).map((opt) => {
                  const selected = typeFilter === opt.val;
                  return (
                    <Pressable
                      key={opt.val}
                      onPress={() => setTypeFilter(selected ? 'ALL' : opt.val)}
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: selected ? theme.colors.emerald[50] : theme.semantic.surface,
                          borderColor: selected ? theme.colors.emerald[200] : theme.semantic.border,
                        },
                      ]}
                    >
                      <Text
                        variant="caption"
                        weight="bold"
                        color={selected ? theme.colors.emerald[700] : theme.semantic.textMuted}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>

            {loadingHistory && historyPage === 1 ? (
              <TableSkeleton rows={6} columns={4} />
            ) : historyError ? (
              <EmptyState
                icon={AlertCircle}
                variant="error"
                title="Couldn't load transaction history"
                description="Check your connection and try again."
                onRetry={() => void loadHistory(1, false)}
              />
            ) : filteredHistory.length === 0 ? (
              hasHistoryFilters ? (
                <EmptyState
                  icon={Search}
                  variant="no-results"
                  title="No matching transactions"
                  description="No invoices or payments match your search or type filter."
                  action={
                    <Button
                      title="Clear search & filters"
                      size="sm"
                      variant="secondary"
                      onPress={() => {
                        setSearchHistory('');
                        setTypeFilter('ALL');
                      }}
                    />
                  }
                />
              ) : (
                <EmptyState
                  icon={FileText}
                  title="No transactions yet"
                  description="Invoices and payments will appear here as they are recorded."
                />
              )
            ) : (
              <View style={{ gap: theme.spacing[3] }}>
                {filteredHistory.map((fee) => {
                  const isInvoice = fee.type === 'Invoice';
                  const isRejected = !isInvoice && fee.status === 'REJECTED';

                  const invoicePayments = isInvoice
                    ? feeHistory.filter(
                        (h) =>
                          h.type === 'Payment' &&
                          h.invoiceNumber === fee.invoiceNumber &&
                          (h.status === 'SUCCESS' || !h.status)
                      )
                    : [];
                  const paidSum = invoicePayments.reduce((s, p) => s + p.amount, 0);
                  const isPaidFull = isInvoice && paidSum >= fee.amount;
                  const hasPendingUpi =
                    isInvoice &&
                    feeHistory.some(
                      (h) =>
                        h.type === 'Payment' &&
                        h.invoiceNumber === fee.invoiceNumber &&
                        h.status === 'PENDING_VERIFICATION'
                    );

                  return (
                    <Card key={`${fee.type}-${fee.id}`} padding={4}>
                      <View style={[styles.cardTop, { borderBottomColor: theme.semantic.borderSubtle }]}>
                        <View style={[styles.rowCenter, { flex: 1 }]}>
                          <View
                            style={[
                              styles.txIcon,
                              {
                                backgroundColor: isInvoice
                                  ? theme.colors.amber[50]
                                  : isRejected
                                    ? theme.colors.red[50]
                                    : theme.colors.emerald[50],
                              },
                            ]}
                          >
                            {isInvoice ? (
                              user.role === 'STUDENT' ? (
                                <ArrowDownLeft size={18} color={theme.colors.amber[600]} />
                              ) : (
                                <ArrowUpRight size={18} color={theme.colors.amber[600]} />
                              )
                            ) : isRejected ? (
                              <X size={18} color={theme.colors.red[600]} />
                            ) : user.role === 'STUDENT' ? (
                              <ArrowUpRight size={18} color={theme.colors.emerald[600]} />
                            ) : (
                              <ArrowDownLeft size={18} color={theme.colors.emerald[600]} />
                            )}
                          </View>
                          <View style={{ flex: 1, marginLeft: theme.spacing[2.5] }}>
                            <Text variant="bodySmall" weight="bold">
                              {fee.student?.name || 'Student'}
                            </Text>
                            <Text variant="caption" color={theme.semantic.textMuted}>
                              ID: {fee.student?.erpId || '—'}
                            </Text>
                          </View>
                        </View>

                        <View style={{ alignItems: 'flex-end' }}>
                          <Text
                            variant="body"
                            weight="bold"
                            color={
                              !isInvoice
                                ? isRejected
                                  ? theme.colors.red[600]
                                  : theme.colors.emerald[600]
                                : theme.semantic.textPrimary
                            }
                          >
                            {!isInvoice && !isRejected ? '+' : ''}
                            {formatINR(fee.amount, { fromPaise: true, decimals: 2 })}
                          </Text>
                          <Text variant="caption" color={theme.semantic.textSubtle}>
                            {formatDateIST(fee.date, 'medium')}
                          </Text>
                        </View>
                      </View>

                      <View
                        style={[
                          styles.txMetaBox,
                          {
                            backgroundColor: theme.semantic.surfaceSubtle,
                            borderColor: theme.semantic.border,
                          },
                        ]}
                      >
                        <Text variant="caption" weight="semibold" color={theme.semantic.textSecondary}>
                          {fee.invoiceNumber}
                        </Text>
                        {isInvoice ? (
                          <View style={styles.metricsGrid}>
                            <View style={styles.metricCell}>
                              <Text variant="caption" color={theme.semantic.textMuted}>Period</Text>
                              <Text variant="caption" weight="semibold">
                                {MONTH_NAMES[(fee.month || 1) - 1] ?? ''} {fee.year}
                              </Text>
                            </View>
                            <View style={styles.metricCell}>
                              <Text variant="caption" color={theme.semantic.textMuted}>Remarks</Text>
                              <Text variant="caption" weight="semibold">{fee.remarks || '-'}</Text>
                            </View>
                          </View>
                        ) : (
                          <View style={styles.metricsGrid}>
                            <View style={styles.metricCell}>
                              <Text variant="caption" color={theme.semantic.textMuted}>Mode</Text>
                              <Text variant="caption" weight="semibold">{fee.paymentMode || '-'}</Text>
                            </View>
                            <View style={styles.metricCell}>
                              <Text variant="caption" color={theme.semantic.textMuted}>Reference</Text>
                              <Text variant="caption" weight="semibold">{fee.referenceNo || '-'}</Text>
                            </View>
                          </View>
                        )}
                      </View>

                      <View style={styles.cardFooterActions}>
                        <Button
                          title="Document"
                          size="sm"
                          variant="outline"
                          leftIcon={<FileText size={14} color={theme.blue[700]} />}
                          onPress={() =>
                            router.push(
                              (isInvoice ? `/invoices/${fee.id}` : `/payments/${fee.id}`) as never
                            )
                          }
                        />

                        {canManage ? (
                          <>
                            <Button
                              title="Edit"
                              size="sm"
                              variant="secondary"
                              leftIcon={<Edit2 size={14} color={theme.semantic.textSecondary} />}
                              onPress={() => handleEditHistoryItem(fee)}
                            />
                            <Button
                              title="Delete"
                              size="sm"
                              variant="danger"
                              leftIcon={<Trash2 size={14} color={theme.colors.white} />}
                              onPress={() => handleRequestDelete(fee)}
                            />
                          </>
                        ) : isInvoice ? (
                          isPaidFull ? (
                            <Badge label="Paid" variant="success" />
                          ) : hasPendingUpi ? (
                            <Badge label="Verification Pending" variant="warning" />
                          ) : (
                            <Button
                              title="Pay via UPI"
                              size="sm"
                              leftIcon={<QrCode size={14} color={theme.colors.white} />}
                              onPress={() => setUpiInvoiceId(fee.id)}
                              style={{ backgroundColor: theme.colors.emerald[600] }}
                            />
                          )
                        ) : null}
                      </View>
                    </Card>
                  );
                })}

                {historyPage < historyTotalPages ? (
                  <Button
                    title="Load More"
                    variant="secondary"
                    size="sm"
                    onPress={() => loadHistory(historyPage + 1, true)}
                    fullWidth
                  />
                ) : null}
              </View>
            )}
          </View>
        ) : null}

        {/* TAB 3: PAYMENT VERIFICATION */}
        {activeTab === 'verification' && canManage ? (
          <PaymentVerification
            onVerified={() => {
              void loadSummary(1, false);
              void loadHistory(1, false);
            }}
          />
        ) : null}
      </ScrollView>

      {/* UPI Payment Modal */}
      {upiInvoiceId ? (
        <UpiPaymentModal
          invoiceId={upiInvoiceId}
          onClose={() => setUpiInvoiceId(null)}
          onSuccess={() => {
            setUpiInvoiceId(null);
            void handleRefreshAll();
          }}
        />
      ) : null}

      {/* Add / Edit Transaction Modal */}
      <Modal
        visible={showAddModal}
        onClose={() => {
          setShowAddModal(false);
          resetForms();
        }}
        title={isEditing ? 'Edit Transaction' : 'Add Transaction'}
      >
        <View style={{ gap: theme.spacing[3.5] }}>
          <View style={[styles.txToggle, { backgroundColor: theme.semantic.surfaceMuted }]}>
            <Pressable
              disabled={isEditing}
              onPress={() => setTxType('INVOICE')}
              style={[styles.txToggleBtn, txType === 'INVOICE' && styles.txToggleBtnActive]}
            >
              <Text
                variant="bodySmall"
                weight="bold"
                color={txType === 'INVOICE' ? theme.semantic.textPrimary : theme.semantic.textMuted}
              >
                {isEditing && txType === 'INVOICE' ? 'Edit Invoice' : 'Create Invoice'}
              </Text>
            </Pressable>
            <Pressable
              disabled={isEditing}
              onPress={() => setTxType('PAYMENT')}
              style={[styles.txToggleBtn, txType === 'PAYMENT' && styles.txToggleBtnActive]}
            >
              <Text
                variant="bodySmall"
                weight="bold"
                color={txType === 'PAYMENT' ? theme.semantic.textPrimary : theme.semantic.textMuted}
              >
                {isEditing && txType === 'PAYMENT' ? 'Edit Payment' : 'Record Payment'}
              </Text>
            </Pressable>
          </View>

          {txType === 'INVOICE' ? (
            <View style={{ gap: theme.spacing[3] }}>
              <Select
                label="Student"
                placeholder="Select Student..."
                searchable
                disabled={isEditing}
                value={invStudentId}
                options={studentOptions}
                onChange={setInvStudentId}
              />
              {renderStudentPreview(invStudentId)}

              <Input
                label="Amount (₹)"
                required
                placeholder="e.g. 1500.00"
                keyboardType="decimal-pad"
                value={invAmount}
                onChangeText={setInvAmount}
              />

              <DatePickerField
                label="Due Date (Optional)"
                value={invDueDate}
                onChange={setInvDueDate}
                clearable
              />

              <MonthPickerField
                label="Billing Month"
                value={invYear && invMonth ? `${invYear}-${String(Number(invMonth)).padStart(2, '0')}` : ''}
                onChange={(monthStr) => {
                  if (!monthStr) return;
                  const [y, m] = monthStr.split('-');
                  if (!y || !m) return;
                  setInvYear(y);
                  setInvMonth(m);
                }}
              />

              <Input
                label="Remarks"
                placeholder="e.g. Tuition Fee"
                value={invRemarks}
                onChangeText={setInvRemarks}
              />

              <View style={styles.modalActions}>
                <Button
                  title="Cancel"
                  variant="secondary"
                  onPress={() => {
                    setShowAddModal(false);
                    resetForms();
                  }}
                  style={{ flex: 1 }}
                />
                <Button
                  title={isEditing ? 'Save Changes' : 'Create Invoice'}
                  loading={submitting}
                  disabled={submitting}
                  onPress={handleSaveInvoice}
                  style={{ flex: 1, backgroundColor: theme.colors.emerald[600] }}
                />
              </View>
            </View>
          ) : (
            <View style={{ gap: theme.spacing[3] }}>
              <Select
                label="Student"
                placeholder="Select Student..."
                searchable
                disabled={isEditing}
                value={payStudentId}
                options={studentOptions}
                onChange={(val) => {
                  setPayStudentId(val);
                  setPayInvoiceId('');
                }}
              />
              {renderStudentPreview(payStudentId)}

              {!isEditing ? (
                <Select
                  label="Outstanding Invoice"
                  placeholder="Select Invoice..."
                  disabled={!payStudentId}
                  value={payInvoiceId}
                  options={outstandingInvoices.map((inv) => ({
                    label: `${inv.invoiceNumber} (${MONTH_NAMES[(inv.month || 1) - 1] ?? ''} ${inv.year})`,
                    value: inv.id,
                    subtitle: `Due: ${formatINR(inv.outstandingAmount, { fromPaise: true, decimals: 2 })}`,
                  }))}
                  onChange={setPayInvoiceId}
                />
              ) : null}

              <Input
                label="Amount Paid (₹)"
                required
                placeholder="e.g. 500.00"
                keyboardType="decimal-pad"
                value={payAmount}
                onChangeText={setPayAmount}
              />

              <Select
                label="Payment Mode"
                placeholder="Select Mode..."
                value={payMode}
                options={PAYMENT_MODES}
                onChange={setPayMode}
              />

              <Input
                label="Reference No."
                placeholder="(Optional)"
                value={payRef}
                onChangeText={setPayRef}
              />

              <Input
                label="Remarks"
                placeholder="Optional notes"
                value={payRemarks}
                onChangeText={setPayRemarks}
              />

              <View style={styles.modalActions}>
                <Button
                  title="Cancel"
                  variant="secondary"
                  onPress={() => {
                    setShowAddModal(false);
                    resetForms();
                  }}
                  style={{ flex: 1 }}
                />
                <Button
                  title={isEditing ? 'Save Changes' : 'Record Payment'}
                  loading={submitting}
                  disabled={submitting}
                  onPress={handleSavePayment}
                  style={{ flex: 1, backgroundColor: theme.colors.emerald[600] }}
                />
              </View>
            </View>
          )}
        </View>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title={deleteTarget?.item.type === 'Invoice' ? 'Delete Invoice' : 'Delete Payment'}
        message={deleteTarget?.message || ''}
        confirmText={
          deleteTarget?.item.type === 'Invoice' &&
          deleteTarget.message.includes('payment record')
            ? 'Delete Invoice + Payments'
            : 'Delete'
        }
        variant="danger"
        isLoading={submitting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    ...screenLayout.scrollContent,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2.5],
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    flex: 1,
  },
  headerIcon: {
    width: spacing[11],
    height: spacing[11],
    borderRadius: radii.xl,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsRow: {
    gap: spacing[2],
    borderBottomWidth: 1,
    borderBottomColor: semanticColors.border,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing[2.5],
    paddingHorizontal: spacing[3.5],
    borderBottomWidth: 2,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: spacing[2],
    marginTop: spacing[2.5],
  },
  filterChip: {
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1.5],
    borderRadius: radii.md,
    borderWidth: 1,
  },
  loadingWrap: {
    paddingVertical: spacing[12],
    alignItems: 'center',
  },
  emptyCard: {
    paddingVertical: spacing[8],
    alignItems: 'center',
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: spacing[2.5],
    borderBottomWidth: 1,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2.5],
    marginTop: spacing[2.5],
  },
  metricCell: {
    width: '47%',
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  txIcon: {
    width: spacing[9],
    height: spacing[9],
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txMetaBox: {
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
    marginTop: spacing[2.5],
    gap: spacing[1.5],
  },
  cardFooterActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: spacing[2],
    marginTop: spacing[3],
  },
  txToggle: {
    flexDirection: 'row',
    padding: spacing[1],
    borderRadius: radii.lg,
    gap: spacing[1],
  },
  txToggleBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing[2],
    borderRadius: radii.md,
  },
  txToggleBtnActive: {
    backgroundColor: semanticColors.surface,
  },
  studentPreview: {
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing[1.5],
  },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing[2.5],
    marginTop: spacing[1],
  },
});
