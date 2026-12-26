import {
  calculateInvoiceBalance,
  formatDateIST,
  formatINR,
  pdfTokens,
  radii,
  spacing,
  typography,
  type FeeInvoiceItem,
  type FeePaymentItem,
} from '@schoolchakra/shared';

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

const C = pdfTokens.colors;
const S = pdfTokens.spacing;
const R = pdfTokens.radii;
const T = typography.sizes;
const W = typography.weights;

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function readClassSection(student?: FeeInvoiceItem['student'] | null): string {
  const profile = student?.studentProfile as
    | { section?: { name?: string; class?: { name?: string } } }
    | null
    | undefined;
  const cls = profile?.section?.class?.name || '';
  const sec = profile?.section?.name || '';
  return cls || sec ? `${cls}${cls && sec ? ' - ' : ''}${sec}` : 'N/A';
}

function readContact(student?: FeeInvoiceItem['student'] | null): string {
  const details = student?.contactDetails;
  if (typeof details === 'string' && details.trim()) {
    return details;
  }
  if (details && typeof details === 'object') {
    const phone = typeof details.phone === 'string' ? details.phone : '';
    const email = typeof details.email === 'string' ? details.email : '';
    const joined = [phone, email].filter(Boolean).join(' • ');
    if (joined) return joined;
  }
  return 'N/A';
}

export function buildInvoiceHtml(data: FeeInvoiceItem): string {
  const balance = calculateInvoiceBalance(data);
  const statusText = balance.isFullyPaid
    ? 'PAID'
    : balance.paidPaise > 0
      ? 'PARTIALLY PAID'
      : 'PENDING';
  const feeMonth = MONTH_NAMES[(data.month || 1) - 1] ?? String(data.month);
  const schoolName = data.school?.name || 'School Name';
  const logoHtml = data.school?.settings?.logoUrl
    ? `<img src="${esc(data.school.settings.logoUrl)}" class="logo" />`
    : `<div class="default-logo">${esc(schoolName.charAt(0).toUpperCase())}</div>`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: ${pdfTokens.fonts.sans}, Arial, sans-serif; color: ${C.textPrimary}; padding: ${spacing[9]}px; margin: 0; position: relative; }
    .watermark { position: fixed; top: 42%; left: 16%; transform: rotate(-35deg); font-size: 64px; font-weight: ${W.extrabold}; color: ${C.watermarkNeutral}; z-index: 0; }
    .wrap { position: relative; z-index: 1; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid ${C.borderDefault}; padding-bottom: ${spacing[4.5]}px; margin-bottom: ${S.xl}px; }
    .header-left { display: flex; align-items: flex-start; gap: ${spacing[3.5]}px; }
    .logo { width: ${spacing[14]}px; height: ${spacing[14]}px; object-fit: contain; border-radius: ${R.sm}px; }
    .default-logo { width: ${spacing[14]}px; height: ${spacing[14]}px; border-radius: ${R.sm}px; background: ${C.primarySoft}; color: ${C.primary}; display: flex; align-items: center; justify-content: center; font-size: ${T['2xl']}px; font-weight: ${W.bold}; }
    .school-name { font-size: ${T.lg}px; font-weight: ${W.bold}; margin: 0 0 ${S.xs}px 0; }
    .school-contact { font-size: ${T.xs}px; color: ${C.textMuted}; max-width: 240px; line-height: ${typography.leading.snug}; }
    .header-right { text-align: right; }
    .doc-title { font-size: ${T['2xl']}px; font-weight: ${W.extrabold}; color: ${C.headingMuted}; letter-spacing: 2px; margin: 0 0 ${S.sm}px 0; }
    .meta-line { font-size: ${T.xs}px; margin-bottom: ${spacing[0.5]}px; }
    .meta-label { font-weight: ${W.bold}; color: ${C.textSecondary}; }
    .billed { background: ${C.surfaceMuted}; border: 1px solid ${C.borderSubtle}; border-radius: ${radii.md}px; padding: ${spacing[3.5]}px; margin-bottom: ${S.xl}px; }
    .section-title { font-size: ${T['2xs']}px; font-weight: ${W.bold}; color: ${C.textSubtle}; text-transform: uppercase; border-bottom: 1px solid ${C.borderDefault}; padding-bottom: ${spacing[1.5]}px; margin-bottom: ${spacing[2.5]}px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: ${spacing[2.5]}px; }
    .grid-label { font-size: ${T['2xs']}px; color: ${C.textMuted}; margin-bottom: ${spacing[0.5]}px; }
    .grid-val { font-size: ${T.xs}px; font-weight: ${W.bold}; }
    table { width: 100%; border-collapse: collapse; margin-bottom: ${S.xl}px; }
    th { background: ${C.surfaceMuted}; border-top: 1px solid ${C.borderDefault}; border-bottom: 1px solid ${C.borderDefault}; padding: ${spacing[2.5]}px; font-size: ${T.xs}px; color: ${C.textSecondary}; text-align: left; }
    td { padding: ${S.md}px ${spacing[2.5]}px; border-bottom: 1px solid ${C.borderSubtle}; font-size: ${T.xs}px; }
    .right { text-align: right; }
    .center { text-align: center; }
    .summary { width: 52%; margin-left: auto; margin-bottom: ${spacing[6]}px; }
    .sum-row { display: flex; justify-content: space-between; padding: ${spacing[1.5]}px 0; border-bottom: 1px solid ${C.borderSubtle}; font-size: ${T.xs}px; font-weight: ${W.bold}; }
    .sum-paid { color: ${C.success}; }
    .sum-total { background: ${C.surfaceMuted}; padding: ${spacing[2.5]}px; border-radius: ${R.sm}px; font-size: ${T.sm}px; margin-top: ${spacing[1.5]}px; border-bottom: none; }
    .footer { border-top: 1px solid ${C.borderDefault}; padding-top: ${spacing[3.5]}px; font-size: ${T['2xs']}px; color: ${C.textMuted}; }
  </style>
</head>
<body>
  <div class="watermark">${esc(statusText)}</div>
  <div class="wrap">
    <div class="header">
      <div class="header-left">
        ${logoHtml}
        <div>
          <p class="school-name">${esc(schoolName)}</p>
          ${data.school?.settings?.contactInfo ? `<div class="school-contact">${esc(data.school.settings.contactInfo)}</div>` : ''}
        </div>
      </div>
      <div class="header-right">
        <p class="doc-title">INVOICE</p>
        <div class="meta-line"><span class="meta-label">Invoice No:</span> ${esc(data.invoiceNumber)}</div>
        <div class="meta-line"><span class="meta-label">Generated On:</span> ${esc(formatDateIST(data.createdAt || new Date().toISOString(), 'datetime'))}</div>
        ${data.dueDate ? `<div class="meta-line" style="color:${C.danger};"><span class="meta-label" style="color:${C.textSecondary};">Due Date:</span> ${esc(formatDateIST(data.dueDate, 'medium'))}</div>` : ''}
      </div>
    </div>

    <div class="billed">
      <div class="section-title">Billed To</div>
      <div class="grid">
        <div><div class="grid-label">Student Name</div><div class="grid-val">${esc(data.student?.name || 'N/A')}</div></div>
        <div><div class="grid-label">Admission No</div><div class="grid-val">${esc(data.student?.erpId || 'N/A')}</div></div>
        <div><div class="grid-label">Class &amp; Section</div><div class="grid-val">${esc(readClassSection(data.student))}</div></div>
        <div><div class="grid-label">Contact</div><div class="grid-val">${esc(readContact(data.student))}</div></div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Description</th>
          <th class="center">Period</th>
          <th class="right">Amount</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <strong>Tuition Fee</strong>
            ${data.remarks ? `<div style="font-size:${T['2xs']}px;color:${C.textMuted};margin-top:${S.xs}px;">${esc(data.remarks)}</div>` : ''}
          </td>
          <td class="center">${esc(feeMonth)} ${esc(data.year)}</td>
          <td class="right"><strong>${esc(formatINR(balance.totalPaise, { fromPaise: true, decimals: 2 }))}</strong></td>
        </tr>
      </tbody>
    </table>

    <div class="summary">
      <div class="sum-row"><span>Subtotal:</span><span>${esc(formatINR(balance.totalPaise, { fromPaise: true, decimals: 2 }))}</span></div>
      <div class="sum-row sum-paid"><span>Paid Amount:</span><span>-${esc(formatINR(balance.paidPaise, { fromPaise: true, decimals: 2 }))}</span></div>
      <div class="sum-row sum-total"><span>Balance Due:</span><span>${esc(formatINR(balance.duePaise, { fromPaise: true, decimals: 2 }))}</span></div>
    </div>

    <div class="footer">
      <strong>Terms &amp; Conditions:</strong><br/>
      1. Please clear all dues before the due date to avoid late fees.<br/>
      2. This is a computer-generated document and does not require a physical signature.
    </div>
  </div>
</body>
</html>`;
}

export function buildPaymentReceiptHtml(data: FeePaymentItem): string {
  const isSuccess = data.status === 'SUCCESS';
  const statusText = isSuccess ? 'PAYMENT SUCCESSFUL' : String(data.status || 'PENDING').replace(/_/g, ' ');
  const schoolName = data.school?.name || 'School Name';
  const logoHtml = data.school?.settings?.logoUrl
    ? `<img src="${esc(data.school.settings.logoUrl)}" class="logo" />`
    : `<div class="default-logo">${esc(schoolName.charAt(0).toUpperCase())}</div>`;
  const student = data.invoice?.student;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: ${pdfTokens.fonts.sans}, Arial, sans-serif; color: ${C.textPrimary}; padding: ${spacing[9]}px; margin: 0; position: relative; }
    .watermark { position: fixed; top: 42%; left: 8%; transform: rotate(-35deg); font-size: 52px; font-weight: ${W.extrabold}; color: ${isSuccess ? C.watermarkSuccess : C.watermarkNeutral}; z-index: 0; }
    .wrap { position: relative; z-index: 1; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid ${C.borderDefault}; padding-bottom: ${spacing[4.5]}px; margin-bottom: ${S.xl}px; }
    .header-left { display: flex; align-items: flex-start; gap: ${spacing[3.5]}px; }
    .logo { width: ${spacing[14]}px; height: ${spacing[14]}px; object-fit: contain; border-radius: ${R.sm}px; }
    .default-logo { width: ${spacing[14]}px; height: ${spacing[14]}px; border-radius: ${R.sm}px; background: ${C.primarySoft}; color: ${C.primary}; display: flex; align-items: center; justify-content: center; font-size: ${T['2xl']}px; font-weight: ${W.bold}; }
    .school-name { font-size: ${T.lg}px; font-weight: ${W.bold}; margin: 0 0 ${S.xs}px 0; }
    .school-contact { font-size: ${T.xs}px; color: ${C.textMuted}; max-width: 240px; line-height: ${typography.leading.snug}; }
    .header-right { text-align: right; }
    .doc-title { font-size: ${T.xl}px; font-weight: ${W.extrabold}; color: ${C.headingMuted}; letter-spacing: 2px; margin: 0 0 ${S.sm}px 0; }
    .meta-line { font-size: ${T.xs}px; margin-bottom: ${spacing[0.5]}px; }
    .meta-label { font-weight: ${W.bold}; color: ${C.textSecondary}; }
    .status-banner { display: flex; justify-content: space-between; align-items: center; padding: ${S.md}px ${S.lg}px; border-radius: ${radii.md}px; margin-bottom: ${S.xl}px; background: ${isSuccess ? C.successBg : C.warningBg}; border: 1px solid ${isSuccess ? C.successBorder : C.warningBorder}; }
    .status-text { font-size: ${T.heroLabel}px; font-weight: ${W.bold}; color: ${isSuccess ? C.successDark : C.warningDark}; }
    .status-amount { font-size: ${T.base}px; font-weight: ${W.extrabold}; }
    .details-grid { display: grid; grid-template-columns: 1fr 1fr; gap: ${S.xl}px; border-bottom: 1px solid ${C.borderSubtle}; padding-bottom: ${spacing[4.5]}px; margin-bottom: ${spacing[4.5]}px; }
    .col-title { font-size: ${T['2xs']}px; font-weight: ${W.bold}; color: ${C.textSubtle}; text-transform: uppercase; margin-bottom: ${S.sm}px; }
    .detail-row { font-size: ${T.xs}px; margin-bottom: ${spacing[1.5]}px; }
    .detail-label { color: ${C.textMuted}; font-weight: ${W.bold}; display: inline-block; width: ${spacing[24]}px; }
    .amount-box { background: ${C.surfaceMuted}; border: 1px solid ${C.borderDefault}; border-radius: ${radii.md}px; padding: ${spacing[4.5]}px; margin-bottom: ${spacing[5]}px; }
    .amount-row { display: flex; justify-content: space-between; align-items: center; font-weight: ${W.bold}; }
    .footer { border-top: 1px solid ${C.borderDefault}; padding-top: ${spacing[3.5]}px; font-size: ${T['2xs']}px; color: ${C.textMuted}; }
  </style>
</head>
<body>
  <div class="watermark">${esc(statusText)}</div>
  <div class="wrap">
    <div class="header">
      <div class="header-left">
        ${logoHtml}
        <div>
          <p class="school-name">${esc(schoolName)}</p>
          ${data.school?.settings?.contactInfo ? `<div class="school-contact">${esc(data.school.settings.contactInfo)}</div>` : ''}
        </div>
      </div>
      <div class="header-right">
        <p class="doc-title">PAYMENT RECEIPT</p>
        <div class="meta-line"><span class="meta-label">Receipt No:</span> ${esc(data.receiptNumber || data.id)}</div>
        <div class="meta-line"><span class="meta-label">Paid On:</span> ${esc(formatDateIST(data.paidAt || data.createdAt || new Date().toISOString(), 'datetime'))}</div>
        <div class="meta-line"><span class="meta-label">Invoice Ref:</span> ${esc(data.invoice?.invoiceNumber || 'N/A')}</div>
      </div>
    </div>

    <div class="status-banner">
      <span class="status-text">${esc(statusText)}</span>
      <span class="status-amount">${esc(formatINR(data.amount, { fromPaise: true, decimals: 2 }))}</span>
    </div>

    <div class="details-grid">
      <div>
        <div class="col-title">Received From</div>
        <div class="detail-row"><span class="detail-label">Student Name:</span> <strong>${esc(student?.name || 'N/A')}</strong></div>
        <div class="detail-row"><span class="detail-label">Admission No:</span> <strong>${esc(student?.erpId || 'N/A')}</strong></div>
        <div class="detail-row"><span class="detail-label">Class/Sec:</span> <strong>${esc(readClassSection(student))}</strong></div>
      </div>
      <div>
        <div class="col-title">Payment Details</div>
        <div class="detail-row"><span class="detail-label">Payment Mode:</span> <strong>${esc(data.paymentMode || 'N/A')}</strong></div>
        ${(data.referenceNo || data.utr) ? `<div class="detail-row"><span class="detail-label">Transaction Ref:</span> <strong>${esc(data.referenceNo || data.utr)}</strong></div>` : ''}
        <div class="detail-row"><span class="detail-label">Fee Category:</span> <strong>Tuition Fee</strong></div>
      </div>
    </div>

    <div class="amount-box">
      <div class="amount-row">
        <span style="font-size:${T.heroLabel}px;color:${C.textSecondary};">Amount Received</span>
        <span style="font-size:${T.lg}px;">${esc(formatINR(data.amount, { fromPaise: true, decimals: 2 }))}</span>
      </div>
      ${data.remarks ? `<div style="margin-top:${S.md}px;padding-top:${S.md}px;border-top:1px solid ${C.borderDefault};font-size:${T.xs}px;color:${C.textBody};"><strong>Remarks:</strong> ${esc(data.remarks)}</div>` : ''}
    </div>

    <div class="footer">
      <strong>Thank you for your payment!</strong><br/>
      This receipt is electronically generated and is valid subject to realization of the online transfer / cheque / draft.
    </div>
  </div>
</body>
</html>`;
}
