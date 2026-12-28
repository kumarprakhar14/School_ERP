import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  extractErrorMessage,
  toISTDateParts,
  type CompleteEmailChangeResponse,
  type EmailChangeOtpStepResponse,
} from '@schoolchakra/shared';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  KeyRound,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react-native';
import { Badge, Button, Input, Modal, Text } from '@/components/primitives';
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

type ModalStep = 'credentials' | 'verify_old' | 'verify_new' | 'done';

export interface EmailUpdateModalProps {
  visible: boolean;
  onClose: () => void;
  currentEmail?: string | null;
  emailVerifiedAt?: string | null;
  onSuccess?: (result: CompleteEmailChangeResponse) => void | Promise<void>;
}

interface EmailUpdateFormProps {
  step: ModalStep;
  setStep: React.Dispatch<React.SetStateAction<ModalStep>>;
  isBusy: boolean;
  setIsBusy: React.Dispatch<React.SetStateAction<boolean>>;
  onClose: () => void;
  currentEmail?: string | null;
  emailVerifiedAt?: string | null;
  onSuccess?: (result: CompleteEmailChangeResponse) => void | Promise<void>;
}

function EmailUpdateForm({
  step,
  setStep,
  isBusy,
  setIsBusy,
  onClose,
  currentEmail,
  emailVerifiedAt,
  onSuccess,
}: EmailUpdateFormProps) {
  const theme = useTheme();
  const [newEmail, setNewEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpMeta, setOtpMeta] = useState<EmailChangeOtpStepResponse | null>(null);
  const [doneResult, setDoneResult] = useState<CompleteEmailChangeResponse | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isResending, setIsResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if ((step !== 'verify_old' && step !== 'verify_new') || !otpMeta?.expiresAt) return undefined;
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
  const isExpired = (step === 'verify_old' || step === 'verify_new') && secondsLeft <= 0;
  const anyBusy = isBusy || isResending;

  const handleStart = async () => {
    setErrorMsg('');
    const trimmedEmail = newEmail.trim().toLowerCase();
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid new email address.');
      return;
    }
    if (currentEmail && currentEmail.trim().toLowerCase() === trimmedEmail) {
      setErrorMsg('New email must be different from your current email address.');
      return;
    }
    if (!currentPassword) {
      setErrorMsg('Please enter your current password to continue.');
      return;
    }

    setIsBusy(true);
    try {
      const data = await apis.users.startEmailChange({
        currentPassword,
        newEmail: trimmedEmail,
      });
      setOtpMeta(data);
      setNowMs(Date.now());
      setOtp('');
      setCurrentPassword('');
      setStep(data.stage === 'PENDING_OLD_OTP' ? 'verify_old' : 'verify_new');
      triggerToast(data.message || 'Verification OTP sent.', 'success');
    } catch (err) {
      setErrorMsg(extractErrorMessage(err, 'Failed to start email change.'));
    } finally {
      setIsBusy(false);
    }
  };

  const handleResend = async () => {
    if (!otpMeta?.requestId) return;
    setErrorMsg('');
    setIsResending(true);
    try {
      const data = await apis.users.resendEmailChangeOtp({ requestId: otpMeta.requestId });
      setOtpMeta(data);
      setNowMs(Date.now());
      setOtp('');
      triggerToast(data.message || 'OTP resent.', 'success');
    } catch (err) {
      setErrorMsg(extractErrorMessage(err, 'Failed to resend OTP.'));
    } finally {
      setIsResending(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpMeta?.requestId) return;
    setErrorMsg('');
    const cleanOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setErrorMsg('Please enter the 6-digit numeric OTP.');
      return;
    }
    if (secondsLeft <= 0) {
      setErrorMsg('OTP has expired. Please tap Resend OTP.');
      return;
    }

    setIsBusy(true);
    try {
      if (step === 'verify_old') {
        const data = await apis.users.verifyOldEmailOtp({
          requestId: otpMeta.requestId,
          otp: cleanOtp,
        });
        setOtpMeta(data);
        setNowMs(Date.now());
        setOtp('');
        setStep('verify_new');
        triggerToast(data.message || 'Current email verified. OTP sent to new email.', 'success');
      } else {
        const data = await apis.users.verifyNewEmailOtp({
          requestId: otpMeta.requestId,
          otp: cleanOtp,
        });
        setDoneResult(data);
        setStep('done');
        triggerToast('Email address updated and verified.', 'success');
        if (onSuccess) {
          await onSuccess(data);
        }
      }
    } catch (err) {
      setErrorMsg(extractErrorMessage(err, 'Failed to verify OTP.'));
    } finally {
      setIsBusy(false);
    }
  };

  if (step === 'credentials') {
    return (
      <View style={{ gap: theme.spacing[4] }}>
        <View
          style={[
            styles.infoBox,
            {
              backgroundColor: theme.semantic.surfaceSubtle,
              borderColor: theme.semantic.border,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: theme.spacing[2],
            },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text variant="caption" color={theme.semantic.textMuted}>
              Current Email
            </Text>
            <Text variant="bodySmall" weight="semibold" style={{ marginTop: theme.spacing[0.5] }}>
              {currentEmail || 'Not provided'}
            </Text>
          </View>
          {currentEmail ? (
            <Badge
              label={emailVerifiedAt ? 'Verified' : 'Unverified'}
              variant={emailVerifiedAt ? 'success' : 'warning'}
            />
          ) : null}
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
          editable={!anyBusy}
          leftIcon={<Mail size={16} color={theme.semantic.textSubtle} />}
        />

        <Input
          label="Current Password"
          required
          isPassword
          value={currentPassword}
          onChangeText={(val) => {
            setCurrentPassword(val);
            if (errorMsg) setErrorMsg('');
          }}
          placeholder="Enter your current password"
          autoCapitalize="none"
          autoCorrect={false}
          editable={!anyBusy}
          leftIcon={<KeyRound size={16} color={theme.semantic.textSubtle} />}
        />

        {currentEmail ? (
          <View
            style={[
              styles.noticeBox,
              {
                backgroundColor: theme.blue[50],
                borderColor: theme.blue[200],
              },
            ]}
          >
            <Text variant="caption" color={theme.blue[900]} style={{ flex: 1 }}>
              2-step verification required: we will send an OTP to your current email first, then
              to your new email. Don&apos;t have access to your old email? Contact your school
              administrator.
            </Text>
          </View>
        ) : null}

        {errorMsg ? (
          <View
            style={[
              styles.noticeBox,
              {
                backgroundColor: theme.colors.red[50],
                borderColor: theme.colors.red[200],
              },
            ]}
          >
            <AlertCircle size={15} color={theme.colors.red[700]} style={{ marginTop: theme.spacing[0.5] }} />
            <Text variant="caption" color={theme.colors.red[700]} style={{ flex: 1 }}>
              {errorMsg}
            </Text>
          </View>
        ) : null}

        <View style={styles.footerRow}>
          <Button
            title="Cancel"
            variant="secondary"
            onPress={onClose}
            disabled={anyBusy}
            style={{ flex: 1 }}
          />
          <Button
            title={isBusy ? 'Checking...' : 'Continue'}
            loading={isBusy}
            disabled={anyBusy}
            onPress={() => void handleStart()}
            leftIcon={<ShieldCheck size={15} color={theme.colors.white} />}
            style={{ flex: 1 }}
          />
        </View>
      </View>
    );
  }

  if (step === 'verify_old' || step === 'verify_new') {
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
          <Text variant="caption" weight="semibold" color={theme.blue[800]}>
            {step === 'verify_old'
              ? 'Step 1 of 2: OTP sent to your current (old) email'
              : otpMeta?.oldEmailMasked
                ? 'Step 2 of 2: OTP sent to your new email'
                : 'OTP sent to your new email'}
          </Text>
          <Text variant="bodySmall" weight="bold" style={{ marginTop: theme.spacing[1] }}>
            {step === 'verify_old' ? otpMeta?.oldEmailMasked : otpMeta?.newEmail}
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

        {step === 'verify_old' ? (
          <View
            style={[
              styles.noticeBox,
              {
                backgroundColor: theme.colors.amber[50],
                borderColor: theme.colors.amber[200],
              },
            ]}
          >
            <AlertCircle size={15} color={theme.colors.amber[700]} style={{ marginTop: theme.spacing[0.5] }} />
            <Text variant="caption" color={theme.colors.amber[800]} style={{ flex: 1 }}>
              Don&apos;t have access to your old email? Please contact your school administrator to
              update your email address.
            </Text>
          </View>
        ) : null}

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
          editable={!anyBusy}
          leftIcon={<ShieldCheck size={16} color={theme.semantic.textSubtle} />}
        />

        {errorMsg ? (
          <View
            style={[
              styles.noticeBox,
              {
                backgroundColor: theme.colors.red[50],
                borderColor: theme.colors.red[200],
              },
            ]}
          >
            <AlertCircle size={15} color={theme.colors.red[700]} style={{ marginTop: theme.spacing[0.5] }} />
            <Text variant="caption" color={theme.colors.red[700]} style={{ flex: 1 }}>
              {errorMsg}
            </Text>
          </View>
        ) : null}

        <View style={{ gap: theme.spacing[3] }}>
          <Button
            title={resendLeft > 0 ? `Resend in ${resendLeft}s` : 'Resend OTP'}
            variant="ghost"
            size="sm"
            loading={isResending}
            disabled={anyBusy || resendLeft > 0}
            onPress={() => void handleResend()}
            leftIcon={<RefreshCw size={13} color={theme.semantic.textSecondary} />}
            style={{ alignSelf: 'flex-start' }}
          />
          <View style={styles.footerRow}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={onClose}
              disabled={anyBusy}
              style={{ flex: 1 }}
            />
            <Button
              title={
                isBusy
                  ? 'Verifying...'
                  : step === 'verify_old'
                    ? 'Verify & Continue'
                    : 'Verify & Update'
              }
              loading={isBusy}
              disabled={anyBusy || isExpired || otp.length !== 6}
              onPress={() => void handleVerifyOtp()}
              leftIcon={<CheckCircle2 size={15} color={theme.colors.white} />}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.doneWrap}>
      <View
        style={[
          styles.iconCircle,
          {
            backgroundColor: theme.colors.emerald[50],
            borderColor: theme.colors.emerald[200],
          },
        ]}
      >
        <CheckCircle2 size={26} color={theme.colors.emerald[700]} />
      </View>
      <Text variant="h3" style={{ marginTop: theme.spacing[3], textAlign: 'center' }}>
        Email Verified &amp; Updated
      </Text>
      <Text
        variant="bodySmall"
        color={theme.semantic.textSecondary}
        style={{ marginTop: theme.spacing[1.5], textAlign: 'center' }}
      >
        {doneResult?.message}
      </Text>
      {doneResult?.email ? (
        <Text variant="bodySmall" weight="bold" style={{ marginTop: theme.spacing[2] }}>
          {doneResult.email}
        </Text>
      ) : null}
      <Button
        title="Done"
        onPress={onClose}
        fullWidth
        style={{ marginTop: theme.spacing[5] }}
      />
    </View>
  );
}

export function EmailUpdateModal({
  visible,
  onClose,
  currentEmail,
  emailVerifiedAt,
  onSuccess,
}: EmailUpdateModalProps) {
  const [step, setStep] = useState<ModalStep>('credentials');
  const [isBusy, setIsBusy] = useState(false);

  const handleClose = () => {
    if (isBusy) return;
    setStep('credentials');
    onClose();
  };

  const title =
    step === 'credentials'
      ? 'Update Email Address'
      : step === 'verify_old'
        ? 'Verify Current Email'
        : step === 'verify_new'
          ? 'Verify New Email'
          : 'Email Updated';

  return (
    <Modal visible={visible} onClose={handleClose} title={title}>
      {visible ? (
        <EmailUpdateForm
          step={step}
          setStep={setStep}
          isBusy={isBusy}
          setIsBusy={setIsBusy}
          onClose={handleClose}
          currentEmail={currentEmail}
          emailVerifiedAt={emailVerifiedAt}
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
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[2],
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  footerRow: {
    flexDirection: 'row',
    gap: spacing[2.5],
  },
  doneWrap: {
    alignItems: 'center',
    paddingVertical: spacing[2],
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
