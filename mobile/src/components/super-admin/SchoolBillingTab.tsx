import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import {
  type BillingOrderItem,
  type SubscriptionPlanItem,
} from '@schoolchakra/shared';
import { CreditCard, PlayCircle } from 'lucide-react-native';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Modal,
  Select,
  Text,
} from '@/components/primitives';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, spacing } from '@/theme/tokens';

function statusBadgeVariant(status: string): 'success' | 'danger' | 'brand' | 'neutral' {
  switch (status) {
    case 'PAID':
      return 'success';
    case 'FAILED':
      return 'danger';
    case 'AWAITING_PAYMENT':
      return 'brand';
    default:
      return 'neutral';
  }
}

export function SchoolBillingTab({ schoolId }: { schoolId: string }) {
  const theme = useTheme();
  const [orders, setOrders] = useState<BillingOrderItem[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [planPricingId, setPlanPricingId] = useState('');
  const [purpose, setPurpose] = useState('SUBSCRIPTION_PURCHASE');
  const [simulateOrderId, setSimulateOrderId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(
    async (pageNum: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else if (pageNum === 1) setLoading(true);
      try {
        const [ordersRes, plansRes] = await Promise.all([
          apis.billing.listSchoolOrders(schoolId, { page: pageNum, limit: 10 }),
          pageNum === 1 ? apis.plans.list() : Promise.resolve(null),
        ]);
        setOrders((prev) =>
          append ? [...prev, ...(ordersRes.data ?? [])] : (ordersRes.data ?? [])
        );
        setPage(pageNum);
        setTotalPages(ordersRes.pagination?.totalPages ?? 1);
        if (plansRes) setPlans(plansRes);
      } catch {
        triggerToast('Failed to load billing data', 'error');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [schoolId]
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [ordersRes, plansRes] = await Promise.all([
          apis.billing.listSchoolOrders(schoolId, { page: 1, limit: 10 }),
          apis.plans.list(),
        ]);
        if (!active) return;
        setOrders(ordersRes.data ?? []);
        setPage(1);
        setTotalPages(ordersRes.pagination?.totalPages ?? 1);
        setPlans(plansRes ?? []);
      } catch {
        if (active) triggerToast('Failed to load billing data', 'error');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [schoolId]);

  const handleCreateOrder = async () => {
    if (!planPricingId) {
      triggerToast('Select a plan & pricing tier', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apis.billing.createOrder({ schoolId, planPricingId, purpose });
      triggerToast('Payment order created successfully', 'success');
      setCreateOpen(false);
      setPlanPricingId('');
      await loadData(1, false);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to create order';
      triggerToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimulateSuccess = async () => {
    if (!simulateOrderId) return;
    setSubmitting(true);
    try {
      await apis.billing.simulatePayment(simulateOrderId, 'SUCCESS');
      triggerToast('Payment simulation success recorded', 'success');
      setSimulateOrderId(null);
      await loadData(1, false);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to simulate payment';
      triggerToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.blue[600]} />
      </View>
    );
  }

  const pricingOptions = plans.flatMap((p) =>
    (p.pricing ?? []).map((pr) => ({
      label: `${p.name} - ${pr.interval} (${pr.currency} ${pr.price})`,
      value: pr.id,
    }))
  );

  return (
    <View style={{ gap: theme.spacing[3.5] }}>
      <Card>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <View style={styles.titleRow}>
              <CreditCard size={18} color={theme.colors.indigo[600]} />
              <Text variant="h4">Payment Orders</Text>
            </View>
            <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[0.5] }}>
              Lifecycle of purchase intent for this school.
            </Text>
          </View>
          <Button
            title="Create Test Order"
            size="sm"
            onPress={() => setCreateOpen(true)}
          />
        </View>

        {orders.length === 0 ? (
          <Text variant="bodySmall" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[3.5] }}>
            No payment orders found for this school.
          </Text>
        ) : (
          <View style={{ marginTop: theme.spacing[3.5], gap: theme.spacing[2.5] }}>
            {orders.map((o) => {
              const numericAmount = Number.parseFloat(String(o.amount || 0)) || 0;
              return (
                <View
                  key={o.id}
                  style={[styles.orderRow, { borderColor: theme.semantic.borderSubtle }]}
                >
                  <View style={styles.headerRow}>
                    <View style={{ flex: 1 }}>
                      <Text variant="caption" weight="bold" numberOfLines={1}>
                        {o.id}
                      </Text>
                      <Text variant="caption" color={theme.semantic.textMuted}>
                        {o.provider || 'No Provider'} · {o.planPricing?.plan?.name || 'Plan'}
                      </Text>
                    </View>
                    <Badge label={o.status} variant={statusBadgeVariant(o.status)} />
                  </View>

                  <View style={[styles.footerRow, { borderTopColor: theme.semantic.borderSubtle }]}>
                    <View>
                      <Text variant="bodySmall" weight="bold">
                        {o.currency} {numericAmount.toFixed(2)}
                      </Text>
                      <Text variant="caption" color={theme.semantic.textMuted}>
                        {o.purpose.replace(/_/g, ' ')}
                      </Text>
                    </View>
                    {o.status === 'AWAITING_PAYMENT' ? (
                      <Button
                        title="Simulate"
                        size="sm"
                        variant="secondary"
                        leftIcon={<PlayCircle size={14} color={theme.colors.indigo[600]} />}
                        onPress={() => setSimulateOrderId(o.id)}
                      />
                    ) : null}
                  </View>
                </View>
              );
            })}

            {page < totalPages ? (
              <Button
                title={loadingMore ? 'Loading...' : 'Load More Orders'}
                variant="secondary"
                loading={loadingMore}
                onPress={() => void loadData(page + 1, true)}
              />
            ) : null}
          </View>
        )}
      </Card>

      <Modal
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Payment Order"
        maxWidth={420}
      >
        <View style={{ gap: theme.spacing[3] }}>
          <View style={[styles.infoBanner, { backgroundColor: theme.blue[50], borderColor: theme.blue[200] }]}>
            <Text variant="caption" color={theme.blue[800]}>
              Generates a test intent in AWAITING_PAYMENT status so you can simulate the webhook in the next step.
            </Text>
          </View>

          <Select
            label="Select Plan & Pricing"
            placeholder="-- Choose Plan --"
            value={planPricingId}
            options={pricingOptions}
            onChange={setPlanPricingId}
          />

          <Select
            label="Purpose"
            value={purpose}
            options={[
              { label: 'Initial Purchase', value: 'SUBSCRIPTION_PURCHASE' },
              { label: 'Renewal', value: 'SUBSCRIPTION_RENEWAL' },
              { label: 'Upgrade', value: 'SUBSCRIPTION_UPGRADE' },
            ]}
            onChange={setPurpose}
          />

          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={() => setCreateOpen(false)}
              style={{ flex: 1 }}
            />
            <Button
              title={submitting ? 'Creating...' : 'Create Order'}
              loading={submitting}
              onPress={handleCreateOrder}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(simulateOrderId)}
        title="Simulate Payment Webhook"
        message="Simulate payment gateway success callback? This immediately activates the subscription."
        confirmText="Simulate SUCCESS"
        cancelText="Cancel"
        variant="primary"
        isLoading={submitting}
        onConfirm={handleSimulateSuccess}
        onCancel={() => setSimulateOrderId(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    paddingVertical: spacing[10],
    alignItems: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2.5],
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  orderRow: {
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing[3],
    gap: spacing[2.5],
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: spacing[2.5],
  },
  infoBanner: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing[2.5],
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing[2.5],
    marginTop: spacing[1],
  },
});
