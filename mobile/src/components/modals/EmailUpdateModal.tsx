import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  extractErrorMessage,
  toISTDateParts,
  type RequestEmailOtpResponse,
  type VerifyEmailOtpResponse,
} from '@schoolchakra/shared';
import { ArrowLeft, CheckCircle2, Clock, Mail, RefreshCw, ShieldCheck } from 'lucide-react-native';
import { Button, Input, Modal, Text } from '@/components/primitives';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, spacing } from '@/theme/tokens';

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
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
  const sec = String(parts.seconds).padStart(2, '0');
  return `${parts.day} ${monthName} ${parts.year}, ${h12}:${min}:${sec} ${period} IST`;
}

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export interface EmailUpdateModalProps {
  visible: boolean;
  onClose: () => void;
  currentEmail?: string | null;
  onSuccess?: (result: VerifyEmailOtpResponse) => void | Promise<void>;
}

interface EmailUpdateFormProps {
  step: 'input' | 'verify';
  setStep: React.Dispatch<React.SetStateAction<'input' | 'verify'>>;
  isBusy: boolean;
  setIsBusy: React.Dispatch<React.SetStateAction<boolean>>;
  onClose: () => void;
  currentEmail?: string | null;
  onSuccess?: (result: VerifyEmailOtpResponse) => void | Promise<void>;
}

function EmailUpdateForm({
  step,
  setStep,
  isBusy,
  setIsBusy,
  onClose,
  currentEmail,
  onSuccess,
}: EmailUpdateFormProps) {
  const theme = useTheme();
  const [newEmail, setNewEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [otpMeta, setOtpMeta] = useState<RequestEmailOtpResponse | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isRequesting, setIsRequesting] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (step !== 'verify' || !otpMeta?.expiresAt) return undefined;

    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [step, otpMeta]);

  const secondsLeft = otpMeta?.expiresAt
    ? Math.max(0, Math.ceil((new Date(otpMeta.expiresAt).getTime() - nowMs) / 1000))
    : 0;
  const resendLeft = otpMeta?.issuedAt
    ? Math.max(
        0,
        Math.ceil(
          (new Date(otpMeta.issuedAt).getTime() +
            (Number(otpMeta.resendCooldownSeconds) || 60) * 1000 -
            nowMs) /
            1000
        )
      )
    : 0;

  const isExpired = step === 'verify' && secondsLeft <= 0;

  const handleRequestOtp = async (targetEmail?: string) => {
    const trimmed = String(targetEmail ?? newEmail).trim().toLowerCase();
    setErrorMsg('');

    if (!trimmed) {
      setErrorMsg('Please enter a new email address.');
      return;
    }
    if (!EMAIL_REGEX.test(trimmed)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (currentEmail && currentEmail.trim().toLowerCase() === trimmed) {
      setErrorMsg('New email must be different from your current email address.');
      return;
    }

    setIsRequesting(true);
    setIsBusy(true);
    try {
      const data = await apis.users.requestEmailOtp({ email: trimmed });
      setOtpMeta(data);
      setNowMs(Date.now());
      setOtp('');
      setStep('verify');
      triggerToast(data.message || 'Verification OTP sent to your email.', 'success');
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to send verification OTP.');
      setErrorMsg(msg);
      triggerToast(msg, 'error');
    } finally {
      setIsRequesting(false);
      setIsBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    const cleanOtp = otp.trim();
    setErrorMsg('');

    if (!/^\d{6}$/.test(cleanOtp)) {
      setErrorMsg('Please enter the 6-digit numeric OTP.');
      return;
    }
    if (secondsLeft <= 0) {
      setErrorMsg('OTP has expired. Please request a new OTP.');
      return;
    }

    setIsVerifying(true);
    setIsBusy(true);
    try {
      const data = await apis.users.verifyEmailOtp({
        otp: cleanOtp,
        email: otpMeta?.email,
      });
      triggerToast(data.message || 'Email address updated successfully.', 'success');
      if (onSuccess) {
        await onSuccess(data);
      }
      onClose();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to verify OTP.');
      setErrorMsg(msg);
    } finally {
      setIsVerifying(false);
      setIsBusy(false);
    }
  };

  if (step === 'input') {
    return (
      <View style={{ gap: theme.spacing[4] }}>
        <Text variant="bodySmall" color={theme.semantic.textMuted}>
          We will send a 6-digit verification OTP to your new email address.
        </Text>

        <View
          style={[
            styles.infoBox,
            {
              backgroundColor: theme.semantic.surfaceSubtle,
              borderColor: theme.semantic.border,
            },
          ]}
        >
          <Text variant="caption" color={theme.semantic.textMuted}>
            Current Email
          </Text>
          <Text variant="bodySmall" weight="semibold" style={{ marginTop: theme.spacing[0.5] }}>
            {currentEmail || 'Not provided'}
          </Text>
        </View>

        <Input
          label="New Email Address"
          required
          value={newEmail}
          onChangeText={(val) => {
            setNewEmail(val);
            if (errorMsg) setErrorMsg('');
          }}
          placeholder="name@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          editable={!isBusy}
          leftIcon={<Mail size={16} color={theme.semantic.textSubtle} />}
        />

        {errorMsg ? (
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
              {errorMsg}
            </Text>
          </View>
        ) : null}

        <View style={styles.footerRow}>
          <Button
            title="Cancel"
            variant="secondary"
            onPress={onClose}
            disabled={isBusy}
            style={{ flex: 1 }}
          />
          <Button
            title={isRequesting ? 'Sending...' : 'Send OTP'}
            loading={isRequesting}
            disabled={isBusy}
            onPress={() => void handleRequestOtp()}
            leftIcon={<Mail size={15} color={theme.colors.white} />}
            style={{ flex: 1 }}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: theme.spacing[4] }}>
      <View
        style={[
          styles.metaCard,
          {
            backgroundColor: theme.blue[50],
            borderColor: theme.blue[200],
          },
        ]}
      >
        <View style={styles.metaTopRow}>
          <Text variant="caption" weight="semibold" color={theme.blue[800]}>
            Verification sent to
          </Text>
          <Pressable
            disabled={isBusy}
            onPress={() => {
              setStep('input');
              setErrorMsg('');
            }}
            style={styles.changeBtn}
          >
            <ArrowLeft size={13} color={theme.blue[700]} />
            <Text variant="caption" weight="bold" color={theme.blue[700]}>
              Change
            </Text>
          </Pressable>
        </View>

        <Text variant="bodySmall" weight="bold" style={{ marginTop: theme.spacing[1] }}>
          {otpMeta?.email}
        </Text>

        <View
          style={[
            styles.timestampDivider,
            {
              borderTopColor: theme.blue[200],
              marginTop: theme.spacing[2.5],
              paddingTop: theme.spacing[2],
            },
          ]}
        >
          <View style={styles.metaRow}>
            <Text variant="caption" color={theme.semantic.textMuted}>
              Sent at
            </Text>
            <Text variant="caption" weight="semibold" tabularNums>
              {formatTimestampIST(otpMeta?.issuedAt)}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text variant="caption" color={theme.semantic.textMuted}>
              Expires at
            </Text>
            <Text variant="caption" weight="semibold" tabularNums>
              {formatTimestampIST(otpMeta?.expiresAt)}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <View style={styles.timerLabel}>
              <Clock size={13} color={theme.semantic.textMuted} />
              <Text variant="caption" color={theme.semantic.textMuted}>
                Time remaining
              </Text>
            </View>
            <Text
              variant="caption"
              weight="bold"
              tabularNums
              color={isExpired ? theme.colors.red[700] : theme.blue[800]}
            >
              {isExpired ? 'Expired' : formatCountdown(secondsLeft)}
            </Text>
          </View>
        </View>
      </View>

      <Input
        label="6-Digit Verification OTP"
        required
        value={otp}
        onChangeText={(val) => {
          const digitsOnly = val.replace(/\D/g, '').slice(0, 6);
          setOtp(digitsOnly);
          if (errorMsg) setErrorMsg('');
        }}
        placeholder="000000"
        keyboardType="number-pad"
        maxLength={6}
        editable={!isBusy}
        leftIcon={<ShieldCheck size={16} color={theme.semantic.textSubtle} />}
      />

      {errorMsg ? (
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
            {errorMsg}
          </Text>
        </View>
      ) : null}

      <View style={styles.actionsWrap}>
        <Button
          title={resendLeft > 0 ? `Resend in ${resendLeft}s` : 'Resend OTP'}
          variant="ghost"
          size="sm"
          loading={isRequesting}
          disabled={isBusy || resendLeft > 0}
          onPress={() => void handleRequestOtp(otpMeta?.email)}
          leftIcon={<RefreshCw size={13} color={theme.semantic.textSecondary} />}
          style={{ alignSelf: 'flex-start' }}
        />

        <View style={styles.footerRow}>
          <Button
            title="Cancel"
            variant="secondary"
            onPress={onClose}
            disabled={isBusy}
            style={{ flex: 1 }}
          />
          <Button
            title={isVerifying ? 'Verifying...' : 'Verify & Update'}
            loading={isVerifying}
            disabled={isBusy || isExpired || otp.length !== 6}
            onPress={() => void handleVerifyOtp()}
            leftIcon={<CheckCircle2 size={15} color={theme.colors.white} />}
            style={{ flex: 1 }}
          />
        </View>
      </View>
    </View>
  );
}

export function EmailUpdateModal({
  visible,
  onClose,
  currentEmail,
  onSuccess,
}: EmailUpdateModalProps) {
  const [step, setStep] = useState<'input' | 'verify'>('input');
  const [isBusy, setIsBusy] = useState(false);

  const handleClose = () => {
    if (isBusy) return;
    setStep('input');
    onClose();
  };

  return (
    <Modal
      visible={visible}
      onClose={handleClose}
      title={step === 'input' ? 'Update Email Address' : 'Verify New Email'}
    >
      {visible ? (
        <EmailUpdateForm
          step={step}
          setStep={setStep}
          isBusy={isBusy}
          setIsBusy={setIsBusy}
          onClose={handleClose}
          currentEmail={currentEmail}
          onSuccess={onSuccess}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  infoBox: {
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  metaCard: {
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
  changeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
  },
  timestampDivider: {
    borderTopWidth: 1,
    gap: spacing[1],
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  timerLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
  },
  errorBox: {
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  actionsWrap: {
    gap: spacing[3],
  },
  footerRow: {
    flexDirection: 'row',
    gap: spacing[2.5],
  },
});
