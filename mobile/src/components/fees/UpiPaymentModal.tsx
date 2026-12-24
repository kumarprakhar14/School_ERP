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
        <View style={{ gap: 14 }}>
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
            <Text variant="caption" color={theme.colors.emerald[700]} align="center" style={{ marginTop: 2 }}>
              Amount and details are pre-filled.
            </Text>
          </View>

          <Button
            title="Pay Now with UPI App"
            onPress={handleLaunchUpiApp}
            leftIcon={<QrCode size={18} color={theme.colors.white} />}
            style={{ backgroundColor: '#00A15D' }}
            fullWidth
          />

          <View style={styles.dividerRow}>
            <View style={[styles.dividerLine, { backgroundColor: theme.colors.gray[200] }]} />
            <Text variant="caption" weight="bold" color={theme.colors.gray[400]} style={{ fontSize: 10 }}>
              OR SCAN QR
            </Text>
            <View style={[styles.dividerLine, { backgroundColor: theme.colors.gray[200] }]} />
          </View>

          <View style={[styles.qrWrap, { borderColor: theme.colors.gray[100] }]}>
            <QRCode value={qrData.uri} size={156} color="#111827" backgroundColor="#ffffff" />
          </View>

          <View
            style={[
              styles.summaryCard,
              {
                backgroundColor: theme.colors.gray[50],
                borderColor: theme.colors.gray[100],
              },
            ]}
          >
            <View style={styles.summaryRow}>
              <Text variant="caption" color={theme.colors.gray[500]}>Amount Due</Text>
              <Text variant="bodySmall" weight="bold">
                {formatINR(qrData.amount, { fromPaise: true, decimals: 2 })}
              </Text>
            </View>
            {qrData.merchantName ? (
              <View style={styles.summaryRow}>
                <Text variant="caption" color={theme.colors.gray[500]}>Merchant</Text>
                <Text variant="caption" weight="semibold">{qrData.merchantName}</Text>
              </View>
            ) : null}
            {qrData.invoiceNumber ? (
              <View style={styles.summaryRow}>
                <Text variant="caption" color={theme.colors.gray[500]}>Invoice No</Text>
                <Text variant="caption" weight="semibold">{qrData.invoiceNumber}</Text>
              </View>
            ) : null}
            {qrData.upiId ? (
              <View style={[styles.summaryRow, { borderTopWidth: 1, borderTopColor: theme.colors.gray[200], paddingTop: 8, marginTop: 4 }]}>
                <Text variant="caption" color={theme.colors.gray[500]}>UPI ID</Text>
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
        <View style={{ gap: 14 }}>
          <View
            style={[
              styles.alertBox,
              { backgroundColor: theme.blue[50], borderColor: theme.blue[100] },
            ]}
          >
            <AlertCircle size={18} color={theme.blue[700]} style={{ marginTop: 1 }} />
            <Text variant="caption" color={theme.blue[700]} style={{ flex: 1, marginLeft: 8 }}>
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
            <Text variant="label" style={{ marginBottom: 6 }}>
              Payment Screenshot (Optional)
            </Text>
            <Pressable
              onPress={handlePickScreenshot}
              style={[
                styles.uploadDropzone,
                {
                  backgroundColor: theme.colors.gray[50],
                  borderColor: theme.colors.gray[300],
                },
              ]}
            >
              {screenshot ? (
                <View style={{ alignItems: 'center', gap: 6 }}>
                  <Image
                    source={{ uri: screenshot.uri }}
                    style={{ width: 64, height: 64, borderRadius: 8 }}
                  />
                  <Text variant="caption" weight="bold" color={theme.colors.emerald[600]}>
                    {screenshot.name} (Tap to change)
                  </Text>
                </View>
              ) : (
                <View style={{ alignItems: 'center', gap: 6 }}>
                  <Upload size={22} color={theme.colors.gray[400]} />
                  <Text variant="caption" color={theme.colors.gray[500]}>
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
    paddingVertical: 40,
    alignItems: 'center',
  },
  infoBanner: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  qrWrap: {
    alignSelf: 'center',
    padding: 12,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
  },
  summaryCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  uploadDropzone: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
});
