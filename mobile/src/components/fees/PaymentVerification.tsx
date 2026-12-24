import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import {
  formatDateIST,
  formatINR,
  type FeePaymentItem,
} from '@schoolchakra/shared';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  Search,
  XCircle,
} from 'lucide-react-native';
import { Badge, Button, Card, ConfirmDialog, Input, Text } from '@/components/primitives';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';

export function PaymentVerification({ onVerified }: { onVerified?: () => void }) {
  const theme = useTheme();
  const [payments, setPayments] = useState<FeePaymentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  const [verifyConfirm, setVerifyConfirm] = useState<{
    payment: FeePaymentItem;
    action: 'approve' | 'reject';
  } | null>(null);
  const [verifying, setVerifying] = useState(false);

  const fetchPending = useCallback(async (pageNum: number, append: boolean) => {
    if (append) setLoadingMore(true);
    try {
      const res = await apis.fees.getPendingUpi({ page: pageNum, limit: 20 });
      const rows = res.data ?? [];
      setPayments((prev) => (append ? [...prev, ...rows] : rows));
      setHasMore(pageNum < (res.pagination?.totalPages ?? 1));
      setPage(pageNum);
    } catch {
      triggerToast('Failed to load pending payments', 'error');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await apis.fees.getPendingUpi({ page: 1, limit: 20 });
        if (!active) return;
        setPayments(res.data ?? []);
        setHasMore(1 < (res.pagination?.totalPages ?? 1));
      } catch {
        if (active) triggerToast('Failed to load pending payments', 'error');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return payments;
    return payments.filter(
      (p) =>
        p.invoice?.student?.name?.toLowerCase().includes(q) ||
        p.invoice?.student?.erpId?.toLowerCase().includes(q) ||
        p.utr?.toLowerCase().includes(q)
    );
  }, [payments, search]);

  const handleConfirmVerify = async () => {
    if (!verifyConfirm) return;
    setVerifying(true);
    try {
      await apis.fees.verifyUpi(verifyConfirm.payment.id, verifyConfirm.action);
      triggerToast(
        `Payment ${verifyConfirm.action === 'approve' ? 'approved' : 'rejected'} successfully`,
        'success'
      );
      setVerifyConfirm(null);
      await fetchPending(1, false);
      onVerified?.();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to verify payment';
      triggerToast(msg, 'error');
    } finally {
      setVerifying(false);
    }
  };

  if (loading && page === 1) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={theme.colors.emerald[600]} />
      </View>
    );
  }

  return (
    <View style={{ gap: 14 }}>
      <Card padding={3}>
        <Input
          placeholder="Search student, ERP ID, or UTR..."
          value={search}
          onChangeText={setSearch}
          leftIcon={<Search size={16} color={theme.colors.gray[400]} />}
        />
        <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 8 }}>
          {payments.length} pending verification{payments.length === 1 ? '' : 's'}
        </Text>
      </Card>

      {filteredPayments.length === 0 ? (
        <Card style={styles.emptyCard}>
          <FileText size={32} color={theme.colors.gray[300]} />
          <Text variant="bodySmall" color={theme.colors.gray[500]} style={{ marginTop: 10 }}>
            No pending payments found.
          </Text>
        </Card>
      ) : (
        <View style={{ gap: 12 }}>
          {filteredPayments.map((p) => (
            <Card key={p.id} padding={4}>
              <View style={[styles.cardTop, { borderBottomColor: theme.colors.gray[100] }]}>
                <View style={{ flex: 1 }}>
                  <Text variant="body" weight="bold">
                    {p.invoice?.student?.name || 'Student'}
                  </Text>
                  <Text variant="caption" color={theme.colors.gray[500]}>
                    ID: {p.invoice?.student?.erpId || '—'}
                  </Text>
                </View>
                <Text variant="h3" color={theme.colors.emerald[600]}>
                  {formatINR(p.amount, { fromPaise: true, decimals: 2 })}
                </Text>
              </View>

              <View
                style={[
                  styles.metaBox,
                  { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] },
                ]}
              >
                <View style={styles.metaRow}>
                  <Text variant="caption" color={theme.colors.gray[500]}>Invoice</Text>
                  <Text variant="caption" weight="semibold">{p.invoice?.invoiceNumber || '—'}</Text>
                </View>

                <View style={styles.metaRow}>
                  <Text variant="caption" color={theme.colors.gray[500]}>UTR Number</Text>
                  <Badge label={p.utr || '—'} variant="neutral" />
                </View>

                <View style={styles.metaRow}>
                  <Text variant="caption" color={theme.colors.gray[500]}>Submitted</Text>
                  <Text variant="caption" color={theme.colors.gray[600]}>
                    {formatDateIST(p.createdAt || p.paidAt, 'datetime')}
                  </Text>
                </View>

                <View style={styles.metaRow}>
                  <Text variant="caption" color={theme.colors.gray[500]}>Screenshot</Text>
                  {p.screenshotUrl ? (
                    <Pressable
                      onPress={() => void Linking.openURL(p.screenshotUrl!)}
                      style={[styles.screenshotLink, { backgroundColor: theme.blue[50] }]}
                    >
                      <ExternalLink size={12} color={theme.blue[600]} />
                      <Text variant="caption" weight="bold" color={theme.blue[600]} style={{ marginLeft: 4 }}>
                        Open Image
                      </Text>
                    </Pressable>
                  ) : (
                    <Text variant="caption" color={theme.colors.gray[400]}>Not provided</Text>
                  )}
                </View>
              </View>

              <View style={styles.actionsRow}>
                <Button
                  title="Reject"
                  size="sm"
                  variant="danger"
                  leftIcon={<XCircle size={15} color={theme.colors.white} />}
                  onPress={() => setVerifyConfirm({ payment: p, action: 'reject' })}
                  style={{ flex: 1 }}
                />
                <Button
                  title="Approve"
                  size="sm"
                  leftIcon={<CheckCircle2 size={15} color={theme.colors.white} />}
                  onPress={() => setVerifyConfirm({ payment: p, action: 'approve' })}
                  style={{ flex: 1, backgroundColor: theme.colors.emerald[600] }}
                />
              </View>
            </Card>
          ))}

          {hasMore ? (
            <Button
              title={loadingMore ? 'Loading...' : 'Load More'}
              variant="secondary"
              size="sm"
              loading={loadingMore}
              disabled={loadingMore}
              onPress={() => fetchPending(page + 1, true)}
              fullWidth
            />
          ) : null}
        </View>
      )}

      <ConfirmDialog
        isOpen={Boolean(verifyConfirm)}
        title={`${verifyConfirm?.action === 'approve' ? 'Approve' : 'Reject'} Payment`}
        message={
          verifyConfirm
            ? `Are you sure you want to ${verifyConfirm.action} this payment of ${formatINR(verifyConfirm.payment.amount, { fromPaise: true, decimals: 2 })} from ${verifyConfirm.payment.invoice?.student?.name || 'student'}?`
            : ''
        }
        confirmText={`Yes, ${verifyConfirm?.action ?? ''}`}
        variant={verifyConfirm?.action === 'reject' ? 'danger' : 'primary'}
        isLoading={verifying}
        onConfirm={handleConfirmVerify}
        onCancel={() => setVerifyConfirm(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  loadingWrap: {
    paddingVertical: 40,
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
  metaBox: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
    marginTop: 12,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  screenshotLink: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
});
