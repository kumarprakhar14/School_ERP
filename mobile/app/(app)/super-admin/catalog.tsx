import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import type { SubscriptionPlanItem } from '@schoolchakra/shared';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Package,
  XCircle,
} from 'lucide-react-native';
import { Badge, Card, Text } from '@/components/primitives';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { CardGridSkeleton } from '@/components/ui/Skeleton';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, screenLayout, spacing } from '@/theme/tokens';

export default function SubscriptionCatalogScreen() {
  const theme = useTheme();
  const [plans, setPlans] = useState<SubscriptionPlanItem[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const loadCatalog = useCallback(async () => {
    try {
      const data = await apis.plans.list();
      setPlans(data ?? []);
      setExpandedId((prev) => prev ?? data?.[0]?.id ?? null);
      setLoadError(false);
    } catch {
      setLoadError(true);
      triggerToast('Failed to load subscription catalog', 'error');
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
        if (!active) return;
        setPlans(data ?? []);
        setExpandedId((prev) => prev ?? data?.[0]?.id ?? null);
        setLoadError(false);
      } catch {
        if (active) {
          setLoadError(true);
          triggerToast('Failed to load subscription catalog', 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void loadCatalog();
          }}
          colors={[theme.blue[600]]}
        />
      }
    >
      <PageHeader
        title="Product Catalog"
        subtitle="Comprehensive view of subscription plans, feature entitlements, and pricing tiers."
      />

      {loading ? (
        <CardGridSkeleton count={3} />
      ) : loadError ? (
        <EmptyState
          icon={AlertCircle}
          variant="error"
          title="Couldn't load the subscription catalog"
          description="Check your connection and try again."
          onRetry={() => void loadCatalog()}
        />
      ) : plans.length === 0 ? (
        <EmptyState
          icon={Package}
          variant="first-use"
          title="No subscription plans exist"
          description="Create subscription plans to publish catalog pricing tiers."
        />
      ) : (
        <View style={{ gap: theme.spacing[3] }}>
          {plans.map((plan) => {
            const expanded = expandedId === plan.id;
            return (
              <Card key={plan.id} style={{ padding: 0, overflow: 'hidden' }}>
                <Pressable
                  onPress={() => setExpandedId(expanded ? null : plan.id)}
                  style={[
                    styles.planHeader,
                    {
                      backgroundColor: expanded ? theme.colors.indigo[50] : theme.semantic.surface,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.pkgIcon,
                      {
                        backgroundColor:
                          plan.isActive === false
                            ? theme.semantic.surfaceMuted
                            : theme.colors.emerald[100],
                      },
                    ]}
                  >
                    <Package
                      size={20}
                      color={
                        plan.isActive === false
                          ? theme.semantic.textMuted
                          : theme.colors.emerald[700]
                      }
                    />
                  </View>

                  <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
                    <View style={styles.titleRow}>
                      <Text variant="h4">{plan.name}</Text>
                      {plan.isActive === false ? <Badge label="Inactive" variant="neutral" /> : null}
                    </View>
                    {plan.description ? (
                      <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[0.5] }}>
                        {plan.description}
                      </Text>
                    ) : null}
                  </View>

                  {expanded ? (
                    <ChevronDown size={18} color={theme.semantic.textSubtle} />
                  ) : (
                    <ChevronRight size={18} color={theme.semantic.textSubtle} />
                  )}
                </Pressable>

                {expanded ? (
                  <View style={[styles.expandedBody, { borderTopColor: theme.semantic.borderSubtle }]}>
                    {/* Pricing */}
                    <View style={{ gap: theme.spacing[2] }}>
                      <Text variant="label" color={theme.colors.indigo[600]}>
                        PRICING TIERS
                      </Text>
                      {plan.pricing && plan.pricing.length > 0 ? (
                        plan.pricing.map((p) => (
                          <View
                            key={p.id}
                            style={[styles.tierRow, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}
                          >
                            <View>
                              <Text variant="bodySmall" weight="bold">
                                {p.interval}
                              </Text>
                              <Text variant="caption" color={theme.semantic.textMuted}>
                                {p.isActive ? 'Active Plan' : 'Legacy Pricing'}
                              </Text>
                            </View>
                            <Text variant="h4" color={theme.colors.indigo[600]}>
                              {p.currency} {p.price}
                            </Text>
                          </View>
                        ))
                      ) : (
                        <Text variant="caption" color={theme.semantic.textMuted}>
                          No pricing configured for this plan.
                        </Text>
                      )}
                    </View>

                    {/* Features */}
                    <View style={{ gap: theme.spacing[2] }}>
                      <Text variant="label" color={theme.colors.indigo[600]}>
                        FEATURE ENTITLEMENTS
                      </Text>
                      {plan.features && plan.features.length > 0 ? (
                        plan.features.map((pf) => (
                          <View
                            key={pf.id}
                            style={[styles.featRow, { borderColor: theme.semantic.border }]}
                          >
                            <View style={styles.titleRow}>
                              {pf.isEnabled ? (
                                <CheckCircle2 size={16} color={theme.colors.emerald[600]} />
                              ) : (
                                <XCircle size={16} color={theme.colors.red[500]} />
                              )}
                              <Text
                                variant="bodySmall"
                                color={pf.isEnabled ? theme.semantic.textPrimary : theme.semantic.textSubtle}
                                style={{
                                  textDecorationLine: pf.isEnabled ? 'none' : 'line-through',
                                }}
                              >
                                {pf.feature?.name || 'Unknown Feature'}
                              </Text>
                            </View>
                            {pf.limitValue !== null && pf.limitValue !== undefined ? (
                              <Badge
                                label={`${pf.limitValue} ${pf.limitUnit || ''}`.trim()}
                                variant="brand"
                              />
                            ) : null}
                          </View>
                        ))
                      ) : (
                        <View
                          style={[
                            styles.warnBox,
                            { backgroundColor: theme.colors.amber[50], borderColor: theme.colors.amber[200] },
                          ]}
                        >
                          <AlertCircle size={16} color={theme.colors.amber[700]} />
                          <Text variant="caption" color={theme.colors.amber[800]} style={{ flex: 1 }}>
                            No features explicitly mapped. Schools default to false for all features.
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                ) : null}
              </Card>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    ...screenLayout.scrollContent,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    flexWrap: 'wrap',
  },
  center: {
    paddingVertical: spacing[12],
    alignItems: 'center',
  },
  planHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing[4],
  },
  pkgIcon: {
    width: spacing[10],
    height: spacing[10],
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandedBody: {
    borderTopWidth: 1,
    padding: spacing[4],
    gap: spacing[4],
  },
  tierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing[2.5],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  featRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing[2.5],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  warnBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    padding: spacing[2.5],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
});
