import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';

export default function SubscriptionCatalogScreen() {
  const theme = useTheme();
  const [plans, setPlans] = useState<SubscriptionPlanItem[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadCatalog = useCallback(async () => {
    try {
      const data = await apis.plans.list();
      setPlans(data ?? []);
      setExpandedId((prev) => prev ?? data?.[0]?.id ?? null);
    } catch {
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
      } catch {
        if (active) triggerToast('Failed to load subscription catalog', 'error');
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
      <View>
        <View style={styles.titleRow}>
          <Package size={22} color={theme.colors.indigo[600]} />
          <Text variant="h2">Product Catalog</Text>
        </View>
        <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 4 }}>
          Comprehensive view of subscription plans, feature entitlements, and pricing tiers
        </Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.blue[600]} />
        </View>
      ) : plans.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 32 }}>
          <Text variant="bodySmall" color={theme.colors.gray[500]}>
            No subscription plans exist.
          </Text>
        </Card>
      ) : (
        <View style={{ gap: 12 }}>
          {plans.map((plan) => {
            const expanded = expandedId === plan.id;
            return (
              <Card key={plan.id} style={{ padding: 0, overflow: 'hidden' }}>
                <Pressable
                  onPress={() => setExpandedId(expanded ? null : plan.id)}
                  style={[
                    styles.planHeader,
                    {
                      backgroundColor: expanded ? theme.colors.indigo[50] : theme.colors.white,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.pkgIcon,
                      {
                        backgroundColor:
                          plan.isActive === false
                            ? theme.colors.gray[100]
                            : theme.colors.emerald[100],
                      },
                    ]}
                  >
                    <Package
                      size={20}
                      color={
                        plan.isActive === false
                          ? theme.colors.gray[500]
                          : theme.colors.emerald[700]
                      }
                    />
                  </View>

                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <View style={styles.titleRow}>
                      <Text variant="h4">{plan.name}</Text>
                      {plan.isActive === false ? <Badge label="Inactive" variant="neutral" /> : null}
                    </View>
                    {plan.description ? (
                      <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 2 }}>
                        {plan.description}
                      </Text>
                    ) : null}
                  </View>

                  {expanded ? (
                    <ChevronDown size={18} color={theme.colors.gray[400]} />
                  ) : (
                    <ChevronRight size={18} color={theme.colors.gray[400]} />
                  )}
                </Pressable>

                {expanded ? (
                  <View style={[styles.expandedBody, { borderTopColor: theme.colors.gray[100] }]}>
                    {/* Pricing */}
                    <View style={{ gap: 8 }}>
                      <Text variant="label" color={theme.colors.indigo[600]}>
                        PRICING TIERS
                      </Text>
                      {plan.pricing && plan.pricing.length > 0 ? (
                        plan.pricing.map((p) => (
                          <View
                            key={p.id}
                            style={[styles.tierRow, { backgroundColor: theme.colors.gray[50], borderColor: theme.colors.gray[100] }]}
                          >
                            <View>
                              <Text variant="bodySmall" weight="bold">
                                {p.interval}
                              </Text>
                              <Text variant="caption" color={theme.colors.gray[500]}>
                                {p.isActive ? 'Active Plan' : 'Legacy Pricing'}
                              </Text>
                            </View>
                            <Text variant="h4" color={theme.colors.indigo[600]}>
                              {p.currency} {p.price}
                            </Text>
                          </View>
                        ))
                      ) : (
                        <Text variant="caption" color={theme.colors.gray[500]}>
                          No pricing configured for this plan.
                        </Text>
                      )}
                    </View>

                    {/* Features */}
                    <View style={{ gap: 8 }}>
                      <Text variant="label" color={theme.colors.indigo[600]}>
                        FEATURE ENTITLEMENTS
                      </Text>
                      {plan.features && plan.features.length > 0 ? (
                        plan.features.map((pf) => (
                          <View
                            key={pf.id}
                            style={[styles.featRow, { borderColor: theme.colors.gray[100] }]}
                          >
                            <View style={styles.titleRow}>
                              {pf.isEnabled ? (
                                <CheckCircle2 size={16} color={theme.colors.emerald[600]} />
                              ) : (
                                <XCircle size={16} color={theme.colors.red[500]} />
                              )}
                              <Text
                                variant="bodySmall"
                                color={pf.isEnabled ? theme.colors.gray[900] : theme.colors.gray[400]}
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
    padding: 16,
    paddingBottom: 32,
    gap: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  center: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  planHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  pkgIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandedBody: {
    borderTopWidth: 1,
    padding: 16,
    gap: 16,
  },
  tierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  featRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  warnBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
});
