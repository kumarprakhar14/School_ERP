-- Enforce at most one SUCCESS transaction per PaymentOrder (prevents concurrent duplicate activations)
CREATE UNIQUE INDEX IF NOT EXISTS "PaymentTransaction_paymentOrderId_success_key"
  ON "PaymentTransaction" ("paymentOrderId")
  WHERE "status" = 'SUCCESS';
