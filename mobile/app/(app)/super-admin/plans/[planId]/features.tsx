import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type {
  FeatureItem,
  PlanFeatureMappingItem,
  SubscriptionPlanItem,
} from '@schoolchakra/shared';
import { AlertCircle, Edit2, Plus, ShieldAlert, Trash2 } from 'lucide-react-native';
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
import { FoldToggle } from '@/components/ui/FoldToggle';
import { PageHeader } from '@/components/ui/PageHeader';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, screenLayout, spacing } from '@/theme/tokens';

const PLAN_FEATURE_FOLD_COUNT = 8;

export default function PlanFeaturesScreen() {
  const { planId } = useLocalSearchParams<{ planId: string }>();
  const theme = useTheme();

  const [plan, setPlan] = useState<SubscriptionPlanItem | null>(null);
  const [planFeatures, setPlanFeatures] = useState<PlanFeatureMappingItem[]>([]);
  const [allFeatures, setAllFeatures] = useState<FeatureItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isPlanFeaturesExpanded, setIsPlanFeaturesExpanded] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [featureId, setFeatureId] = useState('');
  const [isEnabled, setIsEnabled] = useState(true);
  const [limitValue, setLimitValue] = useState('');
  const [limitUnit, setLimitUnit] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<PlanFeatureMappingItem | null>(null);

  const fetchData = useCallback(async () => {
    if (!planId) return;
    try {
      const [plansRes, featuresRes, pfRes] = await Promise.all([
        apis.plans.list(),
        apis.features.list(),
        apis.planFeatures.listForPlan(planId),
      ]);
      const found = (plansRes ?? []).find((p) => p.id === planId) ?? null;
      setPlan(found);
      setAllFeatures(featuresRes ?? []);
      setPlanFeatures(pfRes ?? []);
      setLoadError(false);
    } catch {
      setLoadError(true);
      triggerToast('Failed to load plan features', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [planId]);

  useEffect(() => {
    if (!planId) return;
    let active = true;
    void (async () => {
      try {
        const [plansRes, featuresRes, pfRes] = await Promise.all([
          apis.plans.list(),
          apis.features.list(),
          apis.planFeatures.listForPlan(planId),
        ]);
        if (!active) return;
        setPlan((plansRes ?? []).find((p) => p.id === planId) ?? null);
        setAllFeatures(featuresRes ?? []);
        setPlanFeatures(pfRes ?? []);
        setLoadError(false);
      } catch {
        if (active) {
          setLoadError(true);
          triggerToast('Failed to load plan features', 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [planId]);

  const openModal = (pf?: PlanFeatureMappingItem) => {
    if (pf) {
      setFeatureId(pf.featureId);
      setIsEnabled(pf.isEnabled);
      setLimitValue(pf.limitValue !== null && pf.limitValue !== undefined ? String(pf.limitValue) : '');
      setLimitUnit(pf.limitUnit || '');
    } else {
      setFeatureId('');
      setIsEnabled(true);
      setLimitValue('');
      setLimitUnit('');
    }
    setModalOpen(true);
  };

  const handleSaveMapping = async () => {
    if (!planId || !featureId) {
      triggerToast('Please select a feature', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const existing = planFeatures.find((pf) => pf.featureId === featureId);
      const payload = {
        planId,
        featureId,
        isEnabled,
        limitValue: limitValue.trim() !== '' ? Number(limitValue) : null,
        limitUnit: limitUnit.trim() || null,
      };
      if (existing) {
        await apis.planFeatures.update(existing.id, payload);
        triggerToast('Feature mapping updated', 'success');
      } else {
        await apis.planFeatures.create(payload);
        triggerToast('Feature mapped to plan', 'success');
      }
      setModalOpen(false);
      await fetchData();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to save plan feature mapping';
      triggerToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (pf: PlanFeatureMappingItem) => {
    if (pf.feature.isCore) {
      triggerToast('Core features cannot be disabled', 'error');
      return;
    }
    try {
      await apis.planFeatures.update(pf.id, {
        ...pf,
        isEnabled: !pf.isEnabled,
      });
      triggerToast(pf.isEnabled ? 'Feature disabled' : 'Feature enabled', 'success');
      await fetchData();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to toggle feature';
      triggerToast(msg, 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await apis.planFeatures.remove(deleteTarget.id);
      triggerToast('Feature removed from plan', 'success');
      setDeleteTarget(null);
      await fetchData();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to remove feature';
      triggerToast(msg, 'error');
      setDeleteTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <TableSkeleton rows={5} columns={3} />
      </View>
    );
  }

  if (!plan) {
    return (
      <View style={styles.container}>
        {loadError ? (
          <EmptyState
            icon={AlertCircle}
            variant="error"
            title="Couldn't load plan features"
            description="Check your connection and try again."
            onRetry={() => void fetchData()}
          />
        ) : (
          <Card>
            <Text variant="body" color={theme.colors.red[600]}>
              Plan not found.
            </Text>
            <Button
              title="Back to Plans"
              variant="secondary"
              onPress={() => router.back()}
              style={{ marginTop: theme.spacing[3] }}
            />
          </Card>
        )}
      </View>
    );
  }

  const editingExisting = Boolean(featureId && planFeatures.some((pf) => pf.featureId === featureId));
  const selectableFeatures = editingExisting
    ? allFeatures.filter((f) => f.id === featureId)
    : allFeatures.filter((f) => !planFeatures.some((pf) => pf.featureId === f.id));

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void fetchData();
            }}
            colors={[theme.blue[600]]}
          />
        }
      >
        <PageHeader
          backTo="/super-admin/plans"
          backLabel="Back to Plans"
          title={`${plan.name} Features`}
          subtitle="Configure limits and toggle features for this plan."
          badge={plan.badge ? <Badge label={plan.badge} variant="brand" /> : undefined}
          actions={
            <Button
              title="Map Feature"
              size="sm"
              leftIcon={<Plus size={16} color={theme.colors.white} />}
              onPress={() => openModal()}
            />
          }
        />

        {planFeatures.length === 0 ? (
          <EmptyState
            icon={ShieldAlert}
            variant="first-use"
            title="No features mapped yet"
            description="Tap Map Feature to assign module limits and entitlements to this plan."
          />
        ) : (
          <View>
            <View style={{ gap: theme.spacing[2.5] }}>
              {(isPlanFeaturesExpanded
                ? planFeatures
                : planFeatures.slice(0, PLAN_FEATURE_FOLD_COUNT)
              ).map((pf) => (
                <Card key={pf.id}>
                  <View style={styles.headerRow}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.titleRow}>
                        <Text variant="h4">{pf.feature.name}</Text>
                        {pf.feature.isCore ? (
                          <ShieldAlert size={15} color={theme.colors.indigo[600]} />
                        ) : null}
                      </View>
                      <Text variant="caption" color={theme.semantic.textMuted}>
                        {pf.feature.key}
                      </Text>
                    </View>

                    <Pressable
                      onPress={() => void handleToggle(pf)}
                      disabled={Boolean(pf.feature.isCore)}
                      style={{ opacity: pf.feature.isCore ? 0.7 : 1 }}
                    >
                      <Badge
                        label={pf.isEnabled ? 'Enabled' : 'Disabled'}
                        variant={pf.isEnabled ? 'success' : 'neutral'}
                      />
                    </Pressable>
                  </View>

                  <View style={[styles.footerRow, { borderTopColor: theme.semantic.borderSubtle }]}>
                    <Text variant="caption" weight="semibold" color={theme.semantic.textSecondary}>
                      {pf.limitValue !== null && pf.limitValue !== undefined
                        ? `Limit: ${pf.limitValue} ${pf.limitUnit || 'UNITS'}`
                        : 'Limit: Unlimited'}
                    </Text>
                    <View style={styles.iconActions}>
                      <Pressable
                        onPress={() => openModal(pf)}
                        style={[styles.miniBtn, { backgroundColor: theme.blue[50] }]}
                      >
                        <Edit2 size={15} color={theme.blue[600]} />
                      </Pressable>
                      <Pressable
                        onPress={() => setDeleteTarget(pf)}
                        disabled={Boolean(pf.feature.isCore)}
                        style={[
                          styles.miniBtn,
                          {
                            backgroundColor: theme.colors.red[50],
                            opacity: pf.feature.isCore ? 0.4 : 1,
                          },
                        ]}
                      >
                        <Trash2 size={15} color={theme.colors.red[600]} />
                      </Pressable>
                    </View>
                  </View>
                </Card>
              ))}
            </View>
            <FoldToggle
              isExpanded={isPlanFeaturesExpanded}
              onToggle={() => setIsPlanFeaturesExpanded((prev) => !prev)}
              totalCount={planFeatures.length}
              visibleCount={PLAN_FEATURE_FOLD_COUNT}
              noun="plan features"
            />
          </View>
        )}
      </ScrollView>

      <Modal
        visible={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Map Feature"
        maxWidth={430}
      >
        <View style={{ gap: theme.spacing[3] }}>
          <Select
            label="Select Feature"
            placeholder="-- Choose Feature --"
            disabled={editingExisting}
            value={featureId}
            options={selectableFeatures.map((f) => ({
              label: `${f.name} (${f.category})`,
              value: f.id,
            }))}
            onChange={setFeatureId}
          />

          <View style={styles.twoCol}>
            <View style={{ flex: 1 }}>
              <Input
                label="Limit Value"
                keyboardType="number-pad"
                placeholder="Unlimited if blank"
                value={limitValue}
                onChangeText={setLimitValue}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Input
                label="Limit Unit"
                autoCapitalize="characters"
                placeholder="e.g. STUDENTS"
                value={limitUnit}
                onChangeText={(t) => setLimitUnit(t.toUpperCase())}
              />
            </View>
          </View>

          <Pressable
            onPress={() => setIsEnabled((p) => !p)}
            style={[
              styles.toggleBox,
              {
                borderColor: isEnabled ? theme.blue[300] : theme.semantic.border,
                backgroundColor: isEnabled ? theme.blue[50] : theme.semantic.surfaceSubtle,
              },
            ]}
          >
            <Text variant="bodySmall" weight="semibold">
              Enabled for this plan
            </Text>
            <Badge label={isEnabled ? 'YES' : 'NO'} variant={isEnabled ? 'success' : 'neutral'} />
          </Pressable>

          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={() => setModalOpen(false)}
              style={{ flex: 1 }}
            />
            <Button
              title={submitting ? 'Saving...' : 'Save Mapping'}
              loading={submitting}
              onPress={handleSaveMapping}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Remove Feature Mapping"
        message={`Remove ${deleteTarget?.feature.name} from ${plan.name}?`}
        confirmText="Remove"
        isLoading={submitting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...screenLayout.scrollContent,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backRow: {
    flexDirection: 'row',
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
    flexWrap: 'wrap',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: spacing[2.5],
    marginTop: spacing[3],
  },
  iconActions: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  miniBtn: {
    padding: spacing[2],
    borderRadius: radii.md,
  },
  twoCol: {
    flexDirection: 'row',
    gap: spacing[2.5],
  },
  toggleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing[2.5],
    marginTop: spacing[1],
  },
});
