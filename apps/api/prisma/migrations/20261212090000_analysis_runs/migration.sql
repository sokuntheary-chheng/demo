CREATE TYPE "RunStatus" AS ENUM ('draft', 'queued', 'running', 'done', 'failed', 'archived');

CREATE TABLE "analysis_runs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "business_profile_id" UUID NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "status" "RunStatus" NOT NULL DEFAULT 'draft',
  "step" INTEGER NOT NULL DEFAULT 1,
  "inputs" JSONB NOT NULL DEFAULT '{}',
  "best_score" DOUBLE PRECISION,
  "error_message" VARCHAR(500),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMPTZ(6),
  "deleted_at" TIMESTAMPTZ(6),
  CONSTRAINT "analysis_runs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "analysis_runs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "analysis_runs_business_profile_id_fkey" FOREIGN KEY ("business_profile_id") REFERENCES "business_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "analysis_runs_step_check" CHECK ("step" BETWEEN 1 AND 6)
);
CREATE INDEX "analysis_runs_user_id_status_updated_at_idx" ON "analysis_runs"("user_id", "status", "updated_at");
