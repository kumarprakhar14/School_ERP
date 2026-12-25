import { Document, Page, Text, View, StyleSheet, Image } from '@react-pdf/renderer';
import { PDF_COLORS, PDF_FONTS, PDF_RADII, PDF_SPACING } from '../../styles/pdfTokens';

const styles = StyleSheet.create({
  page: { padding: PDF_SPACING.page, fontFamily: PDF_FONTS.sans, color: PDF_COLORS.textPrimary },
  watermarkSuccess: { position: 'absolute', top: 300, left: 20, transform: 'rotate(-45deg)', fontSize: 60, color: PDF_COLORS.watermarkSuccess, fontFamily: PDF_FONTS.bold },
  watermarkPending: { position: 'absolute', top: 300, left: 20, transform: 'rotate(-45deg)', fontSize: 60, color: PDF_COLORS.watermarkNeutral, fontFamily: PDF_FONTS.bold },
  header: { flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 2, borderBottomColor: PDF_COLORS.borderDefault, paddingBottom: PDF_SPACING.xl, marginBottom: PDF_SPACING.xl },
  headerLeft: { flexDirection: 'row', alignItems: 'flex-start' },
  logo: { width: 60, height: 60, marginRight: 15, objectFit: 'contain' },
  defaultLogo: { width: 60, height: 60, backgroundColor: PDF_COLORS.primarySoft, justifyContent: 'center', alignItems: 'center', marginRight: 15, borderRadius: PDF_RADII.xs },
  defaultLogoText: { fontSize: 24, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.primary },
  schoolInfo: { justifyContent: 'center' },
  schoolName: { fontSize: 16, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textPrimary, marginBottom: PDF_SPACING.xs },
  contactInfo: { fontSize: 10, color: PDF_COLORS.textMuted, width: 250, lineHeight: 1.4 },
  headerRight: { alignItems: 'flex-end' },
  documentTitle: { fontSize: 20, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.borderDefault, marginBottom: 10, letterSpacing: 2 },
  infoRow: { flexDirection: 'row', marginBottom: PDF_SPACING.xs, width: '100%', justifyContent: 'flex-end' },
  infoLabel: { fontSize: 10, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textSecondary, width: 75, textAlign: 'right', marginRight: 10 },
  infoValue: { fontSize: 10, color: PDF_COLORS.textPrimary, width: 90, textAlign: 'left' },
  
  statusBannerSuccess: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: PDF_COLORS.successBg, padding: PDF_SPACING.md, borderRadius: PDF_RADII.sm, marginBottom: PDF_SPACING.xl, borderWidth: 1, borderColor: PDF_COLORS.successBorder },
  statusBannerPending: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: PDF_COLORS.warningBg, padding: PDF_SPACING.md, borderRadius: PDF_RADII.sm, marginBottom: PDF_SPACING.xl, borderWidth: 1, borderColor: PDF_COLORS.warningBorder },
  statusLeft: { flexDirection: 'row', alignItems: 'center' },
  statusDotSuccess: { width: 8, height: 8, borderRadius: PDF_RADII.xs, backgroundColor: PDF_COLORS.successDot, marginRight: PDF_SPACING.sm },
  statusDotPending: { width: 8, height: 8, borderRadius: PDF_RADII.xs, backgroundColor: PDF_COLORS.warningDot, marginRight: PDF_SPACING.sm },
  statusTextSuccess: { fontSize: 12, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.successDark },
  statusTextPending: { fontSize: 12, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.warningDark },
  statusAmount: { fontSize: 14, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textPrimary },

  detailsGrid: { flexDirection: 'row', marginBottom: PDF_SPACING.xl, borderBottomWidth: 1, borderBottomColor: PDF_COLORS.borderSubtle, paddingBottom: PDF_SPACING.xl },
  detailsCol: { flex: 1 },
  detailsTitle: { fontSize: 9, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textSubtle, textTransform: 'uppercase', marginBottom: 10 },
  detailRow: { flexDirection: 'row', marginBottom: 6 },
  detailLabel: { fontSize: 10, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textMuted, width: 90 },
  detailValue: { fontSize: 10, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textPrimary },

  amountContainer: { backgroundColor: PDF_COLORS.surfaceMuted, padding: PDF_SPACING.xl, borderRadius: PDF_RADII.sm, marginBottom: PDF_SPACING.xl, borderWidth: 1, borderColor: PDF_COLORS.borderDefault },
  amountRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  amountLabel: { fontSize: 12, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textSecondary },
  amountValue: { fontSize: 18, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textPrimary },
  remarksContainer: { marginTop: 15, paddingTop: 15, borderTopWidth: 1, borderTopColor: PDF_COLORS.borderDefault },
  remarksLabel: { fontSize: 10, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textMuted, marginBottom: PDF_SPACING.xs },
  remarksText: { fontSize: 10, color: PDF_COLORS.textBody },

  footer: { borderTopWidth: 1, borderTopColor: PDF_COLORS.borderDefault, paddingTop: 15, marginTop: 'auto', flexDirection: 'row', justifyContent: 'space-between' },
  termsContainer: { flex: 1 },
  termsTitle: { fontSize: 9, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textMuted, marginBottom: PDF_SPACING.xs },
  termsText: { fontSize: 8, color: PDF_COLORS.textSubtle, lineHeight: 1.4 },
  qrContainer: { flexDirection: 'row', alignItems: 'center', marginTop: 15 },
  qrCode: { width: 40, height: 40, marginRight: 10, borderWidth: 1, borderColor: PDF_COLORS.borderSubtle },
  qrTextContainer: { justifyContent: 'center' },
  qrTextTitle: { fontSize: 8, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textMuted, textTransform: 'uppercase' },
  qrTextSub: { fontSize: 8, color: PDF_COLORS.textSubtle },
});

const PaymentReceiptDocument = ({ data, qrUrl }) => {
  if (!data) return null;

  const {
    receiptNumber,
    amount,
    paymentMode,
    referenceNo,
    utr,
    createdAt,
    remarks,
    status,
    invoice,
    school
  } = data;

  const student = invoice?.student;
  const isSuccess = status === 'SUCCESS';
  
  const statusText = isSuccess ? 'PAYMENT SUCCESSFUL' : String(status || 'PENDING').replace(/_/g, ' ');

  const formatAmount = (amt) => `Rs. ${(amt / 100).toFixed(2)}`;

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <Text style={isSuccess ? styles.watermarkSuccess : styles.watermarkPending}>{statusText}</Text>
        
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            {school?.settings?.logoUrl ? (
              <Image src={school.settings.logoUrl} style={styles.logo} />
            ) : (
              <View style={styles.defaultLogo}>
                <Text style={styles.defaultLogoText}>{school?.name?.charAt(0) || 'S'}</Text>
              </View>
            )}
            <View style={styles.schoolInfo}>
              <Text style={styles.schoolName}>{school?.name || 'School Name'}</Text>
              {school?.settings?.contactInfo && (
                <Text style={styles.contactInfo}>{school.settings.contactInfo}</Text>
              )}
            </View>
          </View>
          <View style={styles.headerRight}>
            <Text style={styles.documentTitle}>PAYMENT RECEIPT</Text>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Receipt No:</Text>
              <Text style={styles.infoValue}>{receiptNumber}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Generated On:</Text>
              <Text style={styles.infoValue}>{new Date(createdAt).toLocaleString('en-IN')}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Invoice Ref:</Text>
              <Text style={styles.infoValue}>{invoice?.invoiceNumber || 'N/A'}</Text>
            </View>
          </View>
        </View>

        <View style={isSuccess ? styles.statusBannerSuccess : styles.statusBannerPending}>
          <View style={styles.statusLeft}>
            <View style={isSuccess ? styles.statusDotSuccess : styles.statusDotPending} />
            <Text style={isSuccess ? styles.statusTextSuccess : styles.statusTextPending}>{statusText}</Text>
          </View>
          <Text style={styles.statusAmount}>{formatAmount(amount)}</Text>
        </View>

        <View style={styles.detailsGrid}>
          <View style={styles.detailsCol}>
            <Text style={styles.detailsTitle}>Received From</Text>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Student Name:</Text>
              <Text style={styles.detailValue}>{student?.name || 'N/A'}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Admission No:</Text>
              <Text style={styles.detailValue}>{student?.erpId || 'N/A'}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Class/Sec:</Text>
              <Text style={styles.detailValue}>
                {student?.studentProfile?.section?.class?.name || ''} - {student?.studentProfile?.section?.name || ''}
              </Text>
            </View>
          </View>
          <View style={styles.detailsCol}>
            <Text style={styles.detailsTitle}>Payment Details</Text>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Payment Mode:</Text>
              <Text style={styles.detailValue}>{paymentMode || 'N/A'}</Text>
            </View>
            {(referenceNo || utr) && (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Transaction Ref:</Text>
                <Text style={styles.detailValue}>{referenceNo || utr}</Text>
              </View>
            )}
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Fee Category:</Text>
              <Text style={styles.detailValue}>Tuition Fee</Text>
            </View>
          </View>
        </View>

        <View style={styles.amountContainer}>
          <View style={styles.amountRow}>
            <Text style={styles.amountLabel}>Amount Received</Text>
            <Text style={styles.amountValue}>{formatAmount(amount)}</Text>
          </View>
          {remarks && (
            <View style={styles.remarksContainer}>
              <Text style={styles.remarksLabel}>Remarks:</Text>
              <Text style={styles.remarksText}>{remarks}</Text>
            </View>
          )}
        </View>

        <View style={styles.footer}>
          <View style={styles.termsContainer}>
            <Text style={styles.termsTitle}>Thank you for your payment!</Text>
            <Text style={styles.termsText}>This receipt is electronically generated and is valid subject to the realization of the cheque/demand draft/online transfer.</Text>
            
            {qrUrl && (
              <View style={styles.qrContainer}>
                <Image src={qrUrl} style={styles.qrCode} />
                <View style={styles.qrTextContainer}>
                  <Text style={styles.qrTextTitle}>Scan to Verify</Text>
                  <Text style={styles.qrTextSub}>Authenticity of this document</Text>
                </View>
              </View>
            )}
          </View>
        </View>
      </Page>
    </Document>
  );
};

export default PaymentReceiptDocument;
