UPDATE "upgrade_requests" SET "status" = 'activated' WHERE "status" = 'approved';

DROP INDEX "upgrade_requests_one_pending_per_user";

CREATE UNIQUE INDEX "upgrade_requests_one_open_per_user" ON "upgrade_requests"("user_id")
  WHERE "status" IN ('pending', 'under_review', 'awaiting_payment', 'approved');

ALTER TABLE "plans" ADD CONSTRAINT "plans_prices_non_negative"
  CHECK (("monthly_price" IS NULL OR "monthly_price" >= 0) AND ("yearly_price" IS NULL OR "yearly_price" >= 0));
ALTER TABLE "plans" ADD CONSTRAINT "plans_price_needs_currency"
  CHECK (("monthly_price" IS NULL AND "yearly_price" IS NULL) OR "currency" IS NOT NULL);
ALTER TABLE "payment_records" ADD CONSTRAINT "payment_records_amount_positive" CHECK ("amount" > 0);
