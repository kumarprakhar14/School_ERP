-- Enforce UTR uniqueness per school among non-rejected payments (prevents concurrent duplicate UTR submissions)
CREATE UNIQUE INDEX IF NOT EXISTS "Payment_schoolId_utr_active_key"
  ON "Payment" ("schoolId", "utr")
  WHERE "utr" IS NOT NULL AND "status" <> 'REJECTED';
