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
  calculateInvoiceBalance,
  formatDateIST,
  formatINR,
  type FeeInvoiceItem,
} from '@schoolchakra/shared';
import { ArrowLeft, Download, Printer } from 'lucide-react-native';
import { Badge, Button, Card, Text } from '@/components/primitives';
import { apis } from '@/lib/api';
import { buildInvoiceHtml } from '@/lib/feeDocuments';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, screenLayout, spacing } from '@/theme/tokens';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export default function InvoiceDetailScreen() {
  const theme = useTheme();
  const { invoiceId } = useLocalSearchParams<{ invoiceId: string }>();

  const [data, setData] = useState<FeeInvoiceItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'share' | 'print' | null>(null);

  useEffect(() => {
    if (!invoiceId) return;
    let active = true;
    void (async () => {
      try {
        const res = await apis.fees.getInvoiceById(invoiceId);
        if (active) setData(res.data);
      } catch (err: unknown) {
        if (!active) return;
        const msg =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Failed to fetch invoice';
        setError(msg);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [invoiceId]);

  const handleSharePdf = async () => {
    if (!data) return;
    setBusyAction('share');
    try {
      const html = buildInvoiceHtml(data);
      const { uri } = await Print.printToFileAsync({ html });
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        triggerToast(`PDF saved to ${uri}`, 'info');
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: `Invoice-${data.invoiceNumber}`,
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
      const html = buildInvoiceHtml(data);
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
            {error || 'Invoice not found'}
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

  const balance = calculateInvoiceBalance(data);
  const statusLabel = balance.isFullyPaid
    ? 'PAID'
    : balance.paidPaise > 0
      ? 'PARTIALLY PAID'
      : 'PENDING';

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
          <Badge
            label={statusLabel}
            variant={
              balance.isFullyPaid ? 'success' : balance.paidPaise > 0 ? 'brand' : 'warning'
            }
          />
        </View>

        <View style={[styles.metaBlock, { backgroundColor: theme.semantic.surfaceSubtle, borderColor: theme.semantic.border }]}>
          <View style={styles.metaRow}>
            <Text variant="caption" color={theme.semantic.textMuted}>Invoice No</Text>
            <Text variant="caption" weight="bold">{data.invoiceNumber}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text variant="caption" color={theme.semantic.textMuted}>Generated On</Text>
            <Text variant="caption" weight="semibold">
              {formatDateIST(data.createdAt || new Date().toISOString(), 'datetime')}
            </Text>
          </View>
          {data.dueDate ? (
            <View style={styles.metaRow}>
              <Text variant="caption" color={theme.semantic.textMuted}>Due Date</Text>
              <Text variant="caption" weight="bold" color={theme.colors.red[600]}>
                {formatDateIST(data.dueDate, 'medium')}
              </Text>
            </View>
          ) : null}
          <View style={styles.metaRow}>
            <Text variant="caption" color={theme.semantic.textMuted}>Student</Text>
            <Text variant="caption" weight="bold">
              {data.student?.name || 'N/A'} ({data.student?.erpId || 'N/A'})
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text variant="caption" color={theme.semantic.textMuted}>Period</Text>
            <Text variant="caption" weight="semibold">
              {MONTH_NAMES[(data.month || 1) - 1] ?? ''} {data.year}
            </Text>
          </View>
        </View>

        <View style={[styles.summaryBox, { borderTopColor: theme.semantic.borderSubtle }]}>
          <View style={styles.metaRow}>
            <Text variant="bodySmall" color={theme.semantic.textSecondary}>Subtotal</Text>
            <Text variant="bodySmall" weight="bold">
              {formatINR(balance.totalPaise, { fromPaise: true, decimals: 2 })}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text variant="bodySmall" color={theme.colors.emerald[600]}>Paid Amount</Text>
            <Text variant="bodySmall" weight="bold" color={theme.colors.emerald[600]}>
              -{formatINR(balance.paidPaise, { fromPaise: true, decimals: 2 })}
            </Text>
          </View>
          <View style={[styles.totalBox, { backgroundColor: theme.semantic.surfaceSubtle }]}>
            <Text variant="body" weight="bold">Balance Due</Text>
            <Text variant="h3">{formatINR(balance.duePaise, { fromPaise: true, decimals: 2 })}</Text>
          </View>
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
  summaryBox: {
    marginTop: spacing[4],
    paddingTop: spacing[3.5],
    borderTopWidth: 1,
    gap: spacing[2],
  },
  totalBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing[3],
    borderRadius: radii.lg,
    marginTop: spacing[1],
  },
});
