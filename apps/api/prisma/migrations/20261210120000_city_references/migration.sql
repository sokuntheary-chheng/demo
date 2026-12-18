-- CreateTable
CREATE TABLE "city_references" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key" TEXT NOT NULL,
    "model_version" VARCHAR(50) NOT NULL,
    "metric" VARCHAR(40) NOT NULL,
    "subcategories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "radius_m" INTEGER NOT NULL,
    "dataset_versions" JSONB NOT NULL DEFAULT '{}',
    "sample_size" INTEGER NOT NULL,
    "p10" DOUBLE PRECISION NOT NULL,
    "p50" DOUBLE PRECISION NOT NULL,
    "p75" DOUBLE PRECISION NOT NULL,
    "p90" DOUBLE PRECISION NOT NULL,
    "p98" DOUBLE PRECISION NOT NULL,
    "n" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "city_references_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "city_references_key_key" ON "city_references"("key");

-- CreateIndex
CREATE INDEX "city_references_radius_m_idx" ON "city_references"("radius_m");
