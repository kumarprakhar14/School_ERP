import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { formatDateIST, toISTDateString, type SchoolItem } from '@schoolchakra/shared';
import { AlertCircle, Building2, Calendar, Users } from 'lucide-react-native';
import { Badge, Button, Card, Text } from '@/components/primitives';
import { EmptyState } from '@/components/ui/EmptyState';
import { FoldToggle } from '@/components/ui/FoldToggle';
import { PageHeader } from '@/components/ui/PageHeader';
import { CardGridSkeleton } from '@/components/ui/Skeleton';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, screenLayout, spacing } from '@/theme/tokens';

const SCHOOL_FOLD_COUNT = 6;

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
  const [loadError, setLoadError] = useState(false);
  const [isSchoolsExpanded, setIsSchoolsExpanded] = useState(false);

  const loadSchools = useCallback(async () => {
    try {
      const res = await apis.schools.list();
      setSchools(res.data ?? []);
      setLoadError(false);
    } catch {
      setLoadError(true);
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
        if (active) {
          setSchools(res.data ?? []);
          setLoadError(false);
        }
      } catch {
        if (active) {
          setLoadError(true);
          triggerToast('Failed to load tenant schools', 'error');
        }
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
      <PageHeader
        title="Super Admin Dashboard"
        subtitle="Overview of all tenant schools, active subscriptions, and enrollment counts."
        actions={
          <Button
            title="All Schools"
            size="sm"
            variant="secondary"
            onPress={() => router.push('/super-admin/schools')}
          />
        }
      />

      {loading ? (
        <CardGridSkeleton count={6} />
      ) : loadError ? (
        <EmptyState
          icon={AlertCircle}
          variant="error"
          title="Couldn't load tenant schools"
          description="Check your connection and try again."
          onRetry={() => void loadSchools()}
        />
      ) : schools.length === 0 ? (
        <EmptyState
          icon={Building2}
          variant="first-use"
          title="No schools onboarded yet"
          description="Add a tenant school from the Schools page to start managing subscriptions."
        />
      ) : (
        <View>
          <View style={{ gap: theme.spacing[3] }}>
            {(isSchoolsExpanded ? schools : schools.slice(0, SCHOOL_FOLD_COUNT)).map((school) => {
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
                      <View style={{ flex: 1, marginLeft: theme.spacing[3] }}>
                        <View style={styles.titleLine}>
                          <Text variant="h4" style={{ flexShrink: 1 }}>
                            {school.name}
                          </Text>
                          <Badge label={`Code: ${school.code}`} variant="brand" />
                        </View>
                        <Text
                          variant="caption"
                          color={theme.semantic.textMuted}
                          numberOfLines={1}
                          style={{ marginTop: theme.spacing[1] }}
                        >
                          {school.settings?.description || 'No description provided.'}
                        </Text>
                      </View>
                    </View>

                    <View style={[styles.validRow, { backgroundColor: theme.semantic.surfaceSubtle }]}>
                      <Calendar size={15} color={theme.semantic.textSubtle} />
                      <Text variant="caption" weight="semibold" color={theme.semantic.textSecondary}>
                        Valid till: {formatDateIST(school.validUntil)}
                      </Text>
                    </View>

                    <View style={[styles.footerRow, { borderTopColor: theme.semantic.borderSubtle }]}>
                      <View style={styles.usersWrap}>
                        <Users size={15} color={theme.blue[500]} />
                        <Text variant="bodySmall" weight="semibold" color={theme.semantic.textSecondary}>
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
          <FoldToggle
            isExpanded={isSchoolsExpanded}
            onToggle={() => setIsSchoolsExpanded((prev) => !prev)}
            totalCount={schools.length}
            visibleCount={SCHOOL_FOLD_COUNT}
            noun="schools"
          />
        </View>
      )}
    </ScrollView>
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
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconWrap: {
    width: 46,
    height: 46,
    borderRadius: radii.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing[2],
  },
  validRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    padding: spacing[2.5],
    borderRadius: radii.lg,
    marginTop: spacing[3],
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: spacing[3],
    marginTop: spacing[3],
  },
  usersWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1.5],
  },
});
