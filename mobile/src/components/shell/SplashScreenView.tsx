import React from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';
import { Wordmark } from '@/components/Wordmark';
import { Text } from '@/components/primitives';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

export function SplashScreenView({ message = 'Loading your workspace...' }: { message?: string }) {
  const theme = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.semantic.background }]}>
      <Image
        source={require('../../../assets/images/App_logo_light.png')}
        style={styles.logo}
        resizeMode="contain"
      />
      <Wordmark fontSize={theme.typography.sizes['2xl']} style={{ marginTop: theme.spacing[4] }} />
      <ActivityIndicator
        size="large"
        color={theme.blue[600]}
        style={{ marginTop: theme.spacing[6] }}
      />
      <Text variant="caption" style={{ marginTop: theme.spacing[3] }}>
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing[6],
  },
  logo: {
    width: spacing[16],
    height: spacing[16],
  },
});
