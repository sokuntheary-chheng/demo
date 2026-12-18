ALTER TYPE "RunStatus" ADD VALUE IF NOT EXISTS 'cancelled';

ALTER TABLE "analysis_runs"
  ADD COLUMN "stage" VARCHAR(30),
  ADD COLUMN "progress" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "started_at" TIMESTAMPTZ(6),
  ADD COLUMN "heartbeat_at" TIMESTAMPTZ(6),
  ADD COLUMN "cancel_requested" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "usage_record_id" UUID,
  ADD COLUMN "discovery_search_id" UUID,
  ADD COLUMN "summary" JSONB NOT NULL DEFAULT '{}';
CREATE INDEX "analysis_runs_status_created_at_idx" ON "analysis_runs"("status", "created_at");

ALTER TABLE "location_analyses"
  ADD COLUMN "analysis_run_id" UUID,
  ADD COLUMN "rank" INTEGER,
  ADD CONSTRAINT "location_analyses_analysis_run_id_fkey" FOREIGN KEY ("analysis_run_id") REFERENCES "analysis_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "location_analyses_analysis_run_id_idx" ON "location_analyses"("analysis_run_id");

CREATE TABLE "run_cells" (
  "run_id" UUID NOT NULL,
  "cell_index" INTEGER NOT NULL,
  "lng" DOUBLE PRECISION NOT NULL,
  "lat" DOUBLE PRECISION NOT NULL,
  "population" DOUBLE PRECISION,
  "target" DOUBLE PRECISION,
  "competition" DOUBLE PRECISION,
  "accessibility" DOUBLE PRECISION,
  "facilities" DOUBLE PRECISION,
  "score" DOUBLE PRECISION,
  CONSTRAINT "run_cells_pkey" PRIMARY KEY ("run_id", "cell_index"),
  CONSTRAINT "run_cells_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "analysis_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "notifications" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "type" VARCHAR(40) NOT NULL,
  "run_id" UUID,
  "data" JSONB NOT NULL DEFAULT '{}',
  "dedupe_key" VARCHAR(100),
  "read_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "notifications_user_id_dedupe_key_key" ON "notifications"("user_id", "dedupe_key");
CREATE INDEX "notifications_user_id_read_at_created_at_idx" ON "notifications"("user_id", "read_at", "created_at");
