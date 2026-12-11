import {
  calculateInvoiceBalance,
  formatDateIST,
  formatINR,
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
    body { font-family: Helvetica, Arial, sans-serif; color: #111827; padding: 36px; margin: 0; position: relative; }
    .watermark { position: fixed; top: 42%; left: 16%; transform: rotate(-35deg); font-size: 64px; font-weight: 800; color: rgba(0,0,0,0.05); z-index: 0; }
    .wrap { position: relative; z-index: 1; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e5e7eb; padding-bottom: 18px; margin-bottom: 20px; }
    .header-left { display: flex; align-items: flex-start; gap: 14px; }
    .logo { width: 56px; height: 56px; object-fit: contain; border-radius: 6px; }
    .default-logo { width: 56px; height: 56px; border-radius: 6px; background: #dbeafe; color: #2563eb; display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: 700; }
    .school-name { font-size: 18px; font-weight: 700; margin: 0 0 4px 0; }
    .school-contact { font-size: 11px; color: #6b7280; max-width: 240px; line-height: 1.4; }
    .header-right { text-align: right; }
    .doc-title { font-size: 24px; font-weight: 800; color: #cbd5e1; letter-spacing: 2px; margin: 0 0 8px 0; }
    .meta-line { font-size: 11px; margin-bottom: 3px; }
    .meta-label { font-weight: 700; color: #4b5563; }
    .billed { background: #f9fafb; border: 1px solid #f3f4f6; border-radius: 8px; padding: 14px; margin-bottom: 20px; }
    .section-title { font-size: 10px; font-weight: 700; color: #9ca3af; text-transform: uppercase; border-bottom: 1px solid #e5e7eb; padding-bottom: 6px; margin-bottom: 10px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .grid-label { font-size: 10px; color: #6b7280; margin-bottom: 2px; }
    .grid-val { font-size: 12px; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
    th { background: #f9fafb; border-top: 1px solid #e5e7eb; border-bottom: 1px solid #e5e7eb; padding: 10px; font-size: 11px; color: #4b5563; text-align: left; }
    td { padding: 12px 10px; border-bottom: 1px solid #f3f4f6; font-size: 12px; }
    .right { text-align: right; }
    .center { text-align: center; }
    .summary { width: 52%; margin-left: auto; margin-bottom: 26px; }
    .sum-row { display: flex; justify-content: space-between; padding: 7px 0; border-bottom: 1px solid #f3f4f6; font-size: 12px; font-weight: 700; }
    .sum-paid { color: #059669; }
    .sum-total { background: #f9fafb; padding: 10px; border-radius: 6px; font-size: 14px; margin-top: 6px; border-bottom: none; }
    .footer { border-top: 1px solid #e5e7eb; padding-top: 14px; font-size: 10px; color: #6b7280; }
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
        ${data.dueDate ? `<div class="meta-line" style="color:#dc2626;"><span class="meta-label" style="color:#4b5563;">Due Date:</span> ${esc(formatDateIST(data.dueDate, 'medium'))}</div>` : ''}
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
            ${data.remarks ? `<div style="font-size:10px;color:#6b7280;margin-top:4px;">${esc(data.remarks)}</div>` : ''}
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
    body { font-family: Helvetica, Arial, sans-serif; color: #111827; padding: 36px; margin: 0; position: relative; }
    .watermark { position: fixed; top: 42%; left: 8%; transform: rotate(-35deg); font-size: 52px; font-weight: 800; color: ${isSuccess ? 'rgba(16,185,129,0.06)' : 'rgba(0,0,0,0.05)'}; z-index: 0; }
    .wrap { position: relative; z-index: 1; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e5e7eb; padding-bottom: 18px; margin-bottom: 20px; }
    .header-left { display: flex; align-items: flex-start; gap: 14px; }
    .logo { width: 56px; height: 56px; object-fit: contain; border-radius: 6px; }
    .default-logo { width: 56px; height: 56px; border-radius: 6px; background: #dbeafe; color: #2563eb; display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: 700; }
    .school-name { font-size: 18px; font-weight: 700; margin: 0 0 4px 0; }
    .school-contact { font-size: 11px; color: #6b7280; max-width: 240px; line-height: 1.4; }
    .header-right { text-align: right; }
    .doc-title { font-size: 20px; font-weight: 800; color: #cbd5e1; letter-spacing: 2px; margin: 0 0 8px 0; }
    .meta-line { font-size: 11px; margin-bottom: 3px; }
    .meta-label { font-weight: 700; color: #4b5563; }
    .status-banner { display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; border-radius: 8px; margin-bottom: 20px; background: ${isSuccess ? '#ecfdf5' : '#fffbeb'}; border: 1px solid ${isSuccess ? '#d1fae5' : '#fef3c7'}; }
    .status-text { font-size: 13px; font-weight: 700; color: ${isSuccess ? '#047857' : '#b45309'}; }
    .status-amount { font-size: 16px; font-weight: 800; }
    .details-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; border-bottom: 1px solid #f3f4f6; padding-bottom: 18px; margin-bottom: 18px; }
    .col-title { font-size: 10px; font-weight: 700; color: #9ca3af; text-transform: uppercase; margin-bottom: 8px; }
    .detail-row { font-size: 11px; margin-bottom: 6px; }
    .detail-label { color: #6b7280; font-weight: 700; display: inline-block; width: 96px; }
    .amount-box { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 18px; margin-bottom: 22px; }
    .amount-row { display: flex; justify-content: space-between; align-items: center; font-weight: 700; }
    .footer { border-top: 1px solid #e5e7eb; padding-top: 14px; font-size: 10px; color: #6b7280; }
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
        <span style="font-size:13px;color:#4b5563;">Amount Received</span>
        <span style="font-size:18px;">${esc(formatINR(data.amount, { fromPaise: true, decimals: 2 }))}</span>
      </div>
      ${data.remarks ? `<div style="margin-top:12px;padding-top:12px;border-top:1px solid #e5e7eb;font-size:11px;color:#374151;"><strong>Remarks:</strong> ${esc(data.remarks)}</div>` : ''}
    </div>

    <div class="footer">
      <strong>Thank you for your payment!</strong><br/>
      This receipt is electronically generated and is valid subject to realization of the online transfer / cheque / draft.
    </div>
  </div>
</body>
</html>`;
}
