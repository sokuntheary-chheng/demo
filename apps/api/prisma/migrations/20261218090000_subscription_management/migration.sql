-- CreateEnum
CREATE TYPE "UpgradeRequestType" AS ENUM ('upgrade', 'downgrade', 'renewal', 'enterprise_quote');

-- CreateEnum
CREATE TYPE "BillingPeriod" AS ENUM ('monthly', 'yearly');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('not_applicable', 'awaiting_verification', 'paid', 'failed');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "UpgradeRequestStatus" ADD VALUE 'under_review';
ALTER TYPE "UpgradeRequestStatus" ADD VALUE 'awaiting_payment';
ALTER TYPE "UpgradeRequestStatus" ADD VALUE 'activated';

-- AlterTable
ALTER TABLE "plans" ADD COLUMN     "currency" VARCHAR(3),
ADD COLUMN     "custom_pricing" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "description" VARCHAR(300),
ADD COLUMN     "grace_days" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "max_compare_sites" INTEGER,
ADD COLUMN     "monthly_price" DECIMAL(12,2),
ADD COLUMN     "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "yearly_price" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "subscriptions" ADD COLUMN     "activated_at" TIMESTAMPTZ(6),
ADD COLUMN     "activated_by_id" UUID,
ADD COLUMN     "agreed_price" DECIMAL(12,2),
ADD COLUMN     "billing_period" "BillingPeriod",
ADD COLUMN     "cancel_at_period_end" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "currency" VARCHAR(3),
ADD COLUMN     "grace_days" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "payment_status" "PaymentStatus" NOT NULL DEFAULT 'not_applicable',
ADD COLUMN     "request_id" UUID;

-- AlterTable
ALTER TABLE "upgrade_requests" ADD COLUMN     "agreed_price" DECIMAL(12,2),
ADD COLUMN     "assigned_to_id" UUID,
ADD COLUMN     "billing_period" "BillingPeriod",
ADD COLUMN     "currency" VARCHAR(3),
ADD COLUMN     "expected_usage" INTEGER,
ADD COLUMN     "internal_note" VARCHAR(1000),
ADD COLUMN     "organization" VARCHAR(150),
ADD COLUMN     "requirements" VARCHAR(1000),
ADD COLUMN     "type" "UpgradeRequestType" NOT NULL DEFAULT 'upgrade',
ADD COLUMN     "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "user_count" INTEGER;

-- CreateTable
CREATE TABLE "payment_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "subscription_id" UUID,
    "request_id" UUID,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'awaiting_verification',
    "method" VARCHAR(40) NOT NULL,
    "reference" VARCHAR(100),
    "paid_at" TIMESTAMPTZ(6),
    "recorded_by_id" UUID NOT NULL,
    "verified_by_id" UUID,
    "verified_at" TIMESTAMPTZ(6),
    "note" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payment_records_user_id_created_at_idx" ON "payment_records"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "payment_records_request_id_idx" ON "payment_records"("request_id");

-- AddForeignKey
ALTER TABLE "payment_records" ADD CONSTRAINT "payment_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_records" ADD CONSTRAINT "payment_records_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_records" ADD CONSTRAINT "payment_records_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "upgrade_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Plan features describe only what each plan really does. Favorites and reports are open to every plan; only sharing
-- reports is plan-gated. The comparison size comes from plans.max_compare_sites, so it is no longer a feature line.
UPDATE "plans" SET "features" = '["analyses_limited","map_and_scores","favorites_reports"]' WHERE "code" = 'free';
UPDATE "plans" SET "features" = '["analyses_larger","report_sharing","priority_help"]' WHERE "code" = 'business';
