import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { formatDateIST, type BillingOrderItem } from '@schoolchakra/shared';
import { CreditCard, RefreshCw, Search } from 'lucide-react-native';
import { Badge, Button, Card, Input, Text } from '@/components/primitives';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';

function orderStatusVariant(status: string): 'success' | 'danger' | 'brand' | 'neutral' {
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

export default function BillingManagementScreen() {
  const theme = useTheme();
  const [orders, setOrders] = useState<BillingOrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadOrders = useCallback(async (pageNum: number, append: boolean) => {
    if (append) setLoadingMore(true);
    else if (pageNum === 1) setLoading(true);
    try {
      const res = await apis.billing.listAllOrders({ page: pageNum, limit: 20 });
      setOrders((prev) => (append ? [...prev, ...(res.data ?? [])] : (res.data ?? [])));
      setPage(pageNum);
      setTotalPages(res.pagination?.totalPages ?? 1);
    } catch {
      triggerToast('Failed to load billing orders', 'error');
    } finally {
      setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await apis.billing.listAllOrders({ page: 1, limit: 20 });
        if (!active) return;
        setOrders(res.data ?? []);
        setPage(1);
        setTotalPages(res.pagination?.totalPages ?? 1);
      } catch {
        if (active) triggerToast('Failed to load billing orders', 'error');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        (o.school?.name || '').toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q)
    );
  }, [orders, search]);

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void loadOrders(1, false);
          }}
          colors={[theme.blue[600]]}
        />
      }
    >
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <View style={styles.titleRow}>
            <CreditCard size={20} color={theme.colors.indigo[600]} />
            <Text variant="h2">Billing & Payments</Text>
          </View>
          <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 2 }}>
            Global overview of payment orders across all schools
          </Text>
        </View>
        <Button
          title="Refresh"
          size="sm"
          variant="secondary"
          leftIcon={<RefreshCw size={14} color={theme.colors.gray[700]} />}
          onPress={() => void loadOrders(1, false)}
        />
      </View>

      <Input
        placeholder="Search by school or order ID..."
        value={search}
        onChangeText={setSearch}
        leftIcon={<Search size={16} color={theme.colors.gray[400]} />}
      />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.blue[600]} />
        </View>
      ) : filteredOrders.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 32 }}>
          <CreditCard size={34} color={theme.colors.gray[300]} />
          <Text variant="bodySmall" color={theme.colors.gray[500]} style={{ marginTop: 10 }}>
            No billing orders found.
          </Text>
        </Card>
      ) : (
        <View style={{ gap: 10 }}>
          {filteredOrders.map((o) => {
            const numericAmount = Number.parseFloat(String(o.amount || 0)) || 0;
            return (
              <Card key={o.id}>
                <View style={styles.headerRow}>
                  <View style={{ flex: 1 }}>
                    <Text variant="h4">{o.school?.name || 'School'}</Text>
                    <Text variant="caption" color={theme.colors.gray[500]}>
                      Code: {o.school?.code || '-'} · {o.planPricing?.plan?.name || 'Unknown Plan'}
                    </Text>
                  </View>
                  <Badge label={o.status} variant={orderStatusVariant(o.status)} />
                </View>

                <View style={[styles.metaRow, { borderTopColor: theme.colors.gray[100] }]}>
                  <View>
                    <Text variant="bodySmall" weight="bold">
                      {o.currency} {numericAmount.toFixed(2)}
                    </Text>
                    <Text variant="caption" color={theme.colors.gray[500]}>
                      {o.purpose.replace(/_/g, ' ')}
                      {o.provider ? ` · ${o.provider}` : ''}
                    </Text>
                  </View>
                  <Text variant="caption" color={theme.colors.gray[500]}>
                    {formatDateIST(o.createdAt, 'datetime')}
                  </Text>
                </View>

                <Text variant="caption" color={theme.colors.gray[400]} numberOfLines={1} style={{ marginTop: 6 }}>
                  Order: {o.id}
                </Text>
              </Card>
            );
          })}

          {page < totalPages ? (
            <Button
              title={loadingMore ? 'Loading...' : 'Load More Orders'}
              variant="secondary"
              loading={loadingMore}
              onPress={() => void loadOrders(page + 1, true)}
            />
          ) : null}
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  center: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 10,
  },
});
