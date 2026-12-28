import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  extractErrorMessage,
  toISTDateParts,
  type ValidateResetTokenResponse,
} from '@schoolchakra/shared';
import { AlertCircle, CheckCircle2, Clock, KeyRound } from 'lucide-react-native';
import { Button, Card, Input, Text } from '@/components/primitives';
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

export default function ResetPasswordScreen() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ token?: string }>();
  const token = typeof params.token === 'string' ? params.token.trim() : '';

  const [status, setStatus] = useState<'validating' | 'invalid' | 'valid' | 'success'>(
    token ? 'validating' : 'invalid'
  );
  const [errorCode, setErrorCode] = useState(token ? '' : 'TOKEN_INVALID');
  const [errorMessage, setErrorMessage] = useState(
    token
      ? ''
      : 'This password reset link is invalid or missing a token. Please request a new reset link from your administrator.'
  );
  const [tokenMeta, setTokenMeta] = useState<ValidateResetTokenResponse | null>(null);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Validate token immediately as soon as the user lands on the link
  useEffect(() => {
    if (!token) return;

    let active = true;
    void (async () => {
      try {
        const data = await apis.auth.validateResetToken(token);
        if (!active) return;
        setTokenMeta(data);
        setStatus('valid');
      } catch (err: unknown) {
        if (!active) return;
        const errData = (err as { response?: { data?: { code?: string; message?: string } } })
          ?.response?.data;
        setErrorCode(errData?.code || 'TOKEN_INVALID');
        setErrorMessage(
          errData?.message ||
            'This password reset link is invalid or has expired. Please request a new reset link from your administrator.'
        );
        setStatus('invalid');
      }
    })();

    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async () => {
    setSubmitError('');
    if (password.length < 6) {
      setSubmitError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setSubmitError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const data = await apis.auth.resetPassword({ token, password });
      setStatus('success');
      triggerToast(data.message || 'Password reset successfully.', 'success');
    } catch (err: unknown) {
      const errData = (err as { response?: { data?: { code?: string; message?: string } } })
        ?.response?.data;
      if (
        errData?.code &&
        ['TOKEN_INVALID', 'TOKEN_EXPIRED', 'TOKEN_USED', 'ACCOUNT_ARCHIVED', 'SCHOOL_ARCHIVED'].includes(
          errData.code
        )
      ) {
        setErrorCode(errData.code);
        setErrorMessage(errData.message || 'This password reset link is no longer valid.');
        setStatus('invalid');
      } else {
        setSubmitError(extractErrorMessage(err, 'Failed to reset password. Please try again.'));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const invalidTitle =
    errorCode === 'TOKEN_EXPIRED'
      ? 'Reset Link Expired'
      : errorCode === 'TOKEN_USED'
        ? 'Reset Link Already Used'
        : 'Invalid Reset Link';

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.semantic.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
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
              Reset Your Password
            </Text>
            <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[1] }}>
              Secure single-use password reset
            </Text>
          </View>

          <View style={styles.body}>
            {status === 'validating' ? (
              <View style={styles.centerState}>
                <ActivityIndicator size="large" color={theme.blue[600]} />
                <Text variant="body" weight="semibold" style={{ marginTop: theme.spacing[3] }}>
                  Verifying reset link...
                </Text>
                <Text
                  variant="caption"
                  color={theme.semantic.textMuted}
                  style={{ marginTop: theme.spacing[1], textAlign: 'center' }}
                >
                  Please wait while we check if this link is still valid.
                </Text>
              </View>
            ) : null}

            {status === 'invalid' ? (
              <View style={styles.centerState}>
                <View
                  style={[
                    styles.iconCircle,
                    {
                      backgroundColor: theme.colors.red[50],
                      borderColor: theme.colors.red[200],
                    },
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
                  title="Back to Login"
                  onPress={() => router.replace('/login')}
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
                  Password Updated
                </Text>
                <Text
                  variant="bodySmall"
                  color={theme.semantic.textSecondary}
                  style={{ marginTop: theme.spacing[1.5], textAlign: 'center' }}
                >
                  Your password has been reset successfully. You can now sign in with your new
                  password.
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
                <View
                  style={[
                    styles.metaBox,
                    {
                      backgroundColor: theme.blue[50],
                      borderColor: theme.blue[200],
                    },
                  ]}
                >
                  <View style={styles.metaTopRow}>
                    <Text variant="caption" weight="semibold" color={theme.blue[800]}>
                      {tokenMeta?.user?.schoolName || 'SchoolChakra'}
                    </Text>
                    <Text variant="caption" color={theme.semantic.textMuted}>
                      {tokenMeta?.user?.erpId}
                    </Text>
                  </View>
                  <Text variant="bodySmall" weight="bold" style={{ marginTop: theme.spacing[1] }}>
                    {tokenMeta?.user?.name}
                  </Text>
                  {tokenMeta?.user?.emailMasked ? (
                    <Text variant="caption" color={theme.semantic.textMuted}>
                      {tokenMeta.user.emailMasked}
                    </Text>
                  ) : null}
                  {tokenMeta?.expiresAt ? (
                    <View style={styles.expiryRow}>
                      <Clock size={13} color={theme.blue[700]} />
                      <Text variant="caption" color={theme.semantic.textSecondary}>
                        Link expires at {formatTimestampIST(tokenMeta.expiresAt)}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <Input
                  label="New Password"
                  required
                  isPassword
                  value={password}
                  onChangeText={(val) => {
                    setPassword(val);
                    if (submitError) setSubmitError('');
                  }}
                  placeholder="At least 6 characters"
                  leftIcon={<KeyRound size={16} color={theme.semantic.textSubtle} />}
                />

                <Input
                  label="Confirm New Password"
                  required
                  isPassword
                  value={confirmPassword}
                  onChangeText={(val) => {
                    setConfirmPassword(val);
                    if (submitError) setSubmitError('');
                  }}
                  placeholder="Re-enter new password"
                  leftIcon={<KeyRound size={16} color={theme.semantic.textSubtle} />}
                />

                {submitError ? (
                  <View
                    style={[
                      styles.errorBox,
                      {
                        backgroundColor: theme.colors.red[50],
                        borderColor: theme.colors.red[200],
                      },
                    ]}
                  >
                    <Text variant="caption" color={theme.colors.red[700]}>
                      {submitError}
                    </Text>
                  </View>
                ) : null}

                <Button
                  title={isSubmitting ? 'Resetting...' : 'Reset Password'}
                  loading={isSubmitting}
                  onPress={() => void handleSubmit()}
                  fullWidth
                />

                <Button
                  title="Back to Login"
                  variant="ghost"
                  onPress={() => router.replace('/login')}
                  fullWidth
                />
              </View>
            ) : null}
          </View>
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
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
    paddingVertical: spacing[4],
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaBox: {
    padding: spacing[3.5],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  metaTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  expiryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1.5],
    marginTop: spacing[2],
  },
  errorBox: {
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
});
