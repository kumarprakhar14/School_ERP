import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AlertTriangle, RefreshCw } from 'lucide-react-native';
import { Button, Card, Text } from '@/components/primitives';
import { colors, radii, semanticColors, spacing } from '@/theme/tokens';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary caught an error', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  override render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <Card style={styles.card}>
            <View style={styles.iconCircle}>
              <AlertTriangle size={28} color={colors.red[600]} />
            </View>
            <Text variant="h3" align="center" style={{ marginBottom: spacing[2] }}>
              Something went wrong
            </Text>
            <Text
              variant="bodySmall"
              align="center"
              color={semanticColors.textMuted}
              style={{ marginBottom: spacing[5] }}
            >
              A critical error occurred while rendering this screen. Please try again.
            </Text>

            {__DEV__ && this.state.error ? (
              <View style={styles.devBox}>
                <Text variant="caption" weight="bold" color={colors.red[600]}>
                  {this.state.error.message}
                </Text>
              </View>
            ) : null}

            <Button
              title="Try Again"
              variant="primary"
              onPress={this.handleReset}
              leftIcon={<RefreshCw size={16} color={colors.white} />}
            />
          </Card>
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing[6],
    backgroundColor: semanticColors.background,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: radii.full,
    backgroundColor: colors.red[100],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing[4],
  },
  devBox: {
    width: '100%',
    backgroundColor: semanticColors.surfaceSubtle,
    borderColor: semanticColors.border,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing[3],
    marginBottom: spacing[4],
  },
});
