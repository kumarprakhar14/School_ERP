-- CreateEnum
CREATE TYPE "NotificationOutboxStatus" AS ENUM ('PENDING', 'CLAIMED', 'PUBLISHED', 'FAILED', 'PERMANENTLY_FAILED');

-- CreateEnum
CREATE TYPE "DeliveryChannel" AS ENUM ('in_app', 'email', 'whatsapp');

-- CreateTable
CREATE TABLE "NotificationConfig" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "channelInAppEnabled" BOOLEAN NOT NULL DEFAULT true,
    "channelEmailEnabled" BOOLEAN NOT NULL DEFAULT true,
    "channelWhatsappEnabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NotificationConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationOutbox" (
    "id" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "gate" TEXT NOT NULL,
    "preferenceCategory" TEXT NOT NULL,
    "schoolId" TEXT,
    "payload" JSONB NOT NULL,
    "status" "NotificationOutboxStatus" NOT NULL DEFAULT 'PENDING',
    "claimedAt" TIMESTAMP(3),
    "claimedBy" TEXT,
    "leaseExpiresAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "nextAttemptAt" TIMESTAMP(3),
    "backoffAttempts" INTEGER NOT NULL DEFAULT 0,
    "maxBackoffAttempts" INTEGER NOT NULL DEFAULT 5,
    "lastError" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NotificationOutbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationDelivery" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "gate" TEXT NOT NULL,
    "preferenceCategory" TEXT NOT NULL,
    "recipientUserId" TEXT NOT NULL,
    "recipientSchoolId" TEXT,
    "channel" "DeliveryChannel" NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "providerStatus" TEXT,
    "providerMessageId" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "lastError" TEXT,
    "sentAt" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NotificationDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationDeliveryAttempt" (
    "id" TEXT NOT NULL,
    "deliveryId" TEXT NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "providerMessageId" TEXT,
    "providerStatus" TEXT,
    "error" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationDeliveryAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NotificationConfig_schoolId_key" ON "NotificationConfig"("schoolId");

-- CreateIndex
CREATE INDEX "NotificationConfig_schoolId_idx" ON "NotificationConfig"("schoolId");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationOutbox_idempotencyKey_key" ON "NotificationOutbox"("idempotencyKey");

-- CreateIndex
CREATE INDEX "NotificationOutbox_idempotencyKey_idx" ON "NotificationOutbox"("idempotencyKey");

-- CreateIndex
CREATE INDEX "NotificationOutbox_status_createdAt_idx" ON "NotificationOutbox"("status", "createdAt");

-- CreateIndex
CREATE INDEX "NotificationOutbox_publishedAt_idx" ON "NotificationOutbox"("publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationDelivery_eventId_recipientUserId_channel_key" ON "NotificationDelivery"("eventId", "recipientUserId", "channel");

-- CreateIndex
CREATE INDEX "NotificationDelivery_recipientUserId_channel_idx" ON "NotificationDelivery"("recipientUserId", "channel");

-- CreateIndex
CREATE INDEX "NotificationDelivery_status_createdAt_idx" ON "NotificationDelivery"("status", "createdAt");

-- CreateIndex
CREATE INDEX "NotificationDelivery_eventId_idx" ON "NotificationDelivery"("eventId");

-- CreateIndex
CREATE INDEX "NotificationDelivery_providerMessageId_idx" ON "NotificationDelivery"("providerMessageId");

-- CreateIndex
CREATE INDEX "NotificationDeliveryAttempt_deliveryId_attemptNumber_idx" ON "NotificationDeliveryAttempt"("deliveryId", "attemptNumber");

-- AddForeignKey
ALTER TABLE "NotificationConfig" ADD CONSTRAINT "NotificationConfig_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable: dedicated email column on User (notification email delivery;
-- nullable, no uniqueness — login identity remains erpId/schoolId)
ALTER TABLE "User" ADD COLUMN "email" TEXT;
