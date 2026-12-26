import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import QRCode from 'react-native-qrcode-svg';
import {
  formatINR,
  type NativeFilePart,
  type UpiUriResponse,
} from '@schoolchakra/shared';
import { AlertCircle, CheckCircle2, QrCode, Upload } from 'lucide-react-native';
import { Button, Input, Modal, Text } from '@/components/primitives';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { pdfTokens, radii, semanticColors, spacing } from '@/theme/tokens';

export interface UpiPaymentModalProps {
  invoiceId: string;
  onClose: () => void;
  onSuccess: () => void;
}

export function UpiPaymentModal({
  invoiceId,
  onClose,
  onSuccess,
}: UpiPaymentModalProps) {
  const theme = useTheme();
  const [step, setStep] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(true);
  const [qrData, setQrData] = useState<UpiUriResponse | null>(null);

  const [utr, setUtr] = useState('');
  const [screenshot, setScreenshot] = useState<NativeFilePart | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await apis.fees.getUpiUri(invoiceId);
        if (active) setQrData(res);
      } catch (err: unknown) {
        if (!active) return;
        const msg =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Failed to generate UPI QR. Ensure school UPI settings are configured.';
        triggerToast(msg, 'error');
        onClose();
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [invoiceId, onClose]);

  const handleLaunchUpiApp = async () => {
    if (!qrData?.uri) return;
    try {
      const supported = await Linking.canOpenURL(qrData.uri);
      if (!supported) {
        triggerToast('No UPI app found on this device. Scan the QR code instead.', 'info');
        return;
      }
      await Linking.openURL(qrData.uri);
    } catch {
      triggerToast('Unable to launch UPI app. Please scan the QR code.', 'error');
    }
  };

  const handlePickScreenshot = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      setScreenshot({
        uri: asset.uri,
        name: asset.fileName || 'upi-receipt.jpg',
        type: asset.mimeType || 'image/jpeg',
      });
    } catch {
      triggerToast('Could not open image library', 'error');
    }
  };

  const handleSubmitVerification = async () => {
    const trimmedUtr = utr.trim();
    if (!trimmedUtr) {
      triggerToast('UTR is required', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await apis.fees.submitUpi(invoiceId, { utr: trimmedUtr, screenshot });
      triggerToast('Payment submitted and is pending verification.', 'success');
      onSuccess();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to submit payment';
      triggerToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible
      onClose={onClose}
      title={step === 1 ? 'Pay via UPI' : 'Submit Payment Details'}
      maxWidth={440}
    >
      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={theme.colors.emerald[600]} />
        </View>
      ) : step === 1 && qrData ? (
        <View style={{ gap: theme.spacing[3.5] }}>
          <View
            style={[
              styles.infoBanner,
              {
                backgroundColor: theme.colors.emerald[50],
                borderColor: theme.colors.emerald[100],
              },
            ]}
          >
            <Text variant="bodySmall" weight="bold" color={theme.colors.emerald[700]} align="center">
              Pay securely using any UPI app on your device
            </Text>
            <Text variant="caption" color={theme.colors.emerald[700]} align="center" style={{ marginTop: theme.spacing[0.5] }}>
              Amount and details are pre-filled.
            </Text>
          </View>

          <Button
            title="Pay Now with UPI App"
            onPress={handleLaunchUpiApp}
            leftIcon={<QrCode size={18} color={theme.colors.white} />}
            style={{ backgroundColor: theme.colors.brand.upi }}
            fullWidth
          />

          <View style={styles.dividerRow}>
            <View style={[styles.dividerLine, { backgroundColor: theme.semantic.border }]} />
            <Text
              variant="caption"
              weight="bold"
              color={theme.semantic.textSubtle}
              style={{ fontSize: theme.typography.sizes['2xs'] }}
            >
              OR SCAN QR
            </Text>
            <View style={[styles.dividerLine, { backgroundColor: theme.semantic.border }]} />
          </View>

          <View style={[styles.qrWrap, { borderColor: theme.semantic.border }]}>
            <QRCode
              value={qrData.uri}
              size={156}
              color={pdfTokens.qrColors.dark}
              backgroundColor={pdfTokens.qrColors.light}
            />
          </View>

          <View
            style={[
              styles.summaryCard,
              {
                backgroundColor: theme.semantic.surfaceSubtle,
                borderColor: theme.semantic.border,
              },
            ]}
          >
            <View style={styles.summaryRow}>
              <Text variant="caption" color={theme.semantic.textMuted}>Amount Due</Text>
              <Text variant="bodySmall" weight="bold">
                {formatINR(qrData.amount, { fromPaise: true, decimals: 2 })}
              </Text>
            </View>
            {qrData.merchantName ? (
              <View style={styles.summaryRow}>
                <Text variant="caption" color={theme.semantic.textMuted}>Merchant</Text>
                <Text variant="caption" weight="semibold">{qrData.merchantName}</Text>
              </View>
            ) : null}
            {qrData.invoiceNumber ? (
              <View style={styles.summaryRow}>
                <Text variant="caption" color={theme.semantic.textMuted}>Invoice No</Text>
                <Text variant="caption" weight="semibold">{qrData.invoiceNumber}</Text>
              </View>
            ) : null}
            {qrData.upiId ? (
              <View
                style={[
                  styles.summaryRow,
                  {
                    borderTopWidth: 1,
                    borderTopColor: theme.semantic.border,
                    paddingTop: theme.spacing[2],
                    marginTop: theme.spacing[1],
                  },
                ]}
              >
                <Text variant="caption" color={theme.semantic.textMuted}>UPI ID</Text>
                <Text variant="caption" weight="semibold" style={{ maxWidth: '65%', textAlign: 'right' }}>
                  {qrData.upiId}
                </Text>
              </View>
            ) : null}
          </View>

          <Button
            title="I have made the payment"
            onPress={() => setStep(2)}
            style={{ backgroundColor: theme.colors.emerald[600] }}
            fullWidth
          />
        </View>
      ) : step === 2 ? (
        <View style={{ gap: theme.spacing[3.5] }}>
          <View
            style={[
              styles.alertBox,
              { backgroundColor: theme.blue[50], borderColor: theme.blue[100] },
            ]}
          >
            <AlertCircle size={18} color={theme.blue[700]} style={{ marginTop: theme.spacing[0.5] }} />
            <Text variant="caption" color={theme.blue[700]} style={{ flex: 1, marginLeft: theme.spacing[2] }}>
              Please enter the 12-digit UTR/Reference number of your successful UPI transaction.
            </Text>
          </View>

          <Input
            label="UTR / Transaction Reference No"
            required
            placeholder="e.g. 123456789012"
            value={utr}
            onChangeText={setUtr}
            autoCapitalize="characters"
          />

          <View>
            <Text variant="label" style={{ marginBottom: theme.spacing[1.5] }}>
              Payment Screenshot (Optional)
            </Text>
            <Pressable
              onPress={handlePickScreenshot}
              style={[
                styles.uploadDropzone,
                {
                  backgroundColor: theme.semantic.surfaceSubtle,
                  borderColor: theme.semantic.borderStrong,
                },
              ]}
            >
              {screenshot ? (
                <View style={{ alignItems: 'center', gap: theme.spacing[1.5] }}>
                  <Image
                    source={{ uri: screenshot.uri }}
                    style={{ width: theme.spacing[16], height: theme.spacing[16], borderRadius: theme.radii.md }}
                  />
                  <Text variant="caption" weight="bold" color={theme.colors.emerald[600]}>
                    {screenshot.name} (Tap to change)
                  </Text>
                </View>
              ) : (
                <View style={{ alignItems: 'center', gap: theme.spacing[1.5] }}>
                  <Upload size={22} color={theme.semantic.textSubtle} />
                  <Text variant="caption" color={theme.semantic.textMuted}>
                    Tap to upload screenshot
                  </Text>
                </View>
              )}
            </Pressable>
          </View>

          <View style={styles.actionsRow}>
            <Button
              title="Back"
              variant="secondary"
              onPress={() => setStep(1)}
              disabled={submitting}
              style={{ flex: 1 }}
            />
            <Button
              title={submitting ? 'Submitting...' : 'Submit Verification'}
              loading={submitting}
              disabled={submitting || !utr.trim()}
              onPress={handleSubmitVerification}
              leftIcon={<CheckCircle2 size={15} color={theme.colors.white} />}
              style={{ flex: 2, backgroundColor: theme.colors.emerald[600] }}
            />
          </View>
        </View>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  loadingWrap: {
    paddingVertical: spacing[10],
    alignItems: 'center',
  },
  infoBanner: {
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2.5],
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  qrWrap: {
    alignSelf: 'center',
    padding: spacing[3],
    backgroundColor: semanticColors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
  },
  summaryCard: {
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing[1.5],
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: spacing[3],
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  uploadDropzone: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: radii.lg,
    padding: spacing[4.5],
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing[2.5],
    marginTop: spacing[1],
  },
});
