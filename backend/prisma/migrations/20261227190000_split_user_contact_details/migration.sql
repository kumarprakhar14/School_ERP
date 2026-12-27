-- Split free-form User.contactDetails into dedicated nullable columns.
-- Demo data only: existing contactDetails values are intentionally dropped.
-- email was added by 20261227180000_add_notification_engine (null for all rows).
-- AlterTable
ALTER TABLE "User" DROP COLUMN "contactDetails";

-- AlterTable
ALTER TABLE "User" ADD COLUMN "phoneNo" TEXT;
