import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import type { FeatureItem } from '@schoolchakra/shared';
import { AlertCircle, Edit2, Plus, Shield, Trash2 } from 'lucide-react-native';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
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

const FEATURE_FOLD_COUNT = 8;

export default function FeaturesRegistryScreen() {
  const theme = useTheme();
  const [features, setFeatures] = useState<FeatureItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [filterCategory, setFilterCategory] = useState('All');
  const [isFeaturesExpanded, setIsFeaturesExpanded] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FeatureItem | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [categoryInput, setCategoryInput] = useState('');
  const [descriptionInput, setDescriptionInput] = useState('');
  const [iconInput, setIconInput] = useState('');
  const [displayOrder, setDisplayOrder] = useState('0');
  const [isCore, setIsCore] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<FeatureItem | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadFeatures = useCallback(async () => {
    try {
      const data = await apis.features.list();
      setFeatures(data ?? []);
      setLoadError(false);
    } catch {
      setLoadError(true);
      triggerToast('Failed to load features', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const data = await apis.features.list();
        if (active) {
          setFeatures(data ?? []);
          setLoadError(false);
        }
      } catch {
        if (active) {
          setLoadError(true);
          triggerToast('Failed to load features', 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(features.map((f) => f.category).filter(Boolean)))],
    [features]
  );

  const filteredFeatures = useMemo(
    () =>
      filterCategory === 'All'
        ? features
        : features.filter((f) => f.category === filterCategory),
    [features, filterCategory]
  );

  const openModal = (feature?: FeatureItem) => {
    if (feature) {
      setEditing(feature);
      setKeyInput(feature.key);
      setNameInput(feature.name);
      setCategoryInput(feature.category);
      setDescriptionInput(feature.description || '');
      setIconInput(feature.icon || '');
      setDisplayOrder(String(feature.displayOrder ?? 0));
      setIsCore(Boolean(feature.isCore));
      setIsActive(feature.isActive !== false);
    } else {
      setEditing(null);
      setKeyInput('');
      setNameInput('');
      setCategoryInput('');
      setDescriptionInput('');
      setIconInput('');
      setDisplayOrder(String(features.length + 1));
      setIsCore(false);
      setIsActive(true);
    }
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!keyInput.trim() || !nameInput.trim() || !categoryInput.trim()) {
      triggerToast('Key, Name, and Category are required', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        key: keyInput.trim(),
        name: nameInput.trim(),
        category: categoryInput.trim(),
        description: descriptionInput.trim(),
        icon: iconInput.trim(),
        displayOrder: Number.parseInt(displayOrder, 10) || 0,
        isCore,
        isActive,
      };
      if (editing) {
        await apis.features.update(editing.id, payload);
        triggerToast('Feature updated', 'success');
      } else {
        await apis.features.create(payload);
        triggerToast('Feature created', 'success');
      }
      setModalOpen(false);
      await loadFeatures();
    } catch (err: unknown) {
      const data = (err as { response?: { data?: { error?: string; message?: string } } })?.response
        ?.data;
      triggerToast(data?.error || data?.message || 'Failed to save feature', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await apis.features.remove(deleteTarget.id);
      triggerToast('Feature deleted', 'success');
      setDeleteTarget(null);
      await loadFeatures();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to delete feature';
      triggerToast(msg, 'error');
      setDeleteTarget(null);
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
              void loadFeatures();
            }}
            colors={[theme.blue[600]]}
          />
        }
      >
        <PageHeader
          title="Features Registry"
          subtitle="Master list of sellable modules and add-ons."
          actions={
            <Button
              title="New Feature"
              size="sm"
              leftIcon={<Plus size={16} color={theme.colors.white} />}
              onPress={() => openModal()}
            />
          }
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow}>
          {categories.map((cat) => {
            const active = filterCategory === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setFilterCategory(cat)}
                style={[
                  styles.catChip,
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
                  {cat}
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
            title="Couldn't load features"
            description="Check your connection and try again."
            onRetry={() => void loadFeatures()}
          />
        ) : filteredFeatures.length === 0 ? (
          filterCategory !== 'All' ? (
            <EmptyState
              icon={Shield}
              variant="no-results"
              title="No features found"
              description="No features match this category."
              action={
                <Button
                  title="Show all categories"
                  size="sm"
                  variant="secondary"
                  onPress={() => setFilterCategory('All')}
                />
              }
            />
          ) : (
            <EmptyState
              icon={Shield}
              variant="first-use"
              title="No features registered"
              description="Add sellable modules and add-ons to the master registry."
            />
          )
        ) : (
          <View>
            <View style={{ gap: theme.spacing[2.5] }}>
              {(isFeaturesExpanded
                ? filteredFeatures
                : filteredFeatures.slice(0, FEATURE_FOLD_COUNT)
              ).map((f) => (
                <Card key={f.id}>
                  <View style={styles.headerRow}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.titleRow}>
                        <Text variant="h4">{f.name}</Text>
                        {f.isCore ? <Badge label="Core" variant="brand" /> : null}
                        <Badge
                          label={f.isActive === false ? 'Inactive' : 'Active'}
                          variant={f.isActive === false ? 'neutral' : 'success'}
                        />
                      </View>
                      <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[0.5] }}>
                        {f.key} · {f.category}
                      </Text>
                      {f.description ? (
                        <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[1] }}>
                          {f.description}
                        </Text>
                      ) : null}
                    </View>

                    <View style={styles.iconActions}>
                      <Pressable
                        onPress={() => openModal(f)}
                        style={[styles.miniBtn, { backgroundColor: theme.blue[50] }]}
                      >
                        <Edit2 size={15} color={theme.blue[600]} />
                      </Pressable>
                      {!f.isCore ? (
                        <Pressable
                          onPress={() => setDeleteTarget(f)}
                          style={[styles.miniBtn, { backgroundColor: theme.colors.red[50] }]}
                        >
                          <Trash2 size={15} color={theme.colors.red[600]} />
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                </Card>
              ))}
            </View>
            <FoldToggle
              isExpanded={isFeaturesExpanded}
              onToggle={() => setIsFeaturesExpanded((prev) => !prev)}
              totalCount={filteredFeatures.length}
              visibleCount={FEATURE_FOLD_COUNT}
              noun="features"
            />
          </View>
        )}
      </ScrollView>

      <Modal
        visible={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Feature' : 'Create Feature'}
        maxWidth={450}
      >
        <View style={{ gap: theme.spacing[3] }}>
          <Input
            label="Unique Key"
            required
            editable={!editing}
            autoCapitalize="none"
            placeholder="e.g. attendance"
            value={keyInput}
            onChangeText={(t) => setKeyInput(t.toLowerCase().replace(/[^a-z0-9_.-]/g, ''))}
          />
          <Input
            label="Display Name"
            required
            placeholder="e.g. Attendance Management"
            value={nameInput}
            onChangeText={setNameInput}
          />
          <Input
            label="Category"
            required
            placeholder="e.g. Academic, Administration"
            value={categoryInput}
            onChangeText={setCategoryInput}
          />
          <Input
            label="Description"
            multiline
            numberOfLines={2}
            value={descriptionInput}
            onChangeText={setDescriptionInput}
          />
          <View style={styles.twoCol}>
            <View style={{ flex: 1 }}>
              <Input
                label="Icon (Optional)"
                value={iconInput}
                onChangeText={setIconInput}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Input
                label="Display Order"
                keyboardType="number-pad"
                value={displayOrder}
                onChangeText={setDisplayOrder}
              />
            </View>
          </View>

          <View style={{ gap: theme.spacing[2] }}>
            <Pressable
              onPress={() => setIsCore((p) => !p)}
              style={[
                styles.toggleBox,
                {
                  borderColor: isCore ? theme.colors.indigo[600] : theme.semantic.border,
                  backgroundColor: isCore ? theme.colors.indigo[50] : theme.semantic.surfaceSubtle,
                },
              ]}
            >
              <View style={{ flex: 1, marginRight: theme.spacing[2] }}>
                <Text variant="bodySmall" weight="semibold">
                  Core Infrastructure
                </Text>
                <Text variant="caption" color={theme.semantic.textMuted}>
                  Mandatory feature that cannot be disabled
                </Text>
              </View>
              <Badge label={isCore ? 'YES' : 'NO'} variant={isCore ? 'brand' : 'neutral'} />
            </Pressable>

            <Pressable
              onPress={() => setIsActive((p) => !p)}
              style={[
                styles.toggleBox,
                {
                  borderColor: isActive ? theme.colors.emerald[200] : theme.semantic.border,
                  backgroundColor: isActive ? theme.colors.emerald[50] : theme.semantic.surfaceSubtle,
                },
              ]}
            >
              <Text variant="bodySmall" weight="semibold">
                Active (Available for mapping)
              </Text>
              <Badge label={isActive ? 'YES' : 'NO'} variant={isActive ? 'success' : 'neutral'} />
            </Pressable>
          </View>

          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={() => setModalOpen(false)}
              style={{ flex: 1 }}
            />
            <Button
              title={submitting ? 'Saving...' : 'Save Feature'}
              loading={submitting}
              onPress={handleSave}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete Feature"
        message={`Are you sure you want to delete ${deleteTarget?.name}?`}
        confirmText="Delete"
        isLoading={submitting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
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
  catRow: {
    gap: spacing[2],
  },
  catChip: {
    paddingHorizontal: spacing[3.5],
    paddingVertical: spacing[2],
    borderRadius: radii.full,
    borderWidth: 1,
  },
  center: {
    paddingVertical: spacing[12],
    alignItems: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1.5],
    flexWrap: 'wrap',
  },
  iconActions: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  miniBtn: {
    padding: spacing[2],
    borderRadius: radii.md,
  },
  twoCol: {
    flexDirection: 'row',
    gap: spacing[2.5],
  },
  toggleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing[2.5],
    marginTop: spacing[1],
  },
});
