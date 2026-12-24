/**
 * Acquires a PostgreSQL row-level exclusive lock (FOR UPDATE) on the target FeeInvoice
 * inside an active Prisma transaction. Serializes concurrent payment submissions,
 * approvals, manual payments, invoice edits, and deletions on the same invoice.
 */
export const lockInvoiceForUpdate = async (tx, invoiceId, schoolId) => {
  if (typeof tx?.$queryRaw !== 'function') {
    return;
  }
  await tx.$queryRaw`SELECT id FROM "FeeInvoice" WHERE id = ${invoiceId} AND "schoolId" = ${schoolId} FOR UPDATE`;
};
