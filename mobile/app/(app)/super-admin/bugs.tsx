import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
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
import { AlertCircle, Building2, CheckCircle2, RefreshCcw, Search, X } from 'lucide-react-native';
import { Badge, Button, Card, Input, Select, Text } from '@/components/primitives';
import { EmptyState } from '@/components/ui/EmptyState';
import { FoldToggle } from '@/components/ui/FoldToggle';
import { PageHeader } from '@/components/ui/PageHeader';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { overlays, radii, screenLayout, spacing } from '@/theme/tokens';

const BUG_FOLD_COUNT = 6;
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
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'ALL' | BugStatus>('ALL');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isBugsExpanded, setIsBugsExpanded] = useState(false);

  const loadBugs = useCallback(async () => {
    try {
      const res = await apis.bugs.list();
      setBugs(res.data ?? []);
      setLoadError(false);
    } catch {
      setLoadError(true);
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
        if (active) {
          setBugs(res.data ?? []);
          setLoadError(false);
        }
      } catch {
        if (active) {
          setLoadError(true);
          triggerToast('Failed to fetch bug reports', 'error');
        }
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
        <PageHeader
          title="Bug Reports"
          subtitle="Manage and track issues reported across all schools."
          actions={
            <Button
              title="Refresh"
              size="sm"
              variant="secondary"
              leftIcon={<RefreshCcw size={14} color={theme.semantic.textSecondary} />}
              onPress={() => void loadBugs()}
            />
          }
        />

        <Input
          placeholder="Search bugs, users, or schools..."
          value={search}
          onChangeText={setSearch}
          leftIcon={<Search size={16} color={theme.semantic.textSubtle} />}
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
                    backgroundColor: active ? theme.blue[600] : theme.semantic.surface,
                    borderColor: active ? theme.blue[600] : theme.semantic.border,
                  },
                ]}
              >
                <Text
                  variant="caption"
                  weight="semibold"
                  color={active ? theme.colors.white : theme.semantic.textSecondary}
                >
                  {f.replace('_', ' ')}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {loading ? (
          <TableSkeleton rows={5} columns={3} />
        ) : loadError ? (
          <EmptyState
            icon={AlertCircle}
            variant="error"
            title="Couldn't load bug reports"
            description="Check your connection and try again."
            onRetry={() => void loadBugs()}
          />
        ) : filteredBugs.length === 0 ? (
          search.trim() || filter !== 'ALL' ? (
            <EmptyState
              icon={Search}
              variant="no-results"
              title="No bugs found"
              description="No bug reports match the selected filter."
              action={
                <Button
                  title="Clear search & filters"
                  size="sm"
                  variant="secondary"
                  onPress={() => {
                    setSearch('');
                    setFilter('ALL');
                  }}
                />
              }
            />
          ) : (
            <EmptyState
              icon={CheckCircle2}
              variant="cleared"
              title="All clear"
              description="No bug reports have been filed. Nice work."
            />
          )
        ) : (
          <View>
            <View style={{ gap: theme.spacing[3] }}>
              {(isBugsExpanded ? filteredBugs : filteredBugs.slice(0, BUG_FOLD_COUNT)).map((bug) => (
                <Card key={bug.id}>
                <View style={styles.headerRow}>
                  <Badge
                    label={bug.status.replace('_', ' ')}
                    variant={statusVariant(bug.status)}
                  />
                  <Text variant="caption" color={theme.semantic.textSubtle}>
                    {formatDateIST(bug.createdAt, 'datetime')}
                  </Text>
                </View>

                <Text variant="h4" style={{ marginTop: theme.spacing[2] }}>
                  {bug.title}
                </Text>

                <View
                  style={[
                    styles.descBox,
                    {
                      backgroundColor: theme.semantic.surfaceSubtle,
                      borderColor: theme.semantic.border,
                    },
                  ]}
                >
                  <Text variant="bodySmall" color={theme.semantic.textSecondary}>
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
                    <Text variant="caption" weight="semibold" color={theme.semantic.textSecondary}>
                      {bug.reportedBy?.name || 'User'} (
                      {bug.reportedBy?.role?.replace('_', ' ') || 'Role'})
                    </Text>
                  </View>
                  <View style={styles.titleRow}>
                    <Building2 size={13} color={theme.semantic.textMuted} />
                    <Text variant="caption" color={theme.semantic.textSecondary}>
                      {bug.reportedBy?.school?.name || 'Platform / Unknown'}
                    </Text>
                  </View>
                </View>

                <View style={{ marginTop: theme.spacing[3] }}>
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
                  <View style={{ marginTop: theme.spacing[3] }}>
                    <Text variant="caption" weight="bold" color={theme.semantic.textMuted}>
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
            <FoldToggle
              isExpanded={isBugsExpanded}
              onToggle={() => setIsBugsExpanded((prev) => !prev)}
              totalCount={filteredBugs.length}
              visibleCount={BUG_FOLD_COUNT}
              noun="bug reports"
            />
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
    gap: spacing[1.5],
  },
  filterRow: {
    gap: spacing[2],
  },
  filterChip: {
    paddingHorizontal: spacing[3.5],
    paddingVertical: spacing[2],
    borderRadius: radii.full,
    borderWidth: 1,
  },
  center: {
    paddingVertical: spacing[12],
    alignItems: 'center',
  },
  descBox: {
    marginTop: spacing[2.5],
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  reporterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
    marginTop: spacing[2.5],
  },
  avatar: {
    width: spacing[6],
    height: spacing[6],
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
    marginTop: spacing[2],
  },
  thumbImg: {
    width: 68,
    height: 68,
    borderRadius: radii.lg,
  },
  zoomOverlay: {
    flex: 1,
    backgroundColor: overlays.backdropViewer,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing[4],
  },
  zoomClose: {
    position: 'absolute',
    top: spacing[11],
    right: spacing[5],
    padding: spacing[2],
    zIndex: 10,
  },
  zoomImg: {
    width: '100%',
    height: '80%',
  },
});
