import React from 'react';
import { StyleSheet, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { ArrowLeft, Layers } from 'lucide-react-native';
import { Badge, Button, Card, Text } from '@/components/primitives';
import { useTheme } from '@/theme/ThemeProvider';

export default function PhasePlaceholderScreen() {
  const theme = useTheme();
  const pathname = usePathname();

  return (
    <View style={styles.container}>
      <Card style={styles.card}>
        <View
          style={[
            styles.iconCircle,
            { backgroundColor: theme.blue[50], borderRadius: theme.radii.full },
          ]}
        >
          <Layers size={26} color={theme.blue[600]} />
        </View>
        <Badge label="Phase 1 Route Shell" variant="brand" style={{ marginBottom: 10 }} />
        <Text variant="h3" align="center">
          {pathname}
        </Text>
        <Text
          variant="bodySmall"
          align="center"
          color={theme.colors.gray[500]}
          style={{ marginTop: 6, marginBottom: 20 }}
        >
          This route is wired inside the protected App Shell and role navigation. Full screen parity
          will be built in Phases 3–5.
        </Text>
        <Button
          title="Back to Dashboard"
          variant="primary"
          onPress={() => router.replace('/')}
          leftIcon={<ArrowLeft size={16} color={theme.colors.white} />}
        />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
  },
  iconCircle: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
});
