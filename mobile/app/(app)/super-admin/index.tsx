import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { formatDateIST, toISTDateString, type SchoolItem } from '@schoolchakra/shared';
import { Building2, Calendar, Users } from 'lucide-react-native';
import { Badge, Button, Card, Text } from '@/components/primitives';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';

function resolveSchoolStatus(school: SchoolItem): {
  label: string;
  variant: 'neutral' | 'danger' | 'success';
} {
  if (school.isArchived) return { label: 'Archived', variant: 'neutral' };
  const todayIST = toISTDateString();
  const validIST = toISTDateString(school.validUntil);
  if (validIST < todayIST || new Date(school.validUntil).getTime() < Date.now()) {
    return { label: 'Expired', variant: 'danger' };
  }
  if (school.status === 'INACTIVE') return { label: 'Inactive', variant: 'danger' };
  return { label: 'Active', variant: 'success' };
}

export default function SuperAdminDashboardScreen() {
  const theme = useTheme();
  const [schools, setSchools] = useState<SchoolItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadSchools = useCallback(async () => {
    try {
      const res = await apis.schools.list();
      setSchools(res.data ?? []);
    } catch {
      triggerToast('Failed to load tenant schools', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await apis.schools.list();
        if (active) setSchools(res.data ?? []);
      } catch {
        if (active) triggerToast('Failed to load tenant schools', 'error');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void loadSchools();
          }}
          colors={[theme.blue[600]]}
        />
      }
    >
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text variant="h2">Super Admin Dashboard</Text>
          <Text variant="caption" color={theme.colors.gray[500]} style={{ marginTop: 2 }}>
            Overview of all tenant schools and their subscriptions
          </Text>
        </View>
        <Button
          title="All Schools"
          size="sm"
          variant="secondary"
          onPress={() => router.push('/super-admin/schools')}
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.blue[600]} />
        </View>
      ) : schools.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 32 }}>
          <Building2 size={34} color={theme.colors.gray[300]} />
          <Text variant="bodySmall" color={theme.colors.gray[500]} style={{ marginTop: 10 }}>
            No schools registered yet.
          </Text>
        </Card>
      ) : (
        <View style={{ gap: 12 }}>
          {schools.map((school) => {
            const status = resolveSchoolStatus(school);
            return (
              <Pressable
                key={school.id}
                onPress={() => router.push(`/super-admin/schools/${school.id}` as never)}
                accessibilityRole="button"
                accessibilityLabel={`Open ${school.name}`}
              >
                <Card>
                  <View style={styles.topRow}>
                    <View
                      style={[
                        styles.iconWrap,
                        { backgroundColor: theme.blue[50], borderColor: theme.blue[100] },
                      ]}
                    >
                      <Building2 size={22} color={theme.blue[600]} />
                    </View>
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <View style={styles.titleLine}>
                        <Text variant="h4" style={{ flexShrink: 1 }}>
                          {school.name}
                        </Text>
                        <Badge label={`Code: ${school.code}`} variant="brand" />
                      </View>
                      <Text
                        variant="caption"
                        color={theme.colors.gray[500]}
                        numberOfLines={1}
                        style={{ marginTop: 4 }}
                      >
                        {school.settings?.description || 'No description provided.'}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.validRow, { backgroundColor: theme.colors.gray[50] }]}>
                    <Calendar size={15} color={theme.colors.gray[400]} />
                    <Text variant="caption" weight="semibold" color={theme.colors.gray[700]}>
                      Valid till: {formatDateIST(school.validUntil)}
                    </Text>
                  </View>

                  <View style={[styles.footerRow, { borderTopColor: theme.colors.gray[100] }]}>
                    <View style={styles.usersWrap}>
                      <Users size={15} color={theme.blue[500]} />
                      <Text variant="bodySmall" weight="semibold" color={theme.colors.gray[700]}>
                        {school._count?.users ?? 0} Users
                      </Text>
                    </View>
                    <Badge label={status.label} variant={status.variant} />
                  </View>
                </Card>
              </Pressable>
            );
          })}
        </View>
      )}
    </ScrollView>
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
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconWrap: {
    width: 46,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  validRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    marginTop: 12,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 12,
    marginTop: 12,
  },
  usersWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
});
