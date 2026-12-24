import type { FeeInvoiceItem, FeePaymentItem } from '../types/domain';

export interface InvoiceBalance {
  totalPaise: number;
  paidPaise: number;
  duePaise: number;
  isFullyPaid: boolean;
}

/**
 * Calculates invoice balance in integer paise, counting only SUCCESS payments.
 */
export function calculateInvoiceBalance(
  invoice: Pick<FeeInvoiceItem, 'totalAmount' | 'paidAmount' | 'payments'>
): InvoiceBalance {
  const totalPaise = Math.max(0, Math.round(invoice.totalAmount || 0));

  let paidPaise: number;
  if (Array.isArray(invoice.payments)) {
    paidPaise = invoice.payments.reduce((sum, p: FeePaymentItem) => {
      if (p.status !== 'SUCCESS') return sum;
      return sum + Math.max(0, Math.round(p.amount || 0));
    }, 0);
  } else {
    paidPaise = Math.max(0, Math.round(invoice.paidAmount ?? 0));
  }

  const duePaise = Math.max(0, totalPaise - paidPaise);
  return {
    totalPaise,
    paidPaise,
    duePaise,
    isFullyPaid: duePaise === 0,
  };
}
