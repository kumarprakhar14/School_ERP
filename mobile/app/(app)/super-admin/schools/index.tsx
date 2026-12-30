import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { router } from 'expo-router';
import {
  DEFAULT_SCHOOL_THEME_COLOR,
  THEME_COLOR_PRESETS,
  formatDateIST,
  toISTDateString,
  type SchoolItem,
} from '@schoolchakra/shared';
import { AlertCircle, Building2, ChevronRight, Plus, Users } from 'lucide-react-native';
import { Badge, Button, Card, Input, Modal, Text } from '@/components/primitives';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { CardGridSkeleton } from '@/components/ui/Skeleton';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, screenLayout, spacing } from '@/theme/tokens';

export default function SchoolsManagementScreen() {
  const theme = useTheme();
  const [schools, setSchools] = useState<SchoolItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [showAddModal, setShowAddModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [validUntil, setValidUntil] = useState(toISTDateString());
  const [themeColor, setThemeColor] = useState(DEFAULT_SCHOOL_THEME_COLOR);
  const [description, setDescription] = useState('');
  const [adminName, setAdminName] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const loadSchools = useCallback(async (pageNum: number, append: boolean) => {
    if (append) setLoadingMore(true);
    else if (pageNum === 1) setLoading(true);
    try {
      const res = await apis.schools.list({
        includeArchived: true,
        page: pageNum,
        limit: 20,
      });
      setSchools((prev) => (append ? [...prev, ...(res.data ?? [])] : (res.data ?? [])));
      setPage(pageNum);
      setTotalPages(res.pagination?.totalPages ?? 1);
      setLoadError(false);
    } catch {
      setLoadError(true);
      triggerToast('Failed to load schools', 'error');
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
        const res = await apis.schools.list({
          includeArchived: true,
          page: 1,
          limit: 20,
        });
        if (!active) return;
        setSchools(res.data ?? []);
        setPage(1);
        setTotalPages(res.pagination?.totalPages ?? 1);
        setNowMs(Date.now());
        setLoadError(false);
      } catch {
        if (active) {
          setLoadError(true);
          triggerToast('Failed to load schools', 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const resetForm = () => {
    setName('');
    setCode('');
    setValidUntil(toISTDateString());
    setThemeColor(DEFAULT_SCHOOL_THEME_COLOR);
    setDescription('');
    setAdminName('');
    setAdminPassword('');
  };

  const handleAddSubmit = async () => {
    if (!name.trim() || !code.trim() || !validUntil.trim()) {
      triggerToast('School Name, Code, and Valid Until are required', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await apis.schools.create({
        name: name.trim(),
        code: code.trim(),
        validUntil: validUntil.trim(),
        themeColor: themeColor.trim() || DEFAULT_SCHOOL_THEME_COLOR,
        description: description.trim() || undefined,
        adminName: adminName.trim() || undefined,
        adminPassword: adminPassword.trim() || undefined,
      });
      triggerToast('School created successfully', 'success');
      setShowAddModal(false);
      resetForm();
      await loadSchools(1, false);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to create school';
      triggerToast(msg, 'error');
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
              void loadSchools(1, false);
            }}
            colors={[theme.blue[600]]}
          />
        }
      >
        <PageHeader
          title="Schools Directory"
          subtitle="Detailed management of all tenant schools."
          actions={
            <Button
              title="Add School"
              size="sm"
              leftIcon={<Plus size={16} color={theme.colors.white} />}
              onPress={() => setShowAddModal(true)}
            />
          }
        />

        {loading ? (
          <CardGridSkeleton count={6} />
        ) : loadError ? (
          <EmptyState
            icon={AlertCircle}
            variant="error"
            title="Couldn't load schools"
            description="Check your connection and try again."
            onRetry={() => void loadSchools(1, false)}
          />
        ) : schools.length === 0 ? (
          <EmptyState
            icon={Building2}
            variant="first-use"
            title="No schools found"
            description="Tap Add School to onboard your first tenant campus."
          />
        ) : (
          <View style={{ gap: theme.spacing[2.5] }}>
            {schools.map((school) => {
              const isValidSub = new Date(school.validUntil).getTime() > nowMs;
              return (
                <Pressable
                  key={school.id}
                  onPress={() => router.push(`/super-admin/schools/${school.id}` as never)}
                  accessibilityRole="button"
                  accessibilityLabel={`Manage ${school.name}`}
                >
                  <Card>
                    <View style={styles.cardTop}>
                      <View
                        style={[
                          styles.iconBox,
                          { backgroundColor: theme.blue[50], borderColor: theme.blue[100] },
                        ]}
                      >
                        <Building2 size={20} color={theme.blue[600]} />
                      </View>
                      <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
                        <Text variant="h4">{school.name}</Text>
                        <Text variant="caption" color={theme.semantic.textMuted} numberOfLines={1}>
                          Code: {school.code} · {school.settings?.description || 'No description'}
                        </Text>
                      </View>
                      <ChevronRight size={18} color={theme.semantic.textSubtle} />
                    </View>

                    <View style={[styles.metaGrid, { borderTopColor: theme.semantic.borderSubtle }]}>
                      <View>
                        <Text variant="caption" color={theme.semantic.textSubtle}>
                          Users
                        </Text>
                        <View style={styles.usersRow}>
                          <Users size={14} color={theme.blue[500]} />
                          <Text variant="bodySmall" weight="bold">
                            {school._count?.users ?? 0}
                          </Text>
                        </View>
                      </View>

                      <View>
                        <Text variant="caption" color={theme.semantic.textSubtle}>
                          Valid Until
                        </Text>
                        <Text variant="caption" weight="semibold" style={{ marginTop: theme.spacing[0.5] }}>
                          {formatDateIST(school.validUntil)}
                        </Text>
                      </View>

                      <View style={{ alignItems: 'flex-end', gap: theme.spacing[1] }}>
                        <Badge
                          label={isValidSub ? 'Valid Sub' : 'Expired Sub'}
                          variant={isValidSub ? 'brand' : 'danger'}
                        />
                        {school.isArchived ? (
                          <Badge label="Archived" variant="neutral" />
                        ) : school.status === 'INACTIVE' ? (
                          <Badge label="Inactive" variant="danger" />
                        ) : (
                          <Badge label="Active" variant="success" />
                        )}
                      </View>
                    </View>
                  </Card>
                </Pressable>
              );
            })}

            {page < totalPages ? (
              <Button
                title={loadingMore ? 'Loading...' : 'Load More Schools'}
                variant="secondary"
                loading={loadingMore}
                onPress={() => void loadSchools(page + 1, true)}
              />
            ) : null}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={showAddModal}
        onClose={() => {
          if (!submitting) setShowAddModal(false);
        }}
        title="Add New School"
        maxWidth={460}
      >
        <View style={{ gap: theme.spacing[3] }}>
          <Input
            label="School Name"
            required
            placeholder="e.g. Springfield High"
            value={name}
            onChangeText={setName}
          />
          <Input
            label="School Code (Numeric)"
            required
            keyboardType="number-pad"
            placeholder="e.g. 660"
            value={code}
            onChangeText={setCode}
          />
          <DatePickerField
            label="Valid Until *"
            value={validUntil}
            minDate={toISTDateString()}
            onChange={setValidUntil}
          />

          <View>
            <Text variant="label" style={{ marginBottom: theme.spacing[1.5] }}>
              Theme Color
            </Text>
            <View style={styles.swatchRow}>
              {THEME_COLOR_PRESETS.map((preset) => (
                <Pressable
                  key={preset.value}
                  onPress={() => setThemeColor(preset.value)}
                  accessibilityRole="button"
                  accessibilityLabel={`${preset.name} (${preset.value})`}
                  style={[
                    styles.swatch,
                    {
                      backgroundColor: preset.value,
                      borderColor:
                        themeColor.toLowerCase() === preset.value
                          ? theme.semantic.textPrimary
                          : 'transparent',
                    },
                  ]}
                />
              ))}
            </View>
            <Input
              value={themeColor}
              onChangeText={setThemeColor}
              placeholder={DEFAULT_SCHOOL_THEME_COLOR}
              autoCapitalize="none"
            />
          </View>

          <Input
            label="Description (Optional)"
            multiline
            numberOfLines={2}
            placeholder="Short description..."
            value={description}
            onChangeText={setDescription}
          />

          <View style={[styles.dividerSection, { borderTopColor: theme.semantic.borderSubtle }]}>
            <Text variant="label" weight="bold" style={{ marginBottom: theme.spacing[2.5] }}>
              Initial Admin User (Optional)
            </Text>
            <View style={{ gap: theme.spacing[2.5] }}>
              <Input
                label="Admin Name"
                placeholder="e.g. John Doe"
                value={adminName}
                onChangeText={setAdminName}
              />
              <Input
                label="Password"
                secureTextEntry
                placeholder="••••••••"
                value={adminPassword}
                onChangeText={setAdminPassword}
              />
              <Text variant="caption" color={theme.semantic.textMuted}>
                The admin ERP ID is generated automatically from the school code (e.g.{' '}
                {code.trim() || 'XXX'}001).
              </Text>
            </View>
          </View>

          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={() => setShowAddModal(false)}
              disabled={submitting}
              style={{ flex: 1 }}
            />
            <Button
              title={submitting ? 'Creating...' : 'Create School'}
              loading={submitting}
              disabled={submitting}
              onPress={handleAddSubmit}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>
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
    gap: spacing[3],
  },
  center: {
    paddingVertical: spacing[12],
    alignItems: 'center',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: spacing[3],
    marginTop: spacing[3],
  },
  usersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
    marginTop: spacing[0.5],
  },
  swatchRow: {
    flexDirection: 'row',
    gap: spacing[2.5],
    marginBottom: spacing[2],
  },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: radii.full,
    borderWidth: 2,
  },
  dividerSection: {
    borderTopWidth: 1,
    paddingTop: spacing[3.5],
    marginTop: spacing[1],
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing[2.5],
    marginTop: spacing[1.5],
  },
});
