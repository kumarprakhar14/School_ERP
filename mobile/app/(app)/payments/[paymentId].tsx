import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { router, useLocalSearchParams } from 'expo-router';
import {
  formatDateIST,
  formatINR,
  type FeePaymentItem,
} from '@schoolchakra/shared';
import { ArrowLeft, Download, Printer } from 'lucide-react-native';
import { Badge, Button, Card, Text } from '@/components/primitives';
import { apis } from '@/lib/api';
import { buildPaymentReceiptHtml } from '@/lib/feeDocuments';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, screenLayout, spacing } from '@/theme/tokens';

export default function PaymentReceiptDetailScreen() {
  const theme = useTheme();
  const { paymentId } = useLocalSearchParams<{ paymentId: string }>();

  const [data, setData] = useState<FeePaymentItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'share' | 'print' | null>(null);

  useEffect(() => {
    if (!paymentId) return;
    let active = true;
    void (async () => {
      try {
        const res = await apis.fees.getPaymentById(paymentId);
        if (active) setData(res.data);
      } catch (err: unknown) {
        if (!active) return;
        const msg =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Failed to fetch payment receipt';
        setError(msg);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [paymentId]);

  const handleSharePdf = async () => {
    if (!data) return;
    setBusyAction('share');
    try {
      const html = buildPaymentReceiptHtml(data);
      const { uri } = await Print.printToFileAsync({ html });
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        triggerToast(`PDF saved to ${uri}`, 'info');
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: `Receipt-${data.receiptNumber || data.id}`,
        UTI: 'com.adobe.pdf',
      });
    } catch {
      triggerToast('Failed to generate or share PDF', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePrint = async () => {
    if (!data) return;
    setBusyAction('print');
    try {
      const html = buildPaymentReceiptHtml(data);
      await Print.printAsync({ html });
    } catch {
      triggerToast('Failed to open system print dialog', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.blue[600]} />
      </View>
    );
  }

  if (error || !data) {
    return (
      <View style={screenLayout.contentPadding}>
        <Card style={styles.errorCard}>
          <Text variant="bodySmall" color={theme.colors.red[600]} align="center">
            {error || 'Payment receipt not found'}
          </Text>
          <Button
            title="Back to Fees"
            variant="secondary"
            onPress={() => router.replace('/fees')}
            style={{ marginTop: theme.spacing[3.5] }}
          />
        </Card>
      </View>
    );
  }

  const isSuccess = data.status === 'SUCCESS';
  const statusLabel = isSuccess
    ? 'PAYMENT SUCCESSFUL'
    : String(data.status || 'PENDING').replace(/_/g, ' ');
  const student = data.invoice?.student;

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <Card padding={4}>
        <View style={styles.toolbar}>
          <Button
            title="Back"
            size="sm"
            variant="secondary"
            leftIcon={<ArrowLeft size={15} color={theme.semantic.textSecondary} />}
            onPress={() => router.back()}
          />
          <View style={styles.toolbarRight}>
            <Button
              title="Print"
              size="sm"
              variant="outline"
              loading={busyAction === 'print'}
              disabled={busyAction !== null}
              leftIcon={<Printer size={15} color={theme.blue[700]} />}
              onPress={handlePrint}
            />
            <Button
              title="PDF"
              size="sm"
              loading={busyAction === 'share'}
              disabled={busyAction !== null}
              leftIcon={<Download size={15} color={theme.colors.white} />}
              onPress={handleSharePdf}
            />
          </View>
        </View>
      </Card>

      <Card>
        <View style={styles.docHeader}>
          <View style={{ flex: 1 }}>
            <Text variant="h3">{data.school?.name || 'School Name'}</Text>
            {data.school?.settings?.contactInfo ? (
              <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[1] }}>
                {data.school.settings.contactInfo}
              </Text>
            ) : null}
          </View>
          <Badge label={statusLabel} variant={isSuccess ? 'success' : 'warning'} />
        </View>

        <View
          style={[
            styles.amountBanner,
            {
              backgroundColor: isSuccess ? theme.colors.emerald[50] : theme.colors.amber[50],
              borderColor: isSuccess ? theme.colors.emerald[200] : theme.colors.amber[200],
            },
          ]}
        >
          <Text variant="bodySmall" weight="bold" color={isSuccess ? theme.colors.emerald[700] : theme.colors.amber[700]}>
            Amount Received
          </Text>
          <Text variant="h2" color={theme.semantic.textPrimary}>
            {formatINR(data.amount, { fromPaise: true, decimals: 2 })}
          </Text>
        </View>

        <View style={[styles.metaBlock, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
          <View style={styles.metaRow}>
            <Text variant="caption" color={theme.semantic.textMuted}>Receipt No</Text>
            <Text variant="caption" weight="bold">{data.receiptNumber || data.id}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text variant="caption" color={theme.semantic.textMuted}>Invoice Ref</Text>
            <Text variant="caption" weight="semibold">{data.invoice?.invoiceNumber || 'N/A'}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text variant="caption" color={theme.semantic.textMuted}>Paid On</Text>
            <Text variant="caption" weight="semibold">
              {formatDateIST(data.paidAt || data.createdAt || new Date().toISOString(), 'datetime')}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text variant="caption" color={theme.semantic.textMuted}>Student</Text>
            <Text variant="caption" weight="bold">
              {student?.name || 'N/A'} ({student?.erpId || 'N/A'})
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text variant="caption" color={theme.semantic.textMuted}>Payment Mode</Text>
            <Text variant="caption" weight="semibold">{data.paymentMode || 'N/A'}</Text>
          </View>
          {data.referenceNo || data.utr ? (
            <View style={styles.metaRow}>
              <Text variant="caption" color={theme.semantic.textMuted}>Transaction Ref</Text>
              <Text variant="caption" weight="semibold">{data.referenceNo || data.utr}</Text>
            </View>
          ) : null}
          {data.remarks ? (
            <View style={styles.metaRow}>
              <Text variant="caption" color={theme.semantic.textMuted}>Remarks</Text>
              <Text variant="caption" weight="semibold">{data.remarks}</Text>
            </View>
          ) : null}
        </View>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing[16],
  },
  errorCard: {
    alignItems: 'center',
    paddingVertical: spacing[7],
  },
  scrollContent: {
    ...screenLayout.scrollContent,
  },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  toolbarRight: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  docHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing[2.5],
  },
  amountBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing[3.5],
    borderRadius: radii.lg,
    borderWidth: 1,
    marginTop: spacing[4],
  },
  metaBlock: {
    padding: spacing[3.5],
    borderRadius: radii.lg,
    borderWidth: 1,
    gap: spacing[2],
    marginTop: spacing[4],
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing[2],
  },
});
