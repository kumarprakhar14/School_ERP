import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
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
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  Search,
  XCircle,
} from 'lucide-react-native';
import { Badge, Button, Card, ConfirmDialog, Input, Text } from '@/components/primitives';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, spacing } from '@/theme/tokens';

export function PaymentVerification({ onVerified }: { onVerified?: () => void }) {
  const theme = useTheme();
  const [payments, setPayments] = useState<FeePaymentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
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
      setLoadError(false);
    } catch {
      setLoadError(true);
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
        setLoadError(false);
      } catch {
        if (active) {
          setLoadError(true);
          triggerToast('Failed to load pending payments', 'error');
        }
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
    return <TableSkeleton rows={5} columns={4} />;
  }

  return (
    <View style={{ gap: theme.spacing[3.5] }}>
      <Card padding={3}>
        <Input
          placeholder="Search student, ERP ID, or UTR..."
          value={search}
          onChangeText={setSearch}
          leftIcon={<Search size={16} color={theme.semantic.textSubtle} />}
        />
        <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[2] }}>
          {payments.length} pending verification{payments.length === 1 ? '' : 's'}
        </Text>
      </Card>

      {loadError ? (
        <EmptyState
          icon={AlertCircle}
          variant="error"
          title="Couldn't load pending payments"
          description="Check your connection and try again."
          onRetry={() => void fetchPending(1, false)}
        />
      ) : filteredPayments.length === 0 ? (
        search.trim() ? (
          <EmptyState
            icon={Search}
            variant="no-results"
            title="No matching payments"
            description="No pending UPI payments match your search."
            action={
              <Button
                title="Clear search"
                size="sm"
                variant="secondary"
                onPress={() => setSearch('')}
              />
            }
          />
        ) : (
          <EmptyState
            icon={FileText}
            variant="cleared"
            title="No pending verifications"
            description="Submitted UPI payment proofs waiting for review will appear here."
          />
        )
      ) : (
        <View style={{ gap: theme.spacing[3] }}>
          {filteredPayments.map((p) => (
            <Card key={p.id} padding={4}>
              <View style={[styles.cardTop, { borderBottomColor: theme.semantic.borderSubtle }]}>
                <View style={{ flex: 1 }}>
                  <Text variant="body" weight="bold">
                    {p.invoice?.student?.name || 'Student'}
                  </Text>
                  <Text variant="caption" color={theme.semantic.textMuted}>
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
                  { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border },
                ]}
              >
                <View style={styles.metaRow}>
                  <Text variant="caption" color={theme.semantic.textMuted}>Invoice</Text>
                  <Text variant="caption" weight="semibold">{p.invoice?.invoiceNumber || '—'}</Text>
                </View>

                <View style={styles.metaRow}>
                  <Text variant="caption" color={theme.semantic.textMuted}>UTR Number</Text>
                  <Badge label={p.utr || '—'} variant="neutral" />
                </View>

                <View style={styles.metaRow}>
                  <Text variant="caption" color={theme.semantic.textMuted}>Submitted</Text>
                  <Text variant="caption" color={theme.semantic.textSecondary}>
                    {formatDateIST(p.createdAt || p.paidAt, 'datetime')}
                  </Text>
                </View>

                <View style={styles.metaRow}>
                  <Text variant="caption" color={theme.semantic.textMuted}>Screenshot</Text>
                  {p.screenshotUrl ? (
                    <Pressable
                      onPress={() => void Linking.openURL(p.screenshotUrl!)}
                      style={[styles.screenshotLink, { backgroundColor: theme.blue[50] }]}
                    >
                      <ExternalLink size={12} color={theme.blue[600]} />
                      <Text variant="caption" weight="bold" color={theme.blue[600]} style={{ marginLeft: theme.spacing[1] }}>
                        Open Image
                      </Text>
                    </Pressable>
                  ) : (
                    <Text variant="caption" color={theme.semantic.textSubtle}>Not provided</Text>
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
    paddingVertical: spacing[10],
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
  metaBox: {
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing[2],
    marginTop: spacing[3],
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  screenshotLink: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1],
    borderRadius: radii.sm,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing[2.5],
    marginTop: spacing[3],
  },
});
