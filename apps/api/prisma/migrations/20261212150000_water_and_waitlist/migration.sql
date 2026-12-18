CREATE TABLE "water_bodies" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "dataset_version_id" UUID NOT NULL,
  "source_element_type" "ElementType" NOT NULL,
  "source_element_id" BIGINT NOT NULL,
  "name" VARCHAR(255),
  "water_type" VARCHAR(100),
  "geometry" geometry(MultiPolygon, 4326) NOT NULL,
  "source_tags" JSONB NOT NULL DEFAULT '{}',
  "imported_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "water_bodies_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "water_bodies_dataset_version_id_fkey" FOREIGN KEY ("dataset_version_id") REFERENCES "dataset_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "uq_water_source_identity" ON "water_bodies"("dataset_version_id", "source_element_type", "source_element_id");
CREATE INDEX "water_bodies_dataset_version_id_idx" ON "water_bodies"("dataset_version_id");
CREATE INDEX "water_bodies_geometry_idx" ON "water_bodies" USING GIST ("geometry");

CREATE TABLE "waitlist_requests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "city_code" VARCHAR(40) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "waitlist_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "waitlist_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "waitlist_requests_user_id_city_code_key" ON "waitlist_requests"("user_id", "city_code");
