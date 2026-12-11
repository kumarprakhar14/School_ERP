import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import {
  formatDateIST,
  toISTDateString,
  type FeatureDiagnosticsResponse,
  type FeatureItem,
  type FeatureOverrideItem,
  type SchoolSubscriptionItem,
  type SubscriptionPlanItem,
} from '@schoolchakra/shared';
import {
  Activity,
  Calendar,
  Clock,
  Edit2,
  Pause,
  Play,
  Plus,
  Search,
  Settings,
  XCircle,
} from 'lucide-react-native';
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
import { DatePickerField } from '@/components/ui/DatePickerField';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';

export function SchoolSubscriptionTab({ schoolId }: { schoolId: string }) {
  const theme = useTheme();
  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState<SchoolSubscriptionItem[]>([]);
  const [overrides, setOverrides] = useState<FeatureOverrideItem[]>([]);
  const [diagnostics, setDiagnostics] = useState<FeatureDiagnosticsResponse | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlanItem[]>([]);
  const [features, setFeatures] = useState<FeatureItem[]>([]);

  const [showAssignModal, setShowAssignModal] = useState(false);
  const [planId, setPlanId] = useState('');
  const [planPricingId, setPlanPricingId] = useState('');
  const [activationMode, setActivationMode] = useState<'Immediate' | 'Schedule'>('Immediate');
  const [effectiveDate, setEffectiveDate] = useState(toISTDateString());
  const [assignNotes, setAssignNotes] = useState('');

  const [showOverrideModal, setShowOverrideModal] = useState(false);
  const [overrideFeatureId, setOverrideFeatureId] = useState('');
  const [overrideEnabled, setOverrideEnabled] = useState(true);
  const [overrideLimit, setOverrideLimit] = useState('');
  const [overrideReason, setOverrideReason] = useState('');

  const [actionModal, setActionModal] = useState<{
    open: boolean;
    action: 'suspend' | 'reactivate' | 'cancel' | '';
    title: string;
  }>({ open: false, action: '', title: '' });
  const [actionNotes, setActionNotes] = useState('');
  const [archiveTargetId, setArchiveTargetId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [histRes, overRes, diagRes, plansRes, featRes] = await Promise.all([
        apis.subscriptions.getForSchool(schoolId),
        apis.subscriptions.getOverrides(schoolId),
        apis.diagnostics.getSchoolFeatures(schoolId),
        apis.plans.list(),
        apis.features.list(),
      ]);
      setHistory(histRes ?? []);
      setOverrides(overRes ?? []);
      setDiagnostics(diagRes ?? null);
      setPlans(plansRes ?? []);
      setFeatures(featRes ?? []);
      setNowMs(Date.now());
    } catch {
      triggerToast('Failed to load subscription data', 'error');
    } finally {
      setLoading(false);
    }
  }, [schoolId]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [histRes, overRes, diagRes, plansRes, featRes] = await Promise.all([
          apis.subscriptions.getForSchool(schoolId),
          apis.subscriptions.getOverrides(schoolId),
          apis.diagnostics.getSchoolFeatures(schoolId),
          apis.plans.list(),
          apis.features.list(),
        ]);
        if (!active) return;
        setHistory(histRes ?? []);
        setOverrides(overRes ?? []);
        setDiagnostics(diagRes ?? null);
        setPlans(plansRes ?? []);
        setFeatures(featRes ?? []);
        setNowMs(Date.now());
      } catch {
        if (active) triggerToast('Failed to load subscription data', 'error');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [schoolId]);

  const handleAssignPlan = async () => {
    if (!planId) {
      triggerToast('Select a subscription plan', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apis.subscriptions.assignPlan(schoolId, {
        planId,
        planPricingId: planPricingId || undefined,
        activationMode,
        ...(activationMode === 'Schedule' ? { effectiveDate } : {}),
        notes: assignNotes.trim(),
      });
      triggerToast('Plan assigned successfully', 'success');
      setShowAssignModal(false);
      setPlanId('');
      setPlanPricingId('');
      setAssignNotes('');
      await fetchData();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string; message?: string } } })?.response?.data
          ?.error || 'Failed to assign plan';
      triggerToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleActionSubmit = async () => {
    if (!actionModal.action || !actionNotes.trim()) {
      triggerToast('Reason / notes are required', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const payload = { notes: actionNotes.trim() };
      if (actionModal.action === 'suspend') {
        await apis.subscriptions.suspend(schoolId, payload);
      } else if (actionModal.action === 'reactivate') {
        await apis.subscriptions.reactivate(schoolId, payload);
      } else {
        await apis.subscriptions.cancel(schoolId, payload);
      }
      triggerToast(`Subscription ${actionModal.action}ed successfully`, 'success');
      setActionModal({ open: false, action: '', title: '' });
      setActionNotes('');
      await fetchData();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        `Failed to ${actionModal.action}`;
      triggerToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateOverride = async () => {
    if (!overrideFeatureId || !overrideReason.trim()) {
      triggerToast('Feature and reason are required', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apis.subscriptions.createOverride(schoolId, {
        featureId: overrideFeatureId,
        isEnabled: overrideEnabled,
        limitValue: overrideLimit.trim() !== '' ? Number.parseInt(overrideLimit, 10) : null,
        reason: overrideReason.trim(),
      });
      triggerToast('Override applied successfully', 'success');
      setShowOverrideModal(false);
      setOverrideFeatureId('');
      setOverrideEnabled(true);
      setOverrideLimit('');
      setOverrideReason('');
      await fetchData();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to create override';
      triggerToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchiveOverride = async () => {
    if (!archiveTargetId) return;
    setSubmitting(true);
    try {
      await apis.subscriptions.archiveOverride(archiveTargetId);
      triggerToast('Override archived', 'success');
      setArchiveTargetId(null);
      await fetchData();
    } catch {
      triggerToast('Failed to archive override', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.blue[600]} />
      </View>
    );
  }

  const activeSub = history.find(
    (h) =>
      ['ACTIVE', 'TRIAL', 'GRACE_PERIOD', 'SUSPENDED'].includes(h.status) &&
      new Date(h.startsAt).getTime() <= nowMs &&
      (!h.expiresAt || new Date(h.expiresAt).getTime() > nowMs)
  );
  const scheduledSub = history.find(
    (h) => ['ACTIVE', 'TRIAL'].includes(h.status) && new Date(h.startsAt).getTime() > nowMs
  );

  const selectedPlanObj = plans.find((p) => p.id === planId);
  const selectedOverrideFeature = features.find((f) => f.id === overrideFeatureId);

  return (
    <View style={{ gap: 16 }}>
      {/* Subscription Overview */}
      <Card>
        <View style={styles.sectionHeader}>
          <View style={styles.titleRow}>
            <Activity size={18} color={theme.colors.indigo[600]} />
            <Text variant="h4">Subscription Overview</Text>
          </View>
          <Button
            title="Assign Plan"
            size="sm"
            leftIcon={<Edit2 size={14} color={theme.colors.white} />}
            onPress={() => setShowAssignModal(true)}
          />
        </View>

        {activeSub ? (
          <View style={{ marginTop: 14, gap: 10 }}>
            <Text variant="caption" color={theme.colors.gray[500]} weight="semibold">
              CURRENT PLAN
            </Text>
            <View style={styles.titleRow}>
              <Text variant="h2">{activeSub.plan.name}</Text>
              <Badge
                label={activeSub.status}
                variant={activeSub.status === 'ACTIVE' ? 'success' : 'warning'}
              />
            </View>
            <View style={styles.datesRow}>
              <View style={styles.dateItem}>
                <Calendar size={14} color={theme.colors.gray[400]} />
                <Text variant="caption" color={theme.colors.gray[600]}>
                  Started: {formatDateIST(activeSub.startsAt)}
                </Text>
              </View>
              {activeSub.expiresAt ? (
                <View style={styles.dateItem}>
                  <Clock size={14} color={theme.colors.gray[400]} />
                  <Text variant="caption" color={theme.colors.gray[600]}>
                    Expires: {formatDateIST(activeSub.expiresAt)}
                  </Text>
                </View>
              ) : null}
            </View>

            {scheduledSub ? (
              <Text variant="caption" weight="semibold" color={theme.colors.indigo[600]}>
                Scheduled next plan: {scheduledSub.plan.name} (starts{' '}
                {formatDateIST(scheduledSub.startsAt)})
              </Text>
            ) : null}

            <View style={styles.actionChipRow}>
              {activeSub.status === 'ACTIVE' ? (
                <Button
                  title="Suspend"
                  size="sm"
                  variant="secondary"
                  leftIcon={<Pause size={14} color={theme.colors.amber[700]} />}
                  onPress={() =>
                    setActionModal({ open: true, action: 'suspend', title: 'Suspend Subscription' })
                  }
                />
              ) : null}
              {activeSub.status === 'SUSPENDED' ? (
                <Button
                  title="Reactivate"
                  size="sm"
                  variant="secondary"
                  leftIcon={<Play size={14} color={theme.colors.emerald[700]} />}
                  onPress={() =>
                    setActionModal({
                      open: true,
                      action: 'reactivate',
                      title: 'Reactivate Subscription',
                    })
                  }
                />
              ) : null}
              <Button
                title="Cancel"
                size="sm"
                variant="danger"
                leftIcon={<XCircle size={14} color={theme.colors.white} />}
                onPress={() =>
                  setActionModal({ open: true, action: 'cancel', title: 'Cancel Subscription' })
                }
              />
            </View>
          </View>
        ) : (
          <Text variant="bodySmall" color={theme.colors.gray[500]} style={{ marginTop: 14 }}>
            No active subscription found.
          </Text>
        )}
      </Card>

      {/* Subscription History */}
      <Card>
        <View style={styles.titleRow}>
          <Clock size={18} color={theme.colors.indigo[600]} />
          <Text variant="h4">Subscription History</Text>
        </View>
        {history.length === 0 ? (
          <Text variant="bodySmall" color={theme.colors.gray[500]} style={{ marginTop: 12 }}>
            No history recorded.
          </Text>
        ) : (
          <View style={{ marginTop: 14, gap: 12 }}>
            {history.map((sub) => (
              <View
                key={sub.id}
                style={[styles.historyRow, { borderColor: theme.colors.gray[100], backgroundColor: theme.colors.gray[50] }]}
              >
                <View style={styles.sectionHeader}>
                  <View style={{ flex: 1 }}>
                    <Text variant="label">{sub.plan.name}</Text>
                    <Text variant="caption" color={theme.colors.gray[500]}>
                      {sub.status}
                      {sub.activatedBy?.name ? ` · by ${sub.activatedBy.name}` : ''}
                    </Text>
                  </View>
                  <Text variant="caption" weight="semibold" color={theme.colors.gray[600]}>
                    {formatDateIST(sub.startsAt)} -{' '}
                    {sub.expiresAt ? formatDateIST(sub.expiresAt) : 'Ongoing'}
                  </Text>
                </View>
                {sub.notes ? (
                  <Text variant="caption" color={theme.colors.gray[600]} style={{ marginTop: 6 }}>
                    {sub.notes}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        )}
      </Card>

      {/* Feature Overrides */}
      <Card>
        <View style={styles.sectionHeader}>
          <View style={styles.titleRow}>
            <Settings size={18} color={theme.colors.indigo[600]} />
            <Text variant="h4">Feature Overrides</Text>
          </View>
          <Button
            title="Add Override"
            size="sm"
            variant="secondary"
            leftIcon={<Plus size={14} color={theme.colors.gray[700]} />}
            onPress={() => setShowOverrideModal(true)}
          />
        </View>

        {overrides.length === 0 ? (
          <Text variant="bodySmall" color={theme.colors.gray[500]} style={{ marginTop: 12 }}>
            No specific overrides configured.
          </Text>
        ) : (
          <View style={{ marginTop: 12, gap: 10 }}>
            {overrides.map((o) => (
              <View
                key={o.id}
                style={[
                  styles.overrideRow,
                  {
                    borderColor: theme.colors.gray[100],
                    opacity: o.isActive ? 1 : 0.6,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <View style={styles.titleRow}>
                    <Text variant="label">{o.feature.name}</Text>
                    <Badge
                      label={o.isEnabled ? 'Enabled' : 'Disabled'}
                      variant={o.isEnabled ? 'success' : 'danger'}
                    />
                    {!o.isActive ? <Badge label="Archived" variant="neutral" /> : null}
                  </View>
                  <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 4 }}>
                    {o.reason || 'No reason provided'}
                  </Text>
                  {o.limitValue !== null && o.limitValue !== undefined ? (
                    <Text variant="caption" weight="bold" color={theme.colors.indigo[600]}>
                      Custom Limit: {o.limitValue}
                    </Text>
                  ) : null}
                </View>
                {o.isActive ? (
                  <Button
                    title="Archive"
                    size="sm"
                    variant="secondary"
                    onPress={() => setArchiveTargetId(o.id)}
                  />
                ) : null}
              </View>
            ))}
          </View>
        )}
      </Card>

      {/* Evaluation Diagnostics */}
      {diagnostics?.evaluations ? (
        <Card>
          <View style={styles.titleRow}>
            <Search size={18} color={theme.colors.indigo[600]} />
            <Text variant="h4">Evaluation Diagnostics</Text>
          </View>
          <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 4, marginBottom: 12 }}>
            Real-time evaluation tree for all system features.
          </Text>
          <View style={{ gap: 10 }}>
            {Object.entries(diagnostics.evaluations).map(([key, evalObj]) => (
              <View
                key={key}
                style={[
                  styles.diagCard,
                  {
                    borderColor: evalObj.enabled
                      ? theme.colors.emerald[200]
                      : theme.colors.gray[200],
                    backgroundColor: evalObj.enabled
                      ? theme.colors.emerald[50]
                      : theme.colors.gray[50],
                  },
                ]}
              >
                <View style={styles.sectionHeader}>
                  <Text variant="label">{key}</Text>
                  <Badge
                    label={evalObj.enabled ? 'Access' : 'Denied'}
                    variant={evalObj.enabled ? 'success' : 'neutral'}
                  />
                </View>
                <Text variant="caption" color={theme.colors.gray[600]} style={{ marginTop: 4 }}>
                  Source: {evalObj.source} · Code: {evalObj.code}
                </Text>
                {evalObj.limit ? (
                  <Text variant="caption" weight="bold" color={theme.colors.indigo[600]}>
                    Limit: {evalObj.limit.value} {evalObj.limit.unit}
                  </Text>
                ) : null}
                {evalObj.message ? (
                  <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 4 }}>
                    {evalObj.message}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      {/* Assign Plan Modal */}
      <Modal
        visible={showAssignModal}
        onClose={() => setShowAssignModal(false)}
        title="Assign Plan"
        maxWidth={440}
      >
        <View style={{ gap: 12 }}>
          <Select
            label="Select Plan"
            placeholder="-- Select Plan --"
            value={planId}
            options={plans.filter((p) => p.isActive !== false).map((p) => ({ label: p.name, value: p.id }))}
            onChange={(val) => {
              setPlanId(val);
              setPlanPricingId('');
            }}
          />

          {selectedPlanObj ? (
            <Select
              label="Pricing Interval (Optional)"
              placeholder="-- No specific pricing attached --"
              value={planPricingId}
              options={[
                { label: 'No specific pricing attached', value: '' },
                ...(selectedPlanObj.pricing ?? [])
                  .filter((pr) => pr.isActive)
                  .map((pr) => ({
                    label: `${pr.interval} - ${pr.currency} ${pr.price}`,
                    value: pr.id,
                  })),
              ]}
              onChange={setPlanPricingId}
            />
          ) : null}

          <View style={styles.modeRow}>
            {(['Immediate', 'Schedule'] as const).map((mode) => (
              <Pressable
                key={mode}
                onPress={() => setActivationMode(mode)}
                style={[
                  styles.modeChip,
                  {
                    backgroundColor:
                      activationMode === mode ? theme.blue[50] : theme.colors.gray[50],
                    borderColor:
                      activationMode === mode ? theme.blue[500] : theme.colors.gray[200],
                  },
                ]}
              >
                <Text
                  variant="bodySmall"
                  weight="semibold"
                  color={activationMode === mode ? theme.blue[700] : theme.colors.gray[600]}
                >
                  {mode}
                </Text>
              </Pressable>
            ))}
          </View>

          {activationMode === 'Schedule' ? (
            <DatePickerField label="Effective Date" value={effectiveDate} onChange={setEffectiveDate} />
          ) : null}

          <Input
            label="Notes"
            multiline
            numberOfLines={2}
            placeholder="Reason for assignment..."
            value={assignNotes}
            onChangeText={setAssignNotes}
          />

          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={() => setShowAssignModal(false)}
              style={{ flex: 1 }}
            />
            <Button
              title={submitting ? 'Assigning...' : 'Assign Plan'}
              loading={submitting}
              onPress={handleAssignPlan}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>

      {/* Override Modal */}
      <Modal
        visible={showOverrideModal}
        onClose={() => setShowOverrideModal(false)}
        title="Add Feature Override"
        maxWidth={440}
      >
        <View style={{ gap: 12 }}>
          <Select
            label="Feature"
            placeholder="-- Select Feature --"
            searchable
            value={overrideFeatureId}
            options={features
              .filter((f) => f.isActive !== false)
              .map((f) => ({ label: f.name, value: f.id, subtitle: f.key }))}
            onChange={setOverrideFeatureId}
          />

          {selectedOverrideFeature && diagnostics?.evaluations?.[selectedOverrideFeature.key] ? (
            <Text variant="caption" color={theme.colors.gray[600]}>
              Current Inherited Value:{' '}
              {diagnostics.evaluations[selectedOverrideFeature.key]?.enabled
                ? 'Enabled'
                : 'Disabled'}
            </Text>
          ) : null}

          <Pressable
            onPress={() => setOverrideEnabled((p) => !p)}
            style={[
              styles.toggleBox,
              {
                borderColor: overrideEnabled ? theme.blue[300] : theme.colors.gray[200],
                backgroundColor: overrideEnabled ? theme.blue[50] : theme.colors.gray[50],
              },
            ]}
          >
            <Text variant="bodySmall" weight="semibold">
              {overrideEnabled ? 'Enabled for this school' : 'Disabled for this school'}
            </Text>
            <Badge
              label={overrideEnabled ? 'ON' : 'OFF'}
              variant={overrideEnabled ? 'success' : 'danger'}
            />
          </Pressable>

          <Input
            label="Custom Limit Value (Optional)"
            keyboardType="number-pad"
            placeholder="e.g. 1000"
            value={overrideLimit}
            onChangeText={setOverrideLimit}
          />

          <Input
            label="Reason (Audit Log)"
            required
            placeholder="Contract agreement, support ticket #123"
            value={overrideReason}
            onChangeText={setOverrideReason}
          />

          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={() => setShowOverrideModal(false)}
              style={{ flex: 1 }}
            />
            <Button
              title={submitting ? 'Saving...' : 'Save Override'}
              loading={submitting}
              onPress={handleCreateOverride}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>

      {/* Action Notes Modal */}
      <Modal
        visible={actionModal.open}
        onClose={() => setActionModal({ open: false, action: '', title: '' })}
        title={actionModal.title}
        maxWidth={400}
      >
        <View style={{ gap: 12 }}>
          <Input
            label="Reason / Notes"
            required
            multiline
            numberOfLines={3}
            placeholder="Enter reason for this action..."
            value={actionNotes}
            onChangeText={setActionNotes}
          />
          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={() => setActionModal({ open: false, action: '', title: '' })}
              style={{ flex: 1 }}
            />
            <Button
              title="Confirm"
              variant={actionModal.action === 'cancel' ? 'danger' : 'primary'}
              loading={submitting}
              onPress={handleActionSubmit}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(archiveTargetId)}
        title="Archive Feature Override"
        message="Archive this override? Evaluation will revert to the school's plan setting."
        confirmText="Archive"
        isLoading={submitting}
        onConfirm={handleArchiveOverride}
        onCancel={() => setArchiveTargetId(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  datesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  dateItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  historyRow: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  overrideRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  diagCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modeChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  toggleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
});
