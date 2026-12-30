import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { formatDateIST, type BillingOrderItem } from '@schoolchakra/shared';
import { AlertCircle, CreditCard, RefreshCw, Search } from 'lucide-react-native';
import { Badge, Button, Card, Input, Text } from '@/components/primitives';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { screenLayout, spacing } from '@/theme/tokens';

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
  const [loadError, setLoadError] = useState(false);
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
      setLoadError(false);
    } catch {
      setLoadError(true);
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
        setLoadError(false);
      } catch {
        if (active) {
          setLoadError(true);
          triggerToast('Failed to load billing orders', 'error');
        }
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
      <PageHeader
        title="Billing & Payments"
        subtitle="Global overview of payment orders across all schools."
        actions={
          <Button
            title="Refresh"
            size="sm"
            variant="secondary"
            leftIcon={<RefreshCw size={14} color={theme.semantic.textSecondary} />}
            onPress={() => void loadOrders(1, false)}
          />
        }
      />

      <Input
        placeholder="Search by school or order ID..."
        value={search}
        onChangeText={setSearch}
        leftIcon={<Search size={16} color={theme.semantic.textSubtle} />}
      />

      {loading ? (
        <TableSkeleton rows={5} columns={3} />
      ) : loadError ? (
        <EmptyState
          icon={AlertCircle}
          variant="error"
          title="Couldn't load billing orders"
          description="Check your connection and try again."
          onRetry={() => void loadOrders(1, false)}
        />
      ) : filteredOrders.length === 0 ? (
        search.trim() ? (
          <EmptyState
            icon={Search}
            variant="no-results"
            title="No matching orders"
            description="No billing orders match your search."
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
            icon={CreditCard}
            title="No billing orders found"
            description="Payment orders across schools will appear here."
          />
        )
      ) : (
        <View style={{ gap: theme.spacing[2.5] }}>
          {filteredOrders.map((o) => {
            const numericAmount = Number.parseFloat(String(o.amount || 0)) || 0;
            return (
              <Card key={o.id}>
                <View style={styles.headerRow}>
                  <View style={{ flex: 1 }}>
                    <Text variant="h4">{o.school?.name || 'School'}</Text>
                    <Text variant="caption" color={theme.semantic.textMuted}>
                      Code: {o.school?.code || '-'} · {o.planPricing?.plan?.name || 'Unknown Plan'}
                    </Text>
                  </View>
                  <Badge label={o.status} variant={orderStatusVariant(o.status)} />
                </View>

                <View style={[styles.metaRow, { borderTopColor: theme.semantic.borderSubtle }]}>
                  <View>
                    <Text variant="bodySmall" weight="bold">
                      {o.currency} {numericAmount.toFixed(2)}
                    </Text>
                    <Text variant="caption" color={theme.semantic.textMuted}>
                      {o.purpose.replace(/_/g, ' ')}
                      {o.provider ? ` · ${o.provider}` : ''}
                    </Text>
                  </View>
                  <Text variant="caption" color={theme.semantic.textMuted}>
                    {formatDateIST(o.createdAt, 'datetime')}
                  </Text>
                </View>

                <Text variant="caption" color={theme.semantic.textSubtle} numberOfLines={1} style={{ marginTop: theme.spacing[1.5] }}>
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
    ...screenLayout.scrollContent,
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
  center: {
    paddingVertical: spacing[12],
    alignItems: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: spacing[2.5],
    marginTop: spacing[2.5],
  },
});
