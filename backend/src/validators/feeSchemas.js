import { z } from 'zod';
import { reqMsg } from './zodHelpers.js';

const INT4_MAX = 2147483647;
const MAX_AMOUNT_RUPEES = Math.floor(INT4_MAX / 100);

const positiveAmountSchema = z.union([z.number(), z.string()])
  .transform((val) => {
    if (typeof val === 'string' && val.trim() === '') return NaN;
    return Number(val);
  })
  .refine(
    (num) =>
      Number.isFinite(num) &&
      num >= 0.01 &&
      Math.abs(num * 100 - Math.round(num * 100)) < 1e-6 &&
      Math.round(num * 100) >= 1 &&
      Math.round(num * 100) <= INT4_MAX,
    { message: `Amount must be a finite number (max 2 decimal places) between 0.01 and ${MAX_AMOUNT_RUPEES}` }
  );

const monthSchema = z.union([z.number(), z.string()])
  .transform((val) => Number(val))
  .refine((num) => Number.isInteger(num) && num >= 1 && num <= 12, {
    message: 'Month must be between 1 and 12',
  });

const yearSchema = z.union([z.number(), z.string()])
  .transform((val) => Number(val))
  .refine((num) => Number.isInteger(num) && num >= 2000 && num <= 2100, {
    message: 'Year must be between 2000 and 2100',
  });

const isValidCalendarDateString = (val) => {
  const trimmed = val.trim();
  if (trimmed === '') return true;
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const y = Number(dateOnlyMatch[1]);
    const m = Number(dateOnlyMatch[2]);
    const d = Number(dateOnlyMatch[3]);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }
  const parsed = new Date(trimmed);
  return !isNaN(parsed.getTime());
};

const dueDateSchema = z.string()
  .transform((val) => val.trim() === '' ? null : val.trim())
  .refine((val) => val === null || isValidCalendarDateString(val), {
    message: 'Invalid due date',
  })
  .optional()
  .nullable();

const createInvoiceSchema = z.object({
  studentId: z.string(reqMsg('Student ID is required')).uuid('Invalid student ID format'),
  amount: positiveAmountSchema,
  month: monthSchema,
  year: yearSchema,
  dueDate: dueDateSchema,
  remarks: z.string().optional().nullable(),
});

const updateInvoiceSchema = z.object({
  amount: positiveAmountSchema,
  month: monthSchema,
  year: yearSchema,
  dueDate: dueDateSchema,
  remarks: z.string().optional().nullable(),
});

const recordPaymentSchema = z.object({
  invoiceId: z.string(reqMsg('Invoice ID is required')).uuid('Invalid invoice ID format'),
  amount: positiveAmountSchema,
  paymentMode: z.string().optional().nullable(),
  referenceNo: z.string().optional().nullable(),
  remarks: z.string().optional().nullable(),
});

const optionalUpiUtrSchema = z.union([
  z.string()
    .trim()
    .min(6, 'UTR number must be at least 6 characters')
    .max(64, 'UTR number cannot exceed 64 characters')
    .regex(/^[A-Za-z0-9-]+$/, 'UTR number must contain only letters, digits, or hyphens'),
  z.literal(''),
  z.null(),
]).optional();

const updatePaymentSchema = z.object({
  amount: positiveAmountSchema,
  paymentMode: z.string().optional().nullable(),
  referenceNo: z.string().optional().nullable(),
  utr: optionalUpiUtrSchema,
  remarks: z.string().optional().nullable(),
});

const submitUpiPaymentSchema = z.object({
  utr: z.string(reqMsg('UTR number is required'))
    .trim()
    .min(6, 'UTR number must be at least 6 characters')
    .max(64, 'UTR number cannot exceed 64 characters')
    .regex(/^[A-Za-z0-9-]+$/, 'UTR number must contain only letters, digits, or hyphens'),
});

const verifyPaymentSchema = z.object({
  action: z.enum(['approve', 'reject'], reqMsg('Action is required', 'Action must be approve or reject')),
});

export {
  createInvoiceSchema,
  updateInvoiceSchema,
  recordPaymentSchema,
  updatePaymentSchema,
  submitUpiPaymentSchema,
  verifyPaymentSchema,
};
