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
  groupNotificationsByISTDate,
  NOTIFICATION_GROUP_ORDER,
  resolveNotificationRoute,
  type UserNotificationItem,
} from '@schoolchakra/shared';
import { Bell, CheckCheck, Clock } from 'lucide-react-native';
import { Badge, Button, Card, Text } from '@/components/primitives';
import { apis } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';

const PAGE_LIMIT = 20;

export default function NotificationsScreen() {
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);

  const [notifications, setNotifications] = useState<UserNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const fetchPage = useCallback(async (targetPage: number, mode: 'replace' | 'append' | 'refresh') => {
    if (mode === 'append') setLoadingMore(true);
    if (mode === 'refresh') setRefreshing(true);

    try {
      const res = await apis.notifications.list({ page: targetPage, limit: PAGE_LIMIT });
      const rows = res.notifications ?? [];
      setUnreadCount(res.unreadCount ?? 0);
      setNotifications((prev) => (mode === 'append' ? [...prev, ...rows] : rows));
      const totalPages = res.pagination?.totalPages ?? 1;
      setHasMore(targetPage < totalPages);
      setPage(targetPage);
    } catch {
      triggerToast('Failed to load notifications', 'error');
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
        const res = await apis.notifications.list({ page: 1, limit: PAGE_LIMIT });
        if (!active) return;
        const rows = res.notifications ?? [];
        setUnreadCount(res.unreadCount ?? 0);
        setNotifications(rows);
        setHasMore(1 < (res.pagination?.totalPages ?? 1));
        setPage(1);
      } catch {
        if (active) triggerToast('Failed to load notifications', 'error');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const grouped = useMemo(
    () => groupNotificationsByISTDate(notifications),
    [notifications]
  );

  const handleMarkAllRead = async () => {
    try {
      await apis.notifications.markAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      triggerToast('All notifications marked as read', 'success');
    } catch {
      triggerToast('Failed to mark notifications as read', 'error');
    }
  };

  const handleOpenNotification = async (item: UserNotificationItem) => {
    if (!item.isRead) {
      setNotifications((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, isRead: true } : x))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      try {
        await apis.notifications.markAsRead([item.id]);
      } catch {
        // Non-blocking
      }
    }

    const route = resolveNotificationRoute(item.entityType, item.entityId, user?.role);
    router.push(route as never);
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => fetchPage(1, 'refresh')}
          colors={[theme.blue[600]]}
        />
      }
    >
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <View
            style={[
              styles.headerIcon,
              { backgroundColor: theme.blue[100], borderColor: theme.blue[200] },
            ]}
          >
            <Bell size={20} color={theme.blue[600]} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="h2">Notifications</Text>
            <Text variant="caption" color={theme.colors.gray[500]}>
              {unreadCount > 0
                ? `${unreadCount} unread alert${unreadCount === 1 ? '' : 's'}`
                : 'All caught up'}
            </Text>
          </View>
        </View>

        {unreadCount > 0 ? (
          <Button
            title="Mark all read"
            size="sm"
            variant="outline"
            leftIcon={<CheckCheck size={14} color={theme.blue[700]} />}
            onPress={handleMarkAllRead}
          />
        ) : null}
      </View>

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={theme.blue[600]} />
        </View>
      ) : notifications.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Bell size={40} color={theme.colors.gray[300]} />
          <Text variant="h3" style={{ marginTop: 12 }}>
            It&apos;s quiet here
          </Text>
          <Text variant="bodySmall" color={theme.colors.gray[500]} style={{ marginTop: 4 }}>
            You don&apos;t have any notifications yet.
          </Text>
        </Card>
      ) : (
        <Card padding={0} style={{ overflow: 'hidden' }}>
          {NOTIFICATION_GROUP_ORDER.map((label) => {
            const items = grouped[label];
            if (!items || items.length === 0) return null;

            return (
              <View key={label}>
                <View
                  style={[
                    styles.groupHeader,
                    {
                      backgroundColor: theme.colors.gray[50],
                      borderBottomColor: theme.colors.gray[100],
                    },
                  ]}
                >
                  <Text
                    variant="caption"
                    weight="bold"
                    color={theme.colors.gray[500]}
                    style={{ fontSize: 11, letterSpacing: 0.6 }}
                  >
                    {label.toUpperCase()}
                  </Text>
                </View>

                {items.map((n) => (
                  <Pressable
                    key={n.id}
                    onPress={() => handleOpenNotification(n)}
                    style={({ pressed }) => [
                      styles.itemRow,
                      {
                        backgroundColor: !n.isRead
                          ? theme.blue[50]
                          : pressed
                            ? theme.colors.gray[50]
                            : theme.colors.white,
                        borderBottomColor: theme.colors.gray[100],
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.bellBadge,
                        {
                          backgroundColor: !n.isRead ? theme.blue[100] : theme.colors.gray[100],
                        },
                      ]}
                    >
                      <Bell
                        size={18}
                        color={!n.isRead ? theme.blue[600] : theme.colors.gray[500]}
                      />
                    </View>

                    <View style={{ flex: 1 }}>
                      <View style={styles.itemTopRow}>
                        <Text
                          variant="bodySmall"
                          weight="bold"
                          color={!n.isRead ? theme.colors.gray[900] : theme.colors.gray[700]}
                          style={{ flex: 1, marginRight: 8 }}
                        >
                          {n.title}
                        </Text>
                        <View style={styles.timeRow}>
                          <Clock size={12} color={theme.colors.gray[400]} />
                          <Text
                            variant="caption"
                            color={theme.colors.gray[400]}
                            style={{ marginLeft: 4, fontSize: 11 }}
                          >
                            {formatDateIST(n.createdAt, 'datetime')}
                          </Text>
                        </View>
                      </View>

                      <Text
                        variant="bodySmall"
                        color={!n.isRead ? theme.colors.gray[700] : theme.colors.gray[500]}
                        style={{ marginTop: 4, lineHeight: 20 }}
                      >
                        {n.body}
                      </Text>

                      {!n.isRead ? (
                        <View style={{ marginTop: 8 }}>
                          <Badge label="NEW" variant="brand" />
                        </View>
                      ) : null}
                    </View>
                  </Pressable>
                ))}
              </View>
            );
          })}

          {hasMore ? (
            <View style={{ padding: 14 }}>
              <Button
                title={loadingMore ? 'Loading...' : 'Load More'}
                variant="secondary"
                size="sm"
                loading={loadingMore}
                disabled={loadingMore}
                onPress={() => fetchPage(page + 1, 'append')}
                fullWidth
              />
            </View>
          ) : null}
        </Card>
      )}
    </ScrollView>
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
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingWrap: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  emptyCard: {
    paddingVertical: 44,
    alignItems: 'center',
  },
  groupHeader: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 16,
    borderBottomWidth: 1,
    gap: 12,
  },
  bellBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
