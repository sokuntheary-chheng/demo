ALTER TABLE "user_preferences" ADD COLUMN "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Phnom_Penh';
ALTER TABLE "user_preferences" ADD COLUMN "date_format" VARCHAR(8) NOT NULL DEFAULT 'dmy';
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_date_format_valid" CHECK ("date_format" IN ('dmy', 'mdy', 'ymd'));

CREATE TABLE "security_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "type" VARCHAR(40) NOT NULL,
    "ip" VARCHAR(64),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "security_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "security_events_user_id_created_at_idx" ON "security_events"("user_id", "created_at");

ALTER TABLE "security_events" ADD CONSTRAINT "security_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
