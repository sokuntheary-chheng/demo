ALTER TABLE "analysis_runs" ADD COLUMN "purged_at" TIMESTAMPTZ(6);

-- Analyses deleted before the Trash existed stay gone for their owners.
UPDATE "analysis_runs" SET "purged_at" = "deleted_at" WHERE "deleted_at" IS NOT NULL;
