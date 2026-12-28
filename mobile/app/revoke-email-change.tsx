import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  toISTDateParts,
  type ValidateEmailChangeRevokeTokenResponse,
} from '@schoolchakra/shared';
import { AlertCircle, CheckCircle2, Clock, ShieldAlert } from 'lucide-react-native';
import { Button, Card, Text } from '@/components/primitives';
import { Wordmark } from '@/components/Wordmark';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, spacing } from '@/theme/tokens';

const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

function formatTimestampIST(isoString?: string | null): string {
  if (!isoString) return '';
  const parts = toISTDateParts(isoString);
  if (!parts) return '';
  const monthName = MONTHS_SHORT[parts.month - 1] ?? '';
  const period = parts.hours24 >= 12 ? 'PM' : 'AM';
  const h12 = String(parts.hours24 % 12 || 12).padStart(2, '0');
  const min = String(parts.minutes).padStart(2, '0');
  return `${parts.day} ${monthName} ${parts.year}, ${h12}:${min} ${period} IST`;
}

export default function RevokeEmailChangeScreen() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ token?: string }>();
  const token = typeof params.token === 'string' ? params.token.trim() : '';

  const [status, setStatus] = useState<'validating' | 'invalid' | 'valid' | 'success'>(
    token ? 'validating' : 'invalid'
  );
  const [errorCode, setErrorCode] = useState(token ? '' : 'TOKEN_INVALID');
  const [errorMessage, setErrorMessage] = useState(
    token ? '' : 'This revoke link is invalid or missing a token.'
  );
  const [meta, setMeta] = useState<ValidateEmailChangeRevokeTokenResponse | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    void (async () => {
      try {
        const data = await apis.auth.validateEmailChangeRevokeToken(token);
        if (!active) return;
        setMeta(data);
        setStatus('valid');
      } catch (err: unknown) {
        if (!active) return;
        const resp = (err as { response?: { data?: { code?: string; message?: string } } })
          ?.response?.data;
        setErrorCode(resp?.code || 'TOKEN_INVALID');
        setErrorMessage(
          resp?.message || 'This 24-hour revoke link is invalid or has expired.'
        );
        setStatus('invalid');
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  const handleRevoke = async () => {
    setIsConfirming(true);
    try {
      const data = await apis.auth.confirmEmailChangeRevoke(token);
      setStatus('success');
      triggerToast(data.message || 'Email change revoked.', 'success');
    } catch (err: unknown) {
      const resp = (err as { response?: { data?: { code?: string; message?: string } } })
        ?.response?.data;
      setErrorCode(resp?.code || 'TOKEN_INVALID');
      setErrorMessage(resp?.message || 'Failed to revoke email change.');
      setStatus('invalid');
    } finally {
      setIsConfirming(false);
    }
  };

  const invalidTitle =
    errorCode === 'TOKEN_EXPIRED'
      ? 'Revoke Link Expired'
      : errorCode === 'TOKEN_USED'
        ? 'Already Revoked'
        : 'Invalid Revoke Link';

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.semantic.background }}
      contentContainerStyle={styles.scrollContent}
    >
      <Card padding={0} style={styles.card}>
        <View
          style={[
            styles.header,
            {
              backgroundColor: theme.semantic.surfaceSubtle,
              borderBottomColor: theme.semantic.border,
            },
          ]}
        >
          <Wordmark variant="light" />
          <Text variant="h2" style={{ marginTop: theme.spacing[3], textAlign: 'center' }}>
            Revoke Email Change
          </Text>
        </View>

        <View style={styles.body}>
          {status === 'validating' ? (
            <View style={styles.centerState}>
              <ActivityIndicator size="large" color={theme.blue[600]} />
              <Text variant="body" weight="semibold" style={{ marginTop: theme.spacing[3] }}>
                Checking revoke link...
              </Text>
            </View>
          ) : null}

          {status === 'invalid' ? (
            <View style={styles.centerState}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: theme.colors.red[50], borderColor: theme.colors.red[200] },
                ]}
              >
                <AlertCircle size={28} color={theme.colors.red[700]} />
              </View>
              <Text variant="h3" style={{ marginTop: theme.spacing[3], textAlign: 'center' }}>
                {invalidTitle}
              </Text>
              <Text
                variant="bodySmall"
                color={theme.semantic.textSecondary}
                style={{ marginTop: theme.spacing[1.5], textAlign: 'center' }}
              >
                {errorMessage}
              </Text>
              <Button
                title="Go to Login"
                onPress={() => router.replace('/login')}
                fullWidth
                style={{ marginTop: theme.spacing[5] }}
              />
            </View>
          ) : null}

          {status === 'valid' ? (
            <View style={{ gap: theme.spacing[4] }}>
              <View style={{ alignItems: 'center' }}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: theme.colors.red[50], borderColor: theme.colors.red[200] },
                  ]}
                >
                  <ShieldAlert size={28} color={theme.colors.red[700]} />
                </View>
              </View>

              <View
                style={[
                  styles.alertCard,
                  { backgroundColor: theme.colors.red[50], borderColor: theme.colors.red[200] },
                ]}
              >
                <Text variant="bodySmall" weight="bold" color={theme.colors.red[900]}>
                  Revert Unauthorized Change?
                </Text>
                <Text variant="caption" color={theme.colors.red[800]}>
                  Account: {meta?.user?.name} ({meta?.user?.erpId})
                </Text>
                <Text variant="caption" color={theme.colors.red[800]}>
                  Changed to: {meta?.newEmailMasked}
                </Text>
                <Text variant="caption" color={theme.colors.red[800]}>
                  Will revert to: {meta?.previousEmailMasked}
                </Text>
                {meta?.expiresAt ? (
                  <View style={styles.metaRow}>
                    <Clock size={13} color={theme.colors.red[700]} />
                    <Text variant="caption" color={theme.colors.red[700]}>
                      Expires at {formatTimestampIST(meta.expiresAt)}
                    </Text>
                  </View>
                ) : null}
              </View>

              <Button
                title="Revert My Email Now"
                variant="danger"
                loading={isConfirming}
                onPress={() => void handleRevoke()}
                fullWidth
              />
              <Button
                title="Cancel"
                variant="ghost"
                onPress={() => router.replace('/login')}
                fullWidth
              />
            </View>
          ) : null}

          {status === 'success' ? (
            <View style={styles.centerState}>
              <View
                style={[
                  styles.iconCircle,
                  {
                    backgroundColor: theme.colors.emerald[50],
                    borderColor: theme.colors.emerald[200],
                  },
                ]}
              >
                <CheckCircle2 size={28} color={theme.colors.emerald[700]} />
              </View>
              <Text variant="h3" style={{ marginTop: theme.spacing[3], textAlign: 'center' }}>
                Email Reverted
              </Text>
              <Text
                variant="bodySmall"
                color={theme.semantic.textSecondary}
                style={{ marginTop: theme.spacing[1.5], textAlign: 'center' }}
              >
                Your account email has been restored to your previous address. Please change your
                password immediately to secure your account.
              </Text>
              <Button
                title="Go to Login"
                onPress={() => router.replace('/login')}
                fullWidth
                style={{ marginTop: theme.spacing[5] }}
              />
            </View>
          ) : null}
        </View>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing[5],
  },
  card: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    overflow: 'hidden',
  },
  header: {
    alignItems: 'center',
    paddingHorizontal: spacing[6],
    paddingTop: spacing[6],
    paddingBottom: spacing[5],
    borderBottomWidth: 1,
  },
  body: {
    padding: spacing[6],
  },
  centerState: {
    alignItems: 'center',
    paddingVertical: spacing[3],
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertCard: {
    padding: spacing[3.5],
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing[1],
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1.5],
    marginTop: spacing[1],
  },
});
