import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { extractErrorMessage } from '@schoolchakra/shared';
import { AlertCircle, CheckCircle2, KeyRound, Mail, User } from 'lucide-react-native';
import { Button, Input, Modal, Text } from '@/components/primitives';
import { apis } from '@/lib/api';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, spacing } from '@/theme/tokens';

export interface ForgotPasswordModalProps {
  visible: boolean;
  onClose: () => void;
  initialErpId?: string;
}

interface ForgotPasswordFormProps {
  initialErpId: string;
  onClose: () => void;
  setIsBusy: React.Dispatch<React.SetStateAction<boolean>>;
  isBusy: boolean;
}

function ForgotPasswordForm({
  initialErpId,
  onClose,
  setIsBusy,
  isBusy,
}: ForgotPasswordFormProps) {
  const theme = useTheme();
  const [erpId, setErpId] = useState(initialErpId);
  const [schoolId, setSchoolId] = useState('');
  const [showSchoolId, setShowSchoolId] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [warningMsg, setWarningMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleSubmit = async () => {
    setErrorMsg('');
    setWarningMsg('');

    const trimmedErpId = erpId.trim();
    if (!trimmedErpId) {
      setErrorMsg('Please enter your ERP ID.');
      return;
    }

    setIsBusy(true);
    try {
      const data = await apis.auth.forgotPassword({
        erpId: trimmedErpId,
        ...(schoolId.trim() ? { schoolId: schoolId.trim() } : {}),
      });
      setSuccessMsg(
        data.message ||
          'If an account with that ERP ID exists and has an email address set, a password reset link has been sent.'
      );
    } catch (err: unknown) {
      const resp = (err as { response?: { data?: { code?: string; message?: string } } })?.response
        ?.data;
      if (resp?.code === 'EMAIL_NOT_SET') {
        setWarningMsg(
          resp.message ||
            'No email address is set for this account. Please update your email address first (or contact your school administrator), then come back to reset your password.'
        );
      } else if (resp?.code === 'SCHOOL_ID_REQUIRED') {
        setShowSchoolId(true);
        setErrorMsg(
          resp.message || 'Multiple accounts share this ERP ID. Please enter your School ID.'
        );
      } else {
        setErrorMsg(
          extractErrorMessage(err, 'Failed to send password reset link. Please try again.')
        );
      }
    } finally {
      setIsBusy(false);
    }
  };

  if (successMsg) {
    return (
      <View style={styles.successWrap}>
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
          Check Your Email
        </Text>
        <Text
          variant="bodySmall"
          color={theme.semantic.textSecondary}
          style={{ marginTop: theme.spacing[1.5], textAlign: 'center' }}
        >
          {successMsg}
        </Text>
        <Text
          variant="caption"
          color={theme.semantic.textMuted}
          style={{ marginTop: theme.spacing[1], textAlign: 'center' }}
        >
          The reset link is valid for 30 minutes and can only be used once.
        </Text>
        <Button
          title="Back to Login"
          onPress={onClose}
          fullWidth
          style={{ marginTop: theme.spacing[5] }}
        />
      </View>
    );
  }

  return (
    <View style={{ gap: theme.spacing[4] }}>
      <Text variant="bodySmall" color={theme.semantic.textMuted}>
        Enter your ERP ID to receive a secure, single-use password reset link.
      </Text>

      <Input
        label="ERP ID"
        required
        value={erpId}
        onChangeText={(val) => {
          setErpId(val);
          if (errorMsg) setErrorMsg('');
          if (warningMsg) setWarningMsg('');
        }}
        placeholder="Enter your ERP ID"
        autoCapitalize="none"
        autoCorrect={false}
        editable={!isBusy}
        leftIcon={<User size={16} color={theme.semantic.textSubtle} />}
      />

      {showSchoolId ? (
        <Input
          label="School ID"
          required
          value={schoolId}
          onChangeText={(val) => {
            setSchoolId(val);
            if (errorMsg) setErrorMsg('');
          }}
          placeholder="Enter your School UUID"
          autoCapitalize="none"
          autoCorrect={false}
          editable={!isBusy}
          leftIcon={<KeyRound size={16} color={theme.semantic.textSubtle} />}
        />
      ) : null}

      {warningMsg ? (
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
            {warningMsg}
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
          disabled={isBusy}
          style={{ flex: 1 }}
        />
        <Button
          title={isBusy ? 'Sending...' : 'Send Reset Link'}
          loading={isBusy}
          disabled={isBusy}
          onPress={() => void handleSubmit()}
          leftIcon={<Mail size={15} color={theme.colors.white} />}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

export function ForgotPasswordModal({
  visible,
  onClose,
  initialErpId = '',
}: ForgotPasswordModalProps) {
  const [isBusy, setIsBusy] = useState(false);

  const handleClose = () => {
    if (isBusy) return;
    onClose();
  };

  return (
    <Modal visible={visible} onClose={handleClose} title="Forgot Password">
      {visible ? (
        <ForgotPasswordForm
          initialErpId={initialErpId}
          onClose={handleClose}
          isBusy={isBusy}
          setIsBusy={setIsBusy}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  successWrap: {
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
});
