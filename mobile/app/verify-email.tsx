import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  toISTDateParts,
  type ValidateEmailVerificationTokenResponse,
} from '@schoolchakra/shared';
import { AlertCircle, CheckCircle2, Clock, MailCheck } from 'lucide-react-native';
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

export default function VerifyEmailScreen() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ token?: string }>();
  const token = typeof params.token === 'string' ? params.token.trim() : '';

  const [status, setStatus] = useState<'validating' | 'invalid' | 'valid' | 'success'>(
    token ? 'validating' : 'invalid'
  );
  const [errorCode, setErrorCode] = useState(token ? '' : 'TOKEN_INVALID');
  const [errorMessage, setErrorMessage] = useState(
    token ? '' : 'This email verification link is invalid or missing a token.'
  );
  const [meta, setMeta] = useState<ValidateEmailVerificationTokenResponse | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    void (async () => {
      try {
        const data = await apis.auth.validateEmailVerificationToken(token);
        if (!active) return;
        setMeta(data);
        setStatus('valid');
      } catch (err: unknown) {
        if (!active) return;
        const resp = (err as { response?: { data?: { code?: string; message?: string } } })
          ?.response?.data;
        setErrorCode(resp?.code || 'TOKEN_INVALID');
        setErrorMessage(
          resp?.message || 'This email verification link is invalid or has expired.'
        );
        setStatus('invalid');
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  const handleConfirm = async () => {
    setIsConfirming(true);
    try {
      const data = await apis.auth.confirmEmailVerification(token);
      setStatus('success');
      triggerToast(data.message || 'Email verified successfully.', 'success');
    } catch (err: unknown) {
      const resp = (err as { response?: { data?: { code?: string; message?: string } } })
        ?.response?.data;
      setErrorCode(resp?.code || 'TOKEN_INVALID');
      setErrorMessage(resp?.message || 'Failed to verify email.');
      setStatus('invalid');
    } finally {
      setIsConfirming(false);
    }
  };

  const invalidTitle =
    errorCode === 'TOKEN_EXPIRED'
      ? 'Verification Link Expired'
      : errorCode === 'TOKEN_USED'
        ? 'Already Verified'
        : errorCode === 'TOKEN_STALE'
          ? 'Link No Longer Valid'
          : 'Invalid Verification Link';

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
            Verify Email Address
          </Text>
        </View>

        <View style={styles.body}>
          {status === 'validating' ? (
            <View style={styles.centerState}>
              <ActivityIndicator size="large" color={theme.blue[600]} />
              <Text variant="body" weight="semibold" style={{ marginTop: theme.spacing[3] }}>
                Checking verification link...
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
            <View style={styles.centerState}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: theme.blue[50], borderColor: theme.blue[200] },
                ]}
              >
                <MailCheck size={28} color={theme.blue[700]} />
              </View>
              <Text variant="h3" style={{ marginTop: theme.spacing[3], textAlign: 'center' }}>
                Confirm Your Email
              </Text>
              <Text
                variant="bodySmall"
                color={theme.semantic.textSecondary}
                style={{ marginTop: theme.spacing[1.5], textAlign: 'center' }}
              >
                Hi {meta?.user?.name}, tap below to verify {meta?.emailMasked} for{' '}
                {meta?.user?.schoolName}.
              </Text>
              {meta?.expiresAt ? (
                <View style={styles.metaRow}>
                  <Clock size={13} color={theme.semantic.textMuted} />
                  <Text variant="caption" color={theme.semantic.textMuted}>
                    Expires at {formatTimestampIST(meta.expiresAt)}
                  </Text>
                </View>
              ) : null}
              <Button
                title="Confirm & Verify Email"
                loading={isConfirming}
                onPress={() => void handleConfirm()}
                fullWidth
                style={{ marginTop: theme.spacing[5] }}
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
                Email Verified
              </Text>
              <Text
                variant="bodySmall"
                color={theme.semantic.textSecondary}
                style={{ marginTop: theme.spacing[1.5], textAlign: 'center' }}
              >
                Your email address has been verified and is now active on your profile.
              </Text>
              <Button
                title="Go to Profile"
                onPress={() => router.replace('/profile')}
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
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1.5],
    marginTop: spacing[2.5],
  },
});
