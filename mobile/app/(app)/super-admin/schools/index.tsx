import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { formatDateIST, toISTDateString, type SchoolItem } from '@schoolchakra/shared';
import { Building2, ChevronRight, Plus, Users } from 'lucide-react-native';
import { Badge, Button, Card, Input, Modal, Text } from '@/components/primitives';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';

const SWATCH_COLORS = ['#3b82f6', '#10b981', '#dc2626', '#7c3aed', '#d97706', '#0f766e'];

export default function SchoolsManagementScreen() {
  const theme = useTheme();
  const [schools, setSchools] = useState<SchoolItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [showAddModal, setShowAddModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [validUntil, setValidUntil] = useState(toISTDateString());
  const [themeColor, setThemeColor] = useState('#3b82f6');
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
    } catch {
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
      } catch {
        if (active) triggerToast('Failed to load schools', 'error');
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
    setThemeColor('#3b82f6');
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
        themeColor: themeColor.trim() || '#3b82f6',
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
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text variant="h2">Schools Directory</Text>
            <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 2 }}>
              Detailed management of all tenant schools
            </Text>
          </View>
          <Button
            title="Add School"
            size="sm"
            leftIcon={<Plus size={16} color={theme.colors.white} />}
            onPress={() => setShowAddModal(true)}
          />
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={theme.blue[600]} />
          </View>
        ) : schools.length === 0 ? (
          <Card style={{ alignItems: 'center', paddingVertical: 32 }}>
            <Building2 size={36} color={theme.colors.gray[300]} />
            <Text variant="bodySmall" color={theme.colors.gray[500]} style={{ marginTop: 10 }}>
              No schools found. Add a school to get started.
            </Text>
          </Card>
        ) : (
          <View style={{ gap: 10 }}>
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
                      <View style={{ flex: 1, marginLeft: 12 }}>
                        <Text variant="h4">{school.name}</Text>
                        <Text variant="caption" color={theme.colors.gray[500]} numberOfLines={1}>
                          Code: {school.code} · {school.settings?.description || 'No description'}
                        </Text>
                      </View>
                      <ChevronRight size={18} color={theme.colors.gray[400]} />
                    </View>

                    <View style={[styles.metaGrid, { borderTopColor: theme.colors.gray[100] }]}>
                      <View>
                        <Text variant="caption" color={theme.colors.gray[400]}>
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
                        <Text variant="caption" color={theme.colors.gray[400]}>
                          Valid Until
                        </Text>
                        <Text variant="caption" weight="semibold" style={{ marginTop: 2 }}>
                          {formatDateIST(school.validUntil)}
                        </Text>
                      </View>

                      <View style={{ alignItems: 'flex-end', gap: 4 }}>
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
        <View style={{ gap: 12 }}>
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
            <Text variant="label" style={{ marginBottom: 6 }}>
              Theme Color
            </Text>
            <View style={styles.swatchRow}>
              {SWATCH_COLORS.map((hex) => (
                <Pressable
                  key={hex}
                  onPress={() => setThemeColor(hex)}
                  style={[
                    styles.swatch,
                    {
                      backgroundColor: hex,
                      borderColor: themeColor.toLowerCase() === hex ? theme.colors.gray[900] : 'transparent',
                    },
                  ]}
                />
              ))}
            </View>
            <Input
              value={themeColor}
              onChangeText={setThemeColor}
              placeholder="#3b82f6"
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

          <View style={[styles.dividerSection, { borderTopColor: theme.colors.gray[100] }]}>
            <Text variant="label" weight="bold" style={{ marginBottom: 10 }}>
              Initial Admin User (Optional)
            </Text>
            <View style={{ gap: 10 }}>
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
              <Text variant="caption" color={theme.colors.gray[500]}>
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
    padding: 16,
    paddingBottom: 32,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  center: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 12,
    marginTop: 12,
  },
  usersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  swatchRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 8,
  },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
  },
  dividerSection: {
    borderTopWidth: 1,
    paddingTop: 14,
    marginTop: 4,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
});
