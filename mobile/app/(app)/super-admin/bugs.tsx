import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal as RNModal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  formatDateIST,
  type BugReportItem,
  type BugStatus,
} from '@schoolchakra/shared';
import { Bug, Building2, CheckCircle2, RefreshCcw, Search, X } from 'lucide-react-native';
import { Badge, Button, Card, Input, Select, Text } from '@/components/primitives';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';

const FILTERS: ('ALL' | BugStatus)[] = ['ALL', 'OPEN', 'IN_PROGRESS', 'CLOSED'];

function statusVariant(status: BugStatus): 'danger' | 'warning' | 'success' {
  switch (status) {
    case 'OPEN':
      return 'danger';
    case 'IN_PROGRESS':
      return 'warning';
    case 'CLOSED':
      return 'success';
  }
}

export default function BugReportsScreen() {
  const theme = useTheme();
  const [bugs, setBugs] = useState<BugReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'ALL' | BugStatus>('ALL');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  const loadBugs = useCallback(async () => {
    try {
      const res = await apis.bugs.list();
      setBugs(res.data ?? []);
    } catch {
      triggerToast('Failed to fetch bug reports', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await apis.bugs.list();
        if (active) setBugs(res.data ?? []);
      } catch {
        if (active) triggerToast('Failed to fetch bug reports', 'error');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleStatusChange = async (id: string, nextStatus: BugStatus) => {
    try {
      await apis.bugs.updateStatus(id, nextStatus);
      setBugs((prev) => prev.map((b) => (b.id === id ? { ...b, status: nextStatus } : b)));
      triggerToast(`Status updated to ${nextStatus}`, 'success');
    } catch {
      triggerToast('Failed to update status', 'error');
    }
  };

  const filteredBugs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bugs.filter((b) => {
      const matchesFilter = filter === 'ALL' || b.status === filter;
      const matchesSearch =
        !q ||
        b.title.toLowerCase().includes(q) ||
        (b.reportedBy?.name || '').toLowerCase().includes(q) ||
        (b.reportedBy?.school?.name || '').toLowerCase().includes(q);
      return matchesFilter && matchesSearch;
    });
  }, [bugs, filter, search]);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadBugs();
            }}
            colors={[theme.blue[600]]}
          />
        }
      >
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <View style={styles.titleRow}>
              <Bug size={20} color={theme.blue[600]} />
              <Text variant="h2">Bug Reports</Text>
            </View>
            <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 2 }}>
              Manage and track issues reported across all schools
            </Text>
          </View>
          <Button
            title="Refresh"
            size="sm"
            variant="secondary"
            leftIcon={<RefreshCcw size={14} color={theme.colors.gray[700]} />}
            onPress={() => void loadBugs()}
          />
        </View>

        <Input
          placeholder="Search bugs, users, or schools..."
          value={search}
          onChangeText={setSearch}
          leftIcon={<Search size={16} color={theme.colors.gray[400]} />}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {FILTERS.map((f) => {
            const active = filter === f;
            return (
              <Pressable
                key={f}
                onPress={() => setFilter(f)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? theme.blue[600] : theme.colors.white,
                    borderColor: active ? theme.blue[600] : theme.colors.gray[200],
                  },
                ]}
              >
                <Text
                  variant="caption"
                  weight="semibold"
                  color={active ? theme.colors.white : theme.colors.gray[600]}
                >
                  {f.replace('_', ' ')}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={theme.blue[600]} />
          </View>
        ) : filteredBugs.length === 0 ? (
          <Card style={{ alignItems: 'center', paddingVertical: 34 }}>
            <CheckCircle2 size={36} color={theme.colors.gray[300]} />
            <Text variant="h4" style={{ marginTop: 10 }}>
              No bugs found
            </Text>
            <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 4 }}>
              No bug reports match the selected filter.
            </Text>
          </Card>
        ) : (
          <View style={{ gap: 12 }}>
            {filteredBugs.map((bug) => (
              <Card key={bug.id}>
                <View style={styles.headerRow}>
                  <Badge
                    label={bug.status.replace('_', ' ')}
                    variant={statusVariant(bug.status)}
                  />
                  <Text variant="caption" color={theme.colors.gray[400]}>
                    {formatDateIST(bug.createdAt, 'datetime')}
                  </Text>
                </View>

                <Text variant="h4" style={{ marginTop: 8 }}>
                  {bug.title}
                </Text>

                <View
                  style={[
                    styles.descBox,
                    {
                      backgroundColor: theme.colors.gray[50],
                      borderColor: theme.colors.gray[100],
                    },
                  ]}
                >
                  <Text variant="bodySmall" color={theme.colors.gray[700]}>
                    {bug.description}
                  </Text>
                </View>

                <View style={styles.reporterRow}>
                  <View style={styles.titleRow}>
                    <View style={[styles.avatar, { backgroundColor: theme.blue[100] }]}>
                      <Text variant="caption" weight="bold" color={theme.blue[700]}>
                        {bug.reportedBy?.name?.charAt(0).toUpperCase() || '?'}
                      </Text>
                    </View>
                    <Text variant="caption" weight="semibold" color={theme.colors.gray[700]}>
                      {bug.reportedBy?.name || 'User'} (
                      {bug.reportedBy?.role?.replace('_', ' ') || 'Role'})
                    </Text>
                  </View>
                  <View style={styles.titleRow}>
                    <Building2 size={13} color={theme.colors.gray[500]} />
                    <Text variant="caption" color={theme.colors.gray[600]}>
                      {bug.reportedBy?.school?.name || 'Platform / Unknown'}
                    </Text>
                  </View>
                </View>

                <View style={{ marginTop: 12 }}>
                  <Select
                    label="Update Status"
                    value={bug.status}
                    options={[
                      { label: 'OPEN', value: 'OPEN' },
                      { label: 'IN PROGRESS', value: 'IN_PROGRESS' },
                      { label: 'CLOSED', value: 'CLOSED' },
                    ]}
                    onChange={(val) => void handleStatusChange(bug.id, val as BugStatus)}
                  />
                </View>

                {bug.screenshots && bug.screenshots.length > 0 ? (
                  <View style={{ marginTop: 12 }}>
                    <Text variant="caption" weight="bold" color={theme.colors.gray[500]}>
                      SCREENSHOTS ({bug.screenshots.length})
                    </Text>
                    <View style={styles.thumbRow}>
                      {bug.screenshots.map((url, idx) => (
                        <Pressable
                          key={`${url}-${idx}`}
                          onPress={() => setSelectedImage(url)}
                          accessibilityRole="button"
                          accessibilityLabel={`Preview screenshot ${idx + 1}`}
                        >
                          <Image source={{ uri: url }} style={styles.thumbImg} />
                        </Pressable>
                      ))}
                    </View>
                  </View>
                ) : null}
              </Card>
            ))}
          </View>
        )}
      </ScrollView>

      <RNModal
        visible={Boolean(selectedImage)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedImage(null)}
      >
        <View style={styles.zoomOverlay}>
          <Pressable style={styles.zoomClose} onPress={() => setSelectedImage(null)}>
            <X size={24} color={theme.colors.white} />
          </Pressable>
          {selectedImage ? (
            <Image source={{ uri: selectedImage }} style={styles.zoomImg} resizeMode="contain" />
          ) : null}
        </View>
      </RNModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 32,
    gap: 12,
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
    gap: 6,
  },
  filterRow: {
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
  },
  center: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  descBox: {
    marginTop: 10,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  reporterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 10,
  },
  avatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  thumbImg: {
    width: 68,
    height: 68,
    borderRadius: 10,
  },
  zoomOverlay: {
    flex: 1,
    backgroundColor: 'rgba(17,24,39,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  zoomClose: {
    position: 'absolute',
    top: 44,
    right: 20,
    padding: 8,
    zIndex: 10,
  },
  zoomImg: {
    width: '100%',
    height: '80%',
  },
});
