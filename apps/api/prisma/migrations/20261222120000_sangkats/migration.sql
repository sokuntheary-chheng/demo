CREATE TABLE "sangkats" (
  "pcode" VARCHAR(20) NOT NULL,
  "khan_code" VARCHAR(50) NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "name_km" VARCHAR(150),
  "nis_code" VARCHAR(10),
  "boundary" geometry(MultiPolygon, 4326) NOT NULL,
  "area_km2" DECIMAL(10,3) NOT NULL,
  "population" INTEGER NOT NULL,
  "population_year" INTEGER NOT NULL,
  "mapped_places" INTEGER NOT NULL,
  "data_coverage" VARCHAR(10) NOT NULL,
  "dataset_version_id" UUID NOT NULL,
  "imported_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sangkats_pkey" PRIMARY KEY ("pcode"),
  CONSTRAINT "sangkats_dataset_version_id_fkey" FOREIGN KEY ("dataset_version_id") REFERENCES "dataset_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ck_sangkats_name_present" CHECK (length("name") > 0),
  CONSTRAINT "ck_sangkats_coverage" CHECK ("data_coverage" IN ('High', 'Medium', 'Low')),
  CONSTRAINT "ck_sangkats_counts" CHECK ("population" >= 0 AND "mapped_places" >= 0)
);

CREATE INDEX "sangkats_boundary_idx" ON "sangkats" USING GIST ("boundary");
CREATE INDEX "sangkats_khan_code_idx" ON "sangkats"("khan_code");
CREATE INDEX "sangkats_dataset_version_id_idx" ON "sangkats"("dataset_version_id");
