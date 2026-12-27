import { Document, Page, Text, View, StyleSheet, Image } from '@react-pdf/renderer';
import { PDF_COLORS, PDF_FONTS, PDF_RADII, PDF_SPACING } from '../../styles/pdfTokens';

const styles = StyleSheet.create({
  page: { padding: PDF_SPACING.page, fontFamily: PDF_FONTS.sans, color: PDF_COLORS.textPrimary },
  watermark: { position: 'absolute', top: 300, left: 100, transform: 'rotate(-45deg)', fontSize: 80, color: PDF_COLORS.watermarkNeutral, fontFamily: PDF_FONTS.bold },
  header: { flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 2, borderBottomColor: PDF_COLORS.borderDefault, paddingBottom: PDF_SPACING.xl, marginBottom: PDF_SPACING.xl },
  headerLeft: { flexDirection: 'row', alignItems: 'flex-start' },
  logo: { width: 60, height: 60, marginRight: 15, objectFit: 'contain' },
  defaultLogo: { width: 60, height: 60, backgroundColor: PDF_COLORS.primarySoft, justifyContent: 'center', alignItems: 'center', marginRight: 15, borderRadius: PDF_RADII.xs },
  defaultLogoText: { fontSize: 24, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.primary },
  schoolInfo: { justifyContent: 'center' },
  schoolName: { fontSize: 16, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textPrimary, marginBottom: PDF_SPACING.xs },
  contactInfo: { fontSize: 10, color: PDF_COLORS.textMuted, width: 250, lineHeight: 1.4 },
  headerRight: { alignItems: 'flex-end' },
  invoiceTitle: { fontSize: 24, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.borderDefault, marginBottom: 10, letterSpacing: 2 },
  infoRow: { flexDirection: 'row', marginBottom: PDF_SPACING.xs, width: '100%', justifyContent: 'flex-end' },
  infoLabel: { fontSize: 10, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textSecondary, width: 75, textAlign: 'right', marginRight: 10 },
  infoValue: { fontSize: 10, color: PDF_COLORS.textPrimary, width: 80, textAlign: 'left' },
  infoValueRed: { fontSize: 10, color: PDF_COLORS.danger, width: 80, textAlign: 'left' },
  
  billedToContainer: { backgroundColor: PDF_COLORS.surfaceMuted, padding: 15, borderRadius: PDF_RADII.sm, marginBottom: PDF_SPACING.xl, borderWidth: 1, borderColor: PDF_COLORS.borderSubtle },
  billedToTitle: { fontSize: 9, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textSubtle, textTransform: 'uppercase', marginBottom: 10, borderBottomWidth: 1, borderBottomColor: PDF_COLORS.borderDefault, paddingBottom: 5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  gridItem: { width: '50%', marginBottom: 10 },
  gridLabel: { fontSize: 10, color: PDF_COLORS.textMuted, marginBottom: 2 },
  gridValue: { fontSize: 11, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textPrimary },
  
  table: { width: '100%', marginBottom: PDF_SPACING.xl },
  tableHeader: { flexDirection: 'row', backgroundColor: PDF_COLORS.surfaceMuted, borderTopWidth: 1, borderBottomWidth: 1, borderColor: PDF_COLORS.borderDefault, paddingVertical: PDF_SPACING.sm },
  tableHeaderCellLeft: { flex: 2, fontSize: 10, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textSecondary, paddingLeft: 10 },
  tableHeaderCellCenter: { flex: 1, fontSize: 10, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textSecondary, textAlign: 'center' },
  tableHeaderCellRight: { flex: 1, fontSize: 10, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textSecondary, textAlign: 'right', paddingRight: 10 },
  tableRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: PDF_COLORS.borderSubtle, paddingVertical: PDF_SPACING.md },
  tableCellDesc: { flex: 2, paddingLeft: 10 },
  descTitle: { fontSize: 11, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textPrimary },
  descRemarks: { fontSize: 9, color: PDF_COLORS.textMuted, marginTop: PDF_SPACING.xs },
  tableCellPeriod: { flex: 1, fontSize: 10, color: PDF_COLORS.textSecondary, textAlign: 'center' },
  tableCellAmount: { flex: 1, fontSize: 11, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textPrimary, textAlign: 'right', paddingRight: 10 },

  summaryContainer: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 30 },
  summaryBox: { width: '50%' },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: PDF_COLORS.borderSubtle },
  summaryLabel: { fontSize: 11, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textSecondary },
  summaryValue: { fontSize: 11, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textPrimary },
  summaryRowPaid: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: PDF_COLORS.borderSubtle },
  summaryLabelPaid: { fontSize: 11, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.success },
  summaryValuePaid: { fontSize: 11, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.success },
  summaryRowTotal: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, backgroundColor: PDF_COLORS.surfaceMuted, paddingHorizontal: 10, marginTop: 5, borderRadius: PDF_RADII.xs },
  summaryLabelTotal: { fontSize: 12, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textPrimary },
  summaryValueTotal: { fontSize: 14, fontFamily: PDF_FONTS.bold, color: PDF_COLORS.textPrimary },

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

const InvoiceDocument = ({ data, qrUrl }) => {
  if (!data) return null;

  const {
    invoiceNumber,
    month,
    year,
    totalAmount,
    dueDate,
    createdAt,
    remarks,
    student,
    school,
    payments
  } = data;

  const paidAmount = payments?.reduce((sum, p) => p.status === 'SUCCESS' ? sum + p.amount : sum, 0) || 0;
  const balanceDue = totalAmount - paidAmount;
  const isPaid = balanceDue <= 0;
  
  const statusText = isPaid ? 'PAID' : (paidAmount > 0 ? 'PARTIALLY PAID' : 'PENDING');
  
  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const feeMonth = monthNames[month - 1] || month;

  const formatAmount = (amt) => `Rs. ${(amt / 100).toFixed(2)}`;

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <Text style={styles.watermark}>{statusText}</Text>
        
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
            <Text style={styles.invoiceTitle}>INVOICE</Text>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Invoice No:</Text>
              <Text style={styles.infoValue}>{invoiceNumber}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Generated On:</Text>
              <Text style={styles.infoValue}>{new Date(createdAt).toLocaleString('en-IN')}</Text>
            </View>
            {dueDate && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Due Date:</Text>
                <Text style={styles.infoValueRed}>{new Date(dueDate).toLocaleDateString('en-IN')}</Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.billedToContainer}>
          <Text style={styles.billedToTitle}>Billed To</Text>
          <View style={styles.grid}>
            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Student Name</Text>
              <Text style={styles.gridValue}>{student?.name || 'N/A'}</Text>
            </View>
            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Admission No</Text>
              <Text style={styles.gridValue}>{student?.erpId || 'N/A'}</Text>
            </View>
            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Class & Section</Text>
              <Text style={styles.gridValue}>
                {student?.studentProfile?.section?.class?.name || ''} - {student?.studentProfile?.section?.name || ''}
              </Text>
            </View>
            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Contact</Text>
              <Text style={styles.gridValue}>{student?.phoneNo || student?.email || 'N/A'}</Text>
            </View>
          </View>
        </View>

        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={styles.tableHeaderCellLeft}>Description</Text>
            <Text style={styles.tableHeaderCellCenter}>Period</Text>
            <Text style={styles.tableHeaderCellRight}>Amount</Text>
          </View>
          <View style={styles.tableRow}>
            <View style={styles.tableCellDesc}>
              <Text style={styles.descTitle}>Tuition Fee</Text>
              {remarks && <Text style={styles.descRemarks}>{remarks}</Text>}
            </View>
            <Text style={styles.tableCellPeriod}>{feeMonth} {year}</Text>
            <Text style={styles.tableCellAmount}>{formatAmount(totalAmount)}</Text>
          </View>
        </View>

        <View style={styles.summaryContainer}>
          <View style={styles.summaryBox}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Subtotal:</Text>
              <Text style={styles.summaryValue}>{formatAmount(totalAmount)}</Text>
            </View>
            <View style={styles.summaryRowPaid}>
              <Text style={styles.summaryLabelPaid}>Paid Amount:</Text>
              <Text style={styles.summaryValuePaid}>-{formatAmount(paidAmount)}</Text>
            </View>
            <View style={styles.summaryRowTotal}>
              <Text style={styles.summaryLabelTotal}>Balance Due:</Text>
              <Text style={styles.summaryValueTotal}>{formatAmount(balanceDue > 0 ? balanceDue : 0)}</Text>
            </View>
          </View>
        </View>

        <View style={styles.footer}>
          <View style={styles.termsContainer}>
            <Text style={styles.termsTitle}>Terms & Conditions:</Text>
            <Text style={styles.termsText}>1. Please clear all dues before the due date to avoid late fees.</Text>
            <Text style={styles.termsText}>2. This is a computer-generated document and does not require a physical signature.</Text>
            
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

export default InvoiceDocument;
