CREATE TYPE "SubscriptionStatus" AS ENUM ('active', 'pending', 'expired', 'cancelled', 'suspended');
CREATE TYPE "UpgradeRequestStatus" AS ENUM ('pending', 'approved', 'rejected', 'cancelled');
CREATE TYPE "UsageStatus" AS ENUM ('reserved', 'committed', 'released');

CREATE TABLE "plans" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(40) NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "monthly_analysis_quota" INTEGER,
  "features" JSONB NOT NULL DEFAULT '[]',
  "is_requestable" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "plans_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "plans_code_key" ON "plans"("code");

CREATE TABLE "subscriptions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "plan_id" UUID NOT NULL,
  "status" "SubscriptionStatus" NOT NULL DEFAULT 'active',
  "starts_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "subscriptions_user_id_status_idx" ON "subscriptions"("user_id", "status");
CREATE UNIQUE INDEX "subscriptions_one_active_per_user" ON "subscriptions"("user_id") WHERE "status" = 'active';

CREATE TABLE "usage_records" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "kind" VARCHAR(40) NOT NULL,
  "status" "UsageStatus" NOT NULL DEFAULT 'reserved',
  "period_start" TIMESTAMPTZ(6) NOT NULL,
  "ref_id" VARCHAR(100),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "settled_at" TIMESTAMPTZ(6),
  CONSTRAINT "usage_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "usage_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "usage_records_user_id_kind_period_start_idx" ON "usage_records"("user_id", "kind", "period_start");

CREATE TABLE "upgrade_requests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "requested_plan_id" UUID NOT NULL,
  "message" VARCHAR(500),
  "status" "UpgradeRequestStatus" NOT NULL DEFAULT 'pending',
  "decided_by_id" UUID,
  "decided_at" TIMESTAMPTZ(6),
  "decision_note" VARCHAR(500),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "upgrade_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "upgrade_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "upgrade_requests_requested_plan_id_fkey" FOREIGN KEY ("requested_plan_id") REFERENCES "plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "upgrade_requests_status_created_at_idx" ON "upgrade_requests"("status", "created_at");
CREATE INDEX "upgrade_requests_user_id_idx" ON "upgrade_requests"("user_id");
CREATE UNIQUE INDEX "upgrade_requests_one_pending_per_user" ON "upgrade_requests"("user_id") WHERE "status" = 'pending';

CREATE TABLE "subscription_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "subscription_id" UUID,
  "type" VARCHAR(60) NOT NULL,
  "actor_id" UUID,
  "data" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "subscription_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "subscription_events_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "subscription_events_user_id_created_at_idx" ON "subscription_events"("user_id", "created_at");

INSERT INTO "plans" ("code", "name", "monthly_analysis_quota", "features", "is_requestable", "sort_order") VALUES
  ('free', 'Free', 5, '["analyses_limited","map_and_scores","compare_three"]', false, 1),
  ('business', 'Business', 100, '["analyses_larger","favorites_notes","reports_pdf_csv","priority_help"]', true, 2),
  ('enterprise', 'Enterprise', NULL, '["custom_quota","contact_us"]', true, 3);

INSERT INTO "subscriptions" ("user_id", "plan_id", "status")
SELECT u."id", p."id", 'active' FROM "users" u CROSS JOIN "plans" p WHERE p."code" = 'free';
