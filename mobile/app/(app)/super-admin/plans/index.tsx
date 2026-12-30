import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { router } from 'expo-router';
import type { SubscriptionPlanItem } from '@schoolchakra/shared';
import { AlertCircle, Edit2, Layers, Plus, Tag, Trash2, X } from 'lucide-react-native';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
  Select,
  Text,
} from '@/components/primitives';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { CardGridSkeleton } from '@/components/ui/Skeleton';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, screenLayout, spacing } from '@/theme/tokens';

export default function SubscriptionPlansScreen() {
  const theme = useTheme();
  const [plans, setPlans] = useState<SubscriptionPlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlanItem | null>(null);
  const [planName, setPlanName] = useState('');
  const [planDesc, setPlanDesc] = useState('');
  const [planBadge, setPlanBadge] = useState('');
  const [displayOrder, setDisplayOrder] = useState('0');
  const [isDefault, setIsDefault] = useState(false);
  const [isPublic, setIsPublic] = useState(true);
  const [isActive, setIsActive] = useState(true);

  const [pricingModalPlan, setPricingModalPlan] = useState<SubscriptionPlanItem | null>(null);
  const [interval, setInterval] = useState('MONTHLY');
  const [price, setPrice] = useState('0');
  const [currency, setCurrency] = useState('INR');

  const [deletePlanTarget, setDeletePlanTarget] = useState<SubscriptionPlanItem | null>(null);
  const [deletePricingTarget, setDeletePricingTarget] = useState<{
    planId: string;
    pricingId: string;
  } | null>(null);

  const loadPlans = useCallback(async () => {
    try {
      const data = await apis.plans.list();
      setPlans(data ?? []);
      setLoadError(false);
    } catch {
      setLoadError(true);
      triggerToast('Failed to load subscription plans', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const data = await apis.plans.list();
        if (active) {
          setPlans(data ?? []);
          setLoadError(false);
        }
      } catch {
        if (active) {
          setLoadError(true);
          triggerToast('Failed to load subscription plans', 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const openPlanModal = (plan?: SubscriptionPlanItem) => {
    if (plan) {
      setEditingPlan(plan);
      setPlanName(plan.name);
      setPlanDesc(plan.description || '');
      setPlanBadge(plan.badge || '');
      setDisplayOrder(String(plan.displayOrder ?? 0));
      setIsDefault(Boolean(plan.isDefault));
      setIsPublic(plan.isPublic !== false);
      setIsActive(plan.isActive !== false);
    } else {
      setEditingPlan(null);
      setPlanName('');
      setPlanDesc('');
      setPlanBadge('');
      setDisplayOrder(String(plans.length + 1));
      setIsDefault(false);
      setIsPublic(true);
      setIsActive(true);
    }
    setPlanModalOpen(true);
  };

  const handleSavePlan = async () => {
    if (!planName.trim()) {
      triggerToast('Plan name is required', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        name: planName.trim(),
        description: planDesc.trim(),
        badge: planBadge.trim(),
        isDefault,
        isPublic,
        isActive,
        displayOrder: Number.parseInt(displayOrder, 10) || 0,
      };
      if (editingPlan) {
        await apis.plans.update(editingPlan.id, payload);
        triggerToast('Plan updated', 'success');
      } else {
        await apis.plans.create(payload);
        triggerToast('Plan created', 'success');
      }
      setPlanModalOpen(false);
      await loadPlans();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to save plan';
      triggerToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddPricing = async () => {
    if (!pricingModalPlan) return;
    setSubmitting(true);
    try {
      await apis.plans.addPricing(pricingModalPlan.id, {
        interval,
        price: Number.parseFloat(price) || 0,
        currency: currency.trim().toUpperCase() || 'INR',
        isActive: true,
      });
      triggerToast('Pricing added', 'success');
      setPricingModalPlan(null);
      await loadPlans();
    } catch {
      triggerToast('Failed to add pricing', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePlan = async () => {
    if (!deletePlanTarget) return;
    setSubmitting(true);
    try {
      await apis.plans.remove(deletePlanTarget.id);
      triggerToast('Plan deleted', 'success');
      setDeletePlanTarget(null);
      await loadPlans();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to delete plan';
      triggerToast(msg, 'error');
      setDeletePlanTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePricing = async () => {
    if (!deletePricingTarget) return;
    setSubmitting(true);
    try {
      await apis.plans.deletePricing(deletePricingTarget.planId, deletePricingTarget.pricingId);
      triggerToast('Pricing deleted', 'success');
      setDeletePricingTarget(null);
      await loadPlans();
    } catch {
      triggerToast('Failed to delete pricing', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadPlans();
            }}
            colors={[theme.blue[600]]}
          />
        }
      >
        <PageHeader
          title="Subscription Plans"
          subtitle="Manage base plans and their pricing intervals."
          actions={
            <Button
              title="Create Plan"
              size="sm"
              leftIcon={<Plus size={16} color={theme.colors.white} />}
              onPress={() => openPlanModal()}
            />
          }
        />

        {loading ? (
          <CardGridSkeleton count={3} />
        ) : loadError ? (
          <EmptyState
            icon={AlertCircle}
            variant="error"
            title="Couldn't load subscription plans"
            description="Check your connection and try again."
            onRetry={() => void loadPlans()}
          />
        ) : plans.length === 0 ? (
          <EmptyState
            icon={Layers}
            variant="first-use"
            title="No subscription plans found"
            description="Create a base subscription plan to configure pricing intervals."
          />
        ) : (
          <View style={{ gap: theme.spacing[3.5] }}>
            {plans.map((plan) => (
              <Card
                key={plan.id}
                style={{
                  borderColor:
                    plan.isActive === false ? theme.colors.red[200] : theme.semantic.border,
                }}
              >
                <View style={styles.planTop}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.badgesRow}>
                      <Text variant="h3">{plan.name}</Text>
                      {plan.isDefault ? <Badge label="Default" variant="success" /> : null}
                      {plan.isPublic === false ? <Badge label="Hidden" variant="neutral" /> : null}
                      {plan.badge ? <Badge label={plan.badge} variant="brand" /> : null}
                    </View>
                    <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[1] }}>
                      {plan.description || 'No description'}
                    </Text>
                  </View>

                  <View style={styles.iconActions}>
                    <Pressable
                      onPress={() => openPlanModal(plan)}
                      style={[styles.miniBtn, { backgroundColor: theme.blue[50] }]}
                    >
                      <Edit2 size={15} color={theme.blue[600]} />
                    </Pressable>
                    <Pressable
                      onPress={() => setDeletePlanTarget(plan)}
                      style={[styles.miniBtn, { backgroundColor: theme.colors.red[50] }]}
                    >
                      <Trash2 size={15} color={theme.colors.red[600]} />
                    </Pressable>
                  </View>
                </View>

                <View
                  style={[
                    styles.pricingSection,
                    {
                      backgroundColor: theme.semantic.surfaceSubtle,
                      borderColor: theme.semantic.borderSubtle,
                    },
                  ]}
                >
                  <View style={styles.pricingHeader}>
                    <Text variant="label">Pricing Tiers</Text>
                    <Button
                      title="Add Tier"
                      size="sm"
                      variant="secondary"
                      leftIcon={<Plus size={13} color={theme.blue[600]} />}
                      onPress={() => {
                        setPricingModalPlan(plan);
                        setInterval('MONTHLY');
                        setPrice('0');
                        setCurrency('INR');
                      }}
                    />
                  </View>

                  {!plan.pricing || plan.pricing.length === 0 ? (
                    <Text variant="caption" color={theme.semantic.textSubtle}>
                      No pricing added yet
                    </Text>
                  ) : (
                    <View style={{ gap: theme.spacing[2] }}>
                      {plan.pricing.map((tier) => (
                        <View
                          key={tier.id}
                          style={[
                            styles.tierRow,
                            {
                              borderColor: theme.semantic.border,
                              backgroundColor: theme.semantic.surface,
                            },
                          ]}
                        >
                          <View style={styles.tierLeft}>
                            <Tag size={14} color={theme.semantic.textSubtle} />
                            <Text variant="bodySmall" weight="semibold">
                              {tier.interval}
                            </Text>
                          </View>
                          <View style={styles.tierRight}>
                            <Text variant="bodySmall" weight="bold">
                              {tier.currency} {tier.price}
                            </Text>
                            <Pressable
                              onPress={() =>
                                setDeletePricingTarget({ planId: plan.id, pricingId: tier.id })
                              }
                              hitSlop={8}
                            >
                              <X size={16} color={theme.colors.red[500]} />
                            </Pressable>
                          </View>
                        </View>
                      ))}
                    </View>
                  )}
                </View>

                <Button
                  title="Manage Features & Limits"
                  variant="secondary"
                  size="sm"
                  leftIcon={<Layers size={15} color={theme.blue[600]} />}
                  onPress={() =>
                    router.push(`/super-admin/plans/${plan.id}/features` as never)
                  }
                  style={{ marginTop: theme.spacing[3] }}
                  fullWidth
                />
              </Card>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Plan Modal */}
      <Modal
        visible={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
        title={editingPlan ? 'Edit Plan' : 'Create Plan'}
        maxWidth={440}
      >
        <View style={{ gap: theme.spacing[3] }}>
          <Input label="Name" required value={planName} onChangeText={setPlanName} />
          <Input
            label="Description"
            multiline
            numberOfLines={2}
            value={planDesc}
            onChangeText={setPlanDesc}
          />
          <View style={styles.twoCol}>
            <View style={{ flex: 1 }}>
              <Input
                label="Badge (Optional)"
                placeholder="e.g. Popular"
                value={planBadge}
                onChangeText={setPlanBadge}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Input
                label="Display Order"
                keyboardType="number-pad"
                value={displayOrder}
                onChangeText={setDisplayOrder}
              />
            </View>
          </View>

          <View style={styles.togglesWrap}>
            {[
              { label: 'Default Plan', val: isDefault, toggle: () => setIsDefault((p) => !p) },
              { label: 'Public', val: isPublic, toggle: () => setIsPublic((p) => !p) },
              { label: 'Active', val: isActive, toggle: () => setIsActive((p) => !p) },
            ].map((item) => (
              <Pressable
                key={item.label}
                onPress={item.toggle}
                style={[
                  styles.flagChip,
                  {
                    backgroundColor: item.val ? theme.blue[50] : theme.semantic.surfaceSubtle,
                    borderColor: item.val ? theme.blue[500] : theme.semantic.border,
                  },
                ]}
              >
                <Text
                  variant="caption"
                  weight="semibold"
                  color={item.val ? theme.blue[700] : theme.semantic.textSecondary}
                >
                  {item.label}: {item.val ? 'Yes' : 'No'}
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={() => setPlanModalOpen(false)}
              style={{ flex: 1 }}
            />
            <Button
              title={submitting ? 'Saving...' : 'Save Plan'}
              loading={submitting}
              onPress={handleSavePlan}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>

      {/* Pricing Modal */}
      <Modal
        visible={Boolean(pricingModalPlan)}
        onClose={() => setPricingModalPlan(null)}
        title={`Add Pricing to ${pricingModalPlan?.name ?? ''}`}
        maxWidth={400}
      >
        <View style={{ gap: theme.spacing[3] }}>
          <Select
            label="Interval"
            value={interval}
            options={[
              { label: 'Monthly', value: 'MONTHLY' },
              { label: 'Quarterly', value: 'QUARTERLY' },
              { label: 'Yearly', value: 'YEARLY' },
              { label: 'Once', value: 'ONCE' },
            ]}
            onChange={setInterval}
          />
          <View style={styles.twoCol}>
            <View style={{ flex: 1 }}>
              <Input
                label="Price"
                required
                keyboardType="decimal-pad"
                value={price}
                onChangeText={setPrice}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Input
                label="Currency"
                required
                autoCapitalize="characters"
                value={currency}
                onChangeText={(t) => setCurrency(t.toUpperCase())}
              />
            </View>
          </View>
          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={() => setPricingModalPlan(null)}
              style={{ flex: 1 }}
            />
            <Button
              title={submitting ? 'Saving...' : 'Save Pricing'}
              loading={submitting}
              onPress={handleAddPricing}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deletePlanTarget)}
        title="Delete Plan"
        message={`Are you sure you want to delete ${deletePlanTarget?.name}?`}
        confirmText="Delete"
        isLoading={submitting}
        onConfirm={handleDeletePlan}
        onCancel={() => setDeletePlanTarget(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(deletePricingTarget)}
        title="Delete Pricing Tier"
        message="Delete this pricing option?"
        confirmText="Delete"
        isLoading={submitting}
        onConfirm={handleDeletePricing}
        onCancel={() => setDeletePricingTarget(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...screenLayout.scrollContent,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[3],
  },
  center: {
    paddingVertical: spacing[12],
    alignItems: 'center',
  },
  planTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing[2.5],
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing[1.5],
  },
  iconActions: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  miniBtn: {
    padding: spacing[2],
    borderRadius: radii.md,
  },
  pricingSection: {
    marginTop: spacing[3.5],
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing[2.5],
  },
  pricingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[2.5],
    paddingVertical: spacing[2.5],
    borderRadius: radii.md,
    borderWidth: 1,
  },
  tierLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  tierRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
  },
  twoCol: {
    flexDirection: 'row',
    gap: spacing[2.5],
  },
  togglesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
  },
  flagChip: {
    paddingHorizontal: spacing[2.5],
    paddingVertical: spacing[2],
    borderRadius: radii.md,
    borderWidth: 1,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing[2.5],
    marginTop: spacing[1],
  },
});
