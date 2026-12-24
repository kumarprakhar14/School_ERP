import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { AlertTriangle, Archive, Power, Search, ShieldAlert } from 'lucide-react-native';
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
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';

export default function GlobalFeatureFlagsScreen() {
  const theme = useTheme();
  const [flags, setFlags] = useState<GlobalFeatureFlagItem[]>([]);
  const [features, setFeatures] = useState<FeatureItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');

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
    } catch {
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
      } catch {
        if (active) triggerToast('Failed to load global flags', 'error');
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
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <View style={styles.titleRow}>
              <ShieldAlert size={20} color={theme.colors.red[600]} />
              <Text variant="h2">Global Feature Flags</Text>
            </View>
            <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 2 }}>
              Emergency kill switches superseding all school plans and overrides
            </Text>
          </View>
          <Button
            title="Add Flag"
            size="sm"
            variant="danger"
            leftIcon={<Power size={15} color={theme.colors.white} />}
            onPress={() => setModalOpen(true)}
          />
        </View>

        <Input
          placeholder="Search flags..."
          value={search}
          onChangeText={setSearch}
          leftIcon={<Search size={16} color={theme.colors.gray[400]} />}
        />

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={theme.blue[600]} />
          </View>
        ) : filteredFlags.length === 0 ? (
          <Card style={{ alignItems: 'center', paddingVertical: 32 }}>
            <ShieldAlert size={34} color={theme.colors.gray[300]} />
            <Text variant="bodySmall" color={theme.colors.gray[500]} style={{ marginTop: 10 }}>
              No global feature flags found.
            </Text>
          </Card>
        ) : (
          <View style={{ gap: 10 }}>
            {filteredFlags.map((f) => (
              <Card key={f.id} style={{ opacity: f.isActive ? 1 : 0.65 }}>
                <View style={styles.headerRow}>
                  <View style={{ flex: 1 }}>
                    <Text variant="h4">{f.feature.name}</Text>
                    <Text variant="caption" color={theme.colors.gray[500]}>
                      {f.feature.key}
                    </Text>
                  </View>
                  <Badge
                    label={f.isEnabled ? 'Globally Enabled' : 'Globally Disabled'}
                    variant={f.isEnabled ? 'success' : 'danger'}
                  />
                </View>

                <Text variant="bodySmall" color={theme.colors.gray[700]} style={{ marginTop: 8 }}>
                  {f.reason || 'No reason provided'}
                </Text>

                <View style={[styles.footerRow, { borderTopColor: theme.colors.gray[100] }]}>
                  <View>
                    <Text variant="caption" color={theme.colors.gray[600]}>
                      By {f.updatedBy?.name || 'System'} · {formatDateIST(f.createdAt)}
                    </Text>
                    {!f.isActive ? <Badge label="Archived" variant="neutral" style={{ marginTop: 4 }} /> : null}
                  </View>
                  {f.isActive ? (
                    <Button
                      title="Archive"
                      size="sm"
                      variant="secondary"
                      leftIcon={<Archive size={14} color={theme.colors.gray[600]} />}
                      onPress={() => setArchiveTargetId(f.id)}
                    />
                  ) : null}
                </View>
              </Card>
            ))}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Set Global Flag"
        maxWidth={440}
      >
        <View style={{ gap: 12 }}>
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
              <Text variant="caption" color={theme.colors.gray[600]}>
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
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 10,
  },
  warnBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  toggleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
});
