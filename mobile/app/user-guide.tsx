import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ArrowLeft, BookOpen } from 'lucide-react-native';
import { Badge, Button, Card, Text } from '@/components/primitives';
import { useAuthStore } from '@/lib/auth';
import { useTheme } from '@/theme/ThemeProvider';

const ROLE_GUIDES = [
  {
    role: 'School Admin',
    summary: 'Manage users, bulk imports, academic calendar, classes/sections, fees, and reports.',
  },
  {
    role: 'Teacher',
    summary: 'Mark student attendance, inspect timetables, and publish or grade class assignments.',
  },
  {
    role: 'Student / Parent',
    summary: 'View attendance, timetable schedules, assignments, fee invoices, and UPI payment options.',
  },
  {
    role: 'Accounts',
    summary: 'Track collections, issue invoices, record cash/offline payments, and verify UPI receipts.',
  },
];

export default function UserGuideScreen() {
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.colors.gray[50] }]}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.topBar}>
          <Button
            title={user ? 'Back to Dashboard' : 'Back to Sign In'}
            variant="secondary"
            size="sm"
            onPress={() => (router.canGoBack() ? router.back() : router.replace(user ? '/' : '/login'))}
            leftIcon={<ArrowLeft size={16} color={theme.colors.gray[700]} />}
          />
        </View>

        <View style={styles.hero}>
          <View
            style={[
              styles.iconBox,
              { backgroundColor: theme.blue[100], borderRadius: theme.radii.xl },
            ]}
          >
            <BookOpen size={24} color={theme.blue[700]} />
          </View>
          <Text variant="h2" style={{ marginTop: theme.spacing[3] }}>
            SchoolChakra User Guide
          </Text>
          <Text variant="bodySmall" style={{ marginTop: theme.spacing[1.5] }}>
            Quick orientation by role. Detailed interactive guides ship in Phase 5.
          </Text>
        </View>

        <View style={{ gap: theme.spacing[3] }}>
          {ROLE_GUIDES.map((item) => (
            <Card key={item.role} accentLeft>
              <Badge label={item.role} variant="brand" style={{ marginBottom: 8 }} />
              <Text variant="bodySmall" color={theme.colors.gray[700]}>
                {item.summary}
              </Text>
            </Card>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  container: {
    padding: 16,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row',
    marginBottom: 20,
  },
  hero: {
    marginBottom: 20,
  },
  iconBox: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
