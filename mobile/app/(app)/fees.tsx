import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
  ArrowDownLeft,
  ArrowUpRight,
  DollarSign,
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
import { apis } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';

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
      } catch {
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
      } catch {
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
      } catch {
        if (active) triggerToast('Failed to load fee summary', 'error');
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
      } catch {
        if (active) triggerToast('Failed to load transaction history', 'error');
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
          { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[200] },
        ]}
      >
        <View style={styles.previewRow}>
          <Text variant="caption" color={theme.colors.gray[500]}>Class</Text>
          <Text variant="caption" weight="semibold">{s.classDetails || 'N/A'}</Text>
        </View>
        <View style={styles.previewRow}>
          <Text variant="caption" color={theme.colors.gray[500]}>Admission No</Text>
          <Text variant="caption" weight="semibold">{s.erpId}</Text>
        </View>
        <View style={[styles.previewRow, { borderTopWidth: 1, borderTopColor: theme.colors.gray[200], paddingTop: 6, marginTop: 2 }]}>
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
            colors={[theme.colors.emerald[600]]}
          />
        }
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <View
              style={[
                styles.headerIcon,
                {
                  backgroundColor: theme.colors.emerald[100],
                  borderColor: theme.colors.emerald[200],
                },
              ]}
            >
              <DollarSign size={22} color={theme.colors.emerald[600]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="h2">Accounts &amp; Fees</Text>
              <Text variant="caption" color={theme.colors.gray[500]}>
                Manage student fee records and transactions
              </Text>
            </View>
          </View>

          {canManage ? (
            <Button
              title="Add"
              size="sm"
              leftIcon={<Plus size={15} color={theme.colors.white} />}
              onPress={() => {
                resetForms();
                setTxType('INVOICE');
                setShowAddModal(true);
              }}
              style={{ backgroundColor: theme.colors.emerald[600] }}
            />
          ) : null}
        </View>

        {/* Top Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
          {(
            [
              { id: 'summary', label: 'Fee Summary' },
              { id: 'history', label: 'Transaction History' },
              ...(canManage ? [{ id: 'verification', label: 'Verification' }] : []),
            ] as { id: FeesTab; label: string }[]
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setActiveTab(tab.id)}
                style={[
                  styles.tabBtn,
                  {
                    borderBottomColor: active ? theme.colors.emerald[500] : 'transparent',
                  },
                ]}
              >
                {tab.id === 'verification' ? (
                  <ShieldCheck
                    size={15}
                    color={active ? theme.colors.emerald[700] : theme.colors.gray[500]}
                    style={{ marginRight: 5 }}
                  />
                ) : null}
                <Text
                  variant="bodySmall"
                  weight="bold"
                  color={active ? theme.colors.emerald[700] : theme.colors.gray[500]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* TAB 1: STUDENT FEE SUMMARY */}
        {activeTab === 'summary' ? (
          <View style={{ gap: 14 }}>
            <Card padding={3}>
              <Input
                placeholder="Search student or ERP ID..."
                value={searchSummary}
                onChangeText={setSearchSummary}
                leftIcon={<Search size={16} color={theme.colors.gray[400]} />}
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
                          backgroundColor: selected ? theme.colors.emerald[50] : theme.colors.white,
                          borderColor: selected ? theme.colors.emerald[200] : theme.colors.gray[200],
                        },
                      ]}
                    >
                      <Text
                        variant="caption"
                        weight="bold"
                        color={selected ? theme.colors.emerald[700] : theme.colors.gray[500]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </Card>

            {loadingSummary && summaryPage === 1 ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator size="large" color={theme.blue[600]} />
              </View>
            ) : feeSummary.length === 0 ? (
              <Card style={styles.emptyCard}>
                <Search size={30} color={theme.colors.gray[300]} />
                <Text variant="bodySmall" color={theme.colors.gray[500]} style={{ marginTop: 10 }}>
                  No student records found matching your search.
                </Text>
              </Card>
            ) : (
              <View style={{ gap: 12 }}>
                {feeSummary.map((summary) => {
                  const statusMeta = getSummaryStatusBadge(summary.status);
                  return (
                    <Card key={summary.student.id} padding={4}>
                      <View style={[styles.cardTop, { borderBottomColor: theme.colors.gray[100] }]}>
                        <View style={{ flex: 1 }}>
                          <Text variant="body" weight="bold">{summary.student.name}</Text>
                          <Text variant="caption" color={theme.colors.gray[500]}>
                            ID: {summary.student.erpId}
                          </Text>
                        </View>
                        <Badge label={statusMeta.label} variant={statusMeta.variant} />
                      </View>

                      <View style={styles.metricsGrid}>
                        <View style={styles.metricCell}>
                          <Text variant="caption" color={theme.colors.gray[500]}>Total Billed</Text>
                          <Text variant="bodySmall" weight="semibold" style={{ marginTop: 2 }}>
                            {formatINR(summary.totalAmount, { fromPaise: true, decimals: 2 })}
                          </Text>
                        </View>
                        <View style={styles.metricCell}>
                          <Text variant="caption" color={theme.colors.gray[500]}>Amount Due</Text>
                          <Text variant="bodySmall" weight="bold" style={{ marginTop: 2 }}>
                            {formatINR(summary.dueAmount, { fromPaise: true, decimals: 2 })}
                          </Text>
                        </View>
                        <View style={styles.metricCell}>
                          <Text variant="caption" color={theme.colors.gray[500]}>Due Date</Text>
                          <Text variant="caption" weight="semibold" style={{ marginTop: 2 }}>
                            {summary.dueDate ? formatDateIST(summary.dueDate, 'medium') : '-'}
                          </Text>
                        </View>
                        <View style={styles.metricCell}>
                          <Text variant="caption" color={theme.colors.gray[500]}>Class</Text>
                          <Text variant="caption" weight="semibold" style={{ marginTop: 2 }}>
                            {summary.student.classDetails || 'N/A'}
                          </Text>
                        </View>
                      </View>

                      <View style={{ marginTop: 12 }}>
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
          <View style={{ gap: 14 }}>
            <Card padding={3}>
              <Input
                placeholder="Search student, ERP ID, Ref No, or Invoice..."
                value={searchHistory}
                onChangeText={setSearchHistory}
                leftIcon={<Search size={16} color={theme.colors.gray[400]} />}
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
                          backgroundColor: selected ? theme.colors.emerald[50] : theme.colors.white,
                          borderColor: selected ? theme.colors.emerald[200] : theme.colors.gray[200],
                        },
                      ]}
                    >
                      <Text
                        variant="caption"
                        weight="bold"
                        color={selected ? theme.colors.emerald[700] : theme.colors.gray[500]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>

            {loadingHistory && historyPage === 1 ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator size="large" color={theme.blue[600]} />
              </View>
            ) : filteredHistory.length === 0 ? (
              <Card style={styles.emptyCard}>
                <FileText size={30} color={theme.colors.gray[300]} />
                <Text variant="bodySmall" color={theme.colors.gray[500]} style={{ marginTop: 10 }}>
                  No fee records found.
                </Text>
              </Card>
            ) : (
              <View style={{ gap: 12 }}>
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
                      <View style={[styles.cardTop, { borderBottomColor: theme.colors.gray[100] }]}>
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
                          <View style={{ flex: 1, marginLeft: 10 }}>
                            <Text variant="bodySmall" weight="bold">
                              {fee.student?.name || 'Student'}
                            </Text>
                            <Text variant="caption" color={theme.colors.gray[500]}>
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
                                : theme.colors.gray[900]
                            }
                          >
                            {!isInvoice && !isRejected ? '+' : ''}
                            {formatINR(fee.amount, { fromPaise: true, decimals: 2 })}
                          </Text>
                          <Text variant="caption" color={theme.colors.gray[400]}>
                            {formatDateIST(fee.date, 'medium')}
                          </Text>
                        </View>
                      </View>

                      <View
                        style={[
                          styles.txMetaBox,
                          {
                            backgroundColor: theme.colors.gray[50],
                            borderColor: theme.colors.gray[100],
                          },
                        ]}
                      >
                        <Text variant="caption" weight="semibold" color={theme.colors.gray[700]}>
                          {fee.invoiceNumber}
                        </Text>
                        {isInvoice ? (
                          <View style={styles.metricsGrid}>
                            <View style={styles.metricCell}>
                              <Text variant="caption" color={theme.colors.gray[500]}>Period</Text>
                              <Text variant="caption" weight="semibold">
                                {MONTH_NAMES[(fee.month || 1) - 1] ?? ''} {fee.year}
                              </Text>
                            </View>
                            <View style={styles.metricCell}>
                              <Text variant="caption" color={theme.colors.gray[500]}>Remarks</Text>
                              <Text variant="caption" weight="semibold">{fee.remarks || '-'}</Text>
                            </View>
                          </View>
                        ) : (
                          <View style={styles.metricsGrid}>
                            <View style={styles.metricCell}>
                              <Text variant="caption" color={theme.colors.gray[500]}>Mode</Text>
                              <Text variant="caption" weight="semibold">{fee.paymentMode || '-'}</Text>
                            </View>
                            <View style={styles.metricCell}>
                              <Text variant="caption" color={theme.colors.gray[500]}>Reference</Text>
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
                              leftIcon={<Edit2 size={14} color={theme.colors.gray[700]} />}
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
        <View style={{ gap: 14 }}>
          <View style={[styles.txToggle, { backgroundColor: theme.colors.gray[100] }]}>
            <Pressable
              disabled={isEditing}
              onPress={() => setTxType('INVOICE')}
              style={[styles.txToggleBtn, txType === 'INVOICE' && styles.txToggleBtnActive]}
            >
              <Text
                variant="bodySmall"
                weight="bold"
                color={txType === 'INVOICE' ? theme.colors.gray[900] : theme.colors.gray[500]}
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
                color={txType === 'PAYMENT' ? theme.colors.gray[900] : theme.colors.gray[500]}
              >
                {isEditing && txType === 'PAYMENT' ? 'Edit Payment' : 'Record Payment'}
              </Text>
            </Pressable>
          </View>

          {txType === 'INVOICE' ? (
            <View style={{ gap: 12 }}>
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
              />

              <View style={styles.periodInputsRow}>
                <View style={{ flex: 1 }}>
                  <Select
                    label="Billing Month"
                    value={invMonth}
                    options={MONTH_NAMES.map((m, idx) => ({ label: m, value: String(idx + 1) }))}
                    onChange={setInvMonth}
                  />
                </View>
                <Input
                  label="Year"
                  required
                  keyboardType="numeric"
                  value={invYear}
                  onChangeText={setInvYear}
                  containerStyle={{ width: 96 }}
                />
              </View>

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
            <View style={{ gap: 12 }}>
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
    paddingBottom: 28,
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsRow: {
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderBottomWidth: 2,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  loadingWrap: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  emptyCard: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 10,
  },
  metricCell: {
    width: '47%',
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  txIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txMetaBox: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 10,
    gap: 6,
  },
  cardFooterActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  txToggle: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 10,
    gap: 4,
  },
  txToggleBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 8,
  },
  txToggleBtnActive: {
    backgroundColor: '#ffffff',
  },
  studentPreview: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  periodInputsRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-end',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
});
