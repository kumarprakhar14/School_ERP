import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  formatDateIST,
  type FeatureItem,
  type GlobalFeatureFlagItem,
} from '@schoolchakra/shared';
import { AlertCircle, AlertTriangle, Archive, Power, Search, ShieldAlert } from 'lucide-react-native';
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

const FLAG_FOLD_COUNT = 8;

export default function GlobalFeatureFlagsScreen() {
  const theme = useTheme();
  const [flags, setFlags] = useState<GlobalFeatureFlagItem[]>([]);
  const [features, setFeatures] = useState<FeatureItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState('');
  const [isFlagsExpanded, setIsFlagsExpanded] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [featureId, setFeatureId] = useState('');
  const [isEnabled, setIsEnabled] = useState(false);
  const [reason, setReason] = useState('');
  const [archiveTargetId, setArchiveTargetId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [flagsRes, featuresRes] = await Promise.all([
        apis.subscriptions.getGlobalFlags(),
        apis.features.list(),
      ]);
      setFlags(flagsRes ?? []);
      setFeatures(featuresRes ?? []);
      setLoadError(false);
    } catch {
      setLoadError(true);
      triggerToast('Failed to load global flags', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [flagsRes, featuresRes] = await Promise.all([
          apis.subscriptions.getGlobalFlags(),
          apis.features.list(),
        ]);
        if (!active) return;
        setFlags(flagsRes ?? []);
        setFeatures(featuresRes ?? []);
        setLoadError(false);
      } catch {
        if (active) {
          setLoadError(true);
          triggerToast('Failed to load global flags', 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const filteredFlags = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return flags;
    return flags.filter(
      (f) =>
        f.feature.name.toLowerCase().includes(q) ||
        (f.reason || '').toLowerCase().includes(q)
    );
  }, [flags, search]);

  const handleSubmit = async () => {
    if (!featureId || !reason.trim()) {
      triggerToast('Target Feature and Audit Reason are required', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apis.subscriptions.createGlobalFlag({
        featureId,
        isEnabled,
        reason: reason.trim(),
      });
      triggerToast('Global flag set successfully', 'success');
      setModalOpen(false);
      setFeatureId('');
      setIsEnabled(false);
      setReason('');
      await loadData();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to set global flag';
      triggerToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchive = async () => {
    if (!archiveTargetId) return;
    setSubmitting(true);
    try {
      await apis.subscriptions.archiveGlobalFlag(archiveTargetId);
      triggerToast('Global flag archived', 'success');
      setArchiveTargetId(null);
      await loadData();
    } catch {
      triggerToast('Failed to archive flag', 'error');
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
              void loadData();
            }}
            colors={[theme.blue[600]]}
          />
        }
      >
        <PageHeader
          title="Global Feature Flags"
          subtitle="Emergency kill switches superseding all school plans and overrides."
          actions={
            <Button
              title="Add Flag"
              size="sm"
              variant="danger"
              leftIcon={<Power size={15} color={theme.colors.white} />}
              onPress={() => setModalOpen(true)}
            />
          }
        />

        <Input
          placeholder="Search flags..."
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
            title="Couldn't load global flags"
            description="Check your connection and try again."
            onRetry={() => void loadData()}
          />
        ) : filteredFlags.length === 0 ? (
          search.trim() ? (
            <EmptyState
              icon={Search}
              variant="no-results"
              title="No matching flags"
              description="No global flags match your search."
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
              icon={ShieldAlert}
              variant="first-use"
              title="No global feature flags"
              description="Add a global flag to override module availability platform-wide."
            />
          )
        ) : (
          <View>
            <View style={{ gap: theme.spacing[2.5] }}>
              {(isFlagsExpanded
                ? filteredFlags
                : filteredFlags.slice(0, FLAG_FOLD_COUNT)
              ).map((f) => (
                <Card key={f.id} style={{ opacity: f.isActive ? 1 : 0.65 }}>
                  <View style={styles.headerRow}>
                    <View style={{ flex: 1 }}>
                      <Text variant="h4">{f.feature.name}</Text>
                      <Text variant="caption" color={theme.semantic.textMuted}>
                        {f.feature.key}
                      </Text>
                    </View>
                    <Badge
                      label={f.isEnabled ? 'Globally Enabled' : 'Globally Disabled'}
                      variant={f.isEnabled ? 'success' : 'danger'}
                    />
                  </View>

                  <Text variant="bodySmall" color={theme.semantic.textSecondary} style={{ marginTop: theme.spacing[2] }}>
                    {f.reason || 'No reason provided'}
                  </Text>

                  <View style={[styles.footerRow, { borderTopColor: theme.semantic.borderSubtle }]}>
                    <View>
                      <Text variant="caption" color={theme.semantic.textSecondary}>
                        By {f.updatedBy?.name || 'System'} · {formatDateIST(f.createdAt)}
                      </Text>
                      {!f.isActive ? <Badge label="Archived" variant="neutral" style={{ marginTop: theme.spacing[1] }} /> : null}
                    </View>
                    {f.isActive ? (
                      <Button
                        title="Archive"
                        size="sm"
                        variant="secondary"
                        leftIcon={<Archive size={14} color={theme.semantic.textSecondary} />}
                        onPress={() => setArchiveTargetId(f.id)}
                      />
                    ) : null}
                  </View>
                </Card>
              ))}
            </View>
            <FoldToggle
              isExpanded={isFlagsExpanded}
              onToggle={() => setIsFlagsExpanded((prev) => !prev)}
              totalCount={filteredFlags.length}
              visibleCount={FLAG_FOLD_COUNT}
              noun="flags"
            />
          </View>
        )}
      </ScrollView>

      <Modal
        visible={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Set Global Flag"
        maxWidth={440}
      >
        <View style={{ gap: theme.spacing[3] }}>
          <View
            style={[
              styles.warnBox,
              { backgroundColor: theme.colors.amber[50], borderColor: theme.colors.amber[200] },
            ]}
          >
            <AlertTriangle size={18} color={theme.colors.amber[700]} />
            <Text variant="caption" color={theme.colors.amber[800]} style={{ flex: 1 }}>
              This overrides every school&apos;s subscription plan instantly. Use primarily for emergency kill switches.
            </Text>
          </View>

          <Select
            label="Target Feature"
            placeholder="-- Select Feature --"
            searchable
            value={featureId}
            options={features
              .filter((f) => f.isActive !== false)
              .map((f) => ({ label: `${f.name} (${f.key})`, value: f.id }))}
            onChange={setFeatureId}
          />

          <Pressable
            onPress={() => setIsEnabled((p) => !p)}
            style={[
              styles.toggleBox,
              {
                borderColor: isEnabled ? theme.colors.emerald[200] : theme.colors.red[200],
                backgroundColor: isEnabled ? theme.colors.emerald[50] : theme.colors.red[50],
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text variant="bodySmall" weight="bold">
                {isEnabled ? 'Force Enabled' : 'Force Disabled'}
              </Text>
              <Text variant="caption" color={theme.semantic.textSecondary}>
                {isEnabled
                  ? 'All schools gain access immediately'
                  : 'All schools lose access immediately'}
              </Text>
            </View>
            <Badge
              label={isEnabled ? 'ON' : 'OFF'}
              variant={isEnabled ? 'success' : 'danger'}
            />
          </Pressable>

          <Input
            label="Audit Reason"
            required
            placeholder="e.g., Major bug found, disabling for safety"
            value={reason}
            onChangeText={setReason}
          />

          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={() => setModalOpen(false)}
              style={{ flex: 1 }}
            />
            <Button
              title={submitting ? 'Applying...' : 'Apply Global Flag'}
              variant="danger"
              loading={submitting}
              onPress={handleSubmit}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(archiveTargetId)}
        title="Archive Global Flag"
        message="Archive this global flag? The system will revert to plan-level evaluation."
        confirmText="Archive"
        isLoading={submitting}
        onConfirm={handleArchive}
        onCancel={() => setArchiveTargetId(null)}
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
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: spacing[2.5],
    marginTop: spacing[2.5],
  },
  warnBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[2],
    padding: spacing[2.5],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  toggleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing[2.5],
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing[2.5],
    marginTop: spacing[1],
  },
});
