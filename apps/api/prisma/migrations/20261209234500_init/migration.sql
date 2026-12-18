-- PostGIS must exist before any geometry or geography column is created.
CREATE EXTENSION IF NOT EXISTS postgis;

-- CreateEnum
CREATE TYPE "DataMode" AS ENUM ('live', 'cached', 'bundled', 'synthetic');

-- CreateEnum
CREATE TYPE "AreaType" AS ENUM ('country', 'city', 'district', 'commune', 'quarter');

-- CreateEnum
CREATE TYPE "ElementType" AS ENUM ('node', 'way', 'relation', 'synthetic');

-- CreateEnum
CREATE TYPE "ImportJobStatus" AS ENUM ('pending', 'running', 'completed', 'failed', 'cancelled');

-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('active', 'archived', 'completed');

-- CreateEnum
CREATE TYPE "SearchStatus" AS ENUM ('pending', 'processing', 'completed', 'failed', 'cancelled');

-- CreateEnum
CREATE TYPE "GenerationMethod" AS ENUM ('curated_demo', 'grid', 'manual', 'imported');

-- CreateEnum
CREATE TYPE "AnalysisStatus" AS ENUM ('pending', 'processing', 'completed', 'failed');

-- CreateEnum
CREATE TYPE "Confidence" AS ENUM ('high', 'medium', 'low');

-- CreateEnum
CREATE TYPE "FactorCode" AS ENUM ('population', 'target', 'competition', 'accessibility', 'facilities');

-- CreateEnum
CREATE TYPE "FactorDataStatus" AS ENUM ('available', 'partial', 'missing', 'not_applicable', 'estimated');

-- CreateEnum
CREATE TYPE "AiRole" AS ENUM ('user', 'assistant', 'system', 'tool');

-- CreateEnum
CREATE TYPE "AiMessageStatus" AS ENUM ('pending', 'completed', 'failed');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" VARCHAR(255) NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_preferences" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "language" VARCHAR(10) NOT NULL DEFAULT 'en',
    "default_radius_m" INTEGER DEFAULT 1000,
    "map_preferences" JSONB NOT NULL DEFAULT '{}',
    "notification_preferences" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_categories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(100) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "parent_category" VARCHAR(50),
    "description" TEXT,
    "competitor_categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "driver_categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "customer_segments" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_tuned" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "business_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_profiles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "target_customers" JSONB NOT NULL DEFAULT '[]',
    "budget_min" DECIMAL(14,2),
    "budget_max" DECIMAL(14,2),
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "business_size" VARCHAR(50),
    "location_preferences" JSONB NOT NULL DEFAULT '{}',
    "additional_requirements" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "business_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scoring_configs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "business_category_id" UUID NOT NULL,
    "owner_id" UUID,
    "based_on_id" UUID,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL,
    "model_version" VARCHAR(50) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "total_weight" INTEGER NOT NULL DEFAULT 100,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scoring_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scoring_factors" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "scoring_config_id" UUID NOT NULL,
    "factor_code" "FactorCode" NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "weight" INTEGER NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "normalization_method" VARCHAR(80),
    "calculation_config" JSONB NOT NULL DEFAULT '{}',
    "is_required" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "scoring_factors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "data_sources" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "website_url" TEXT,
    "attribution_text" TEXT,
    "license_name" VARCHAR(150),
    "license_url" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "data_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dataset_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "data_source_id" UUID NOT NULL,
    "dataset_name" VARCHAR(200) NOT NULL,
    "version_label" VARCHAR(100),
    "data_mode" "DataMode" NOT NULL DEFAULT 'bundled',
    "source_url" TEXT,
    "license_name" VARCHAR(150),
    "license_url" TEXT,
    "geographic_coverage" JSONB,
    "reference_year" INTEGER,
    "published_at" TIMESTAMPTZ(6),
    "retrieved_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "file_format" VARCHAR(30),
    "storage_uri" TEXT,
    "checksum_sha256" VARCHAR(64),
    "limitations" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dataset_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "geographic_areas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "parent_area_id" UUID,
    "name" VARCHAR(150) NOT NULL,
    "area_type" "AreaType" NOT NULL,
    "code" VARCHAR(50),
    "boundary" geometry(MultiPolygon, 4326),
    "source_dataset_version_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "geographic_areas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "points_of_interest" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "dataset_version_id" UUID NOT NULL,
    "source_element_type" "ElementType" NOT NULL,
    "source_element_id" BIGINT NOT NULL,
    "name" VARCHAR(255),
    "category" VARCHAR(100),
    "subcategory" VARCHAR(100),
    "source_tags" JSONB NOT NULL DEFAULT '{}',
    "location" geography(Point, 4326),
    "geometry" geometry(Geometry, 4326),
    "address" TEXT,
    "source_updated_at" TIMESTAMPTZ(6),
    "imported_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "points_of_interest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "population_grid_cells" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "dataset_version_id" UUID NOT NULL,
    "cell_identifier" VARCHAR(150) NOT NULL,
    "population_estimate" DECIMAL(14,4),
    "reference_year" INTEGER NOT NULL,
    "resolution_m" DECIMAL(10,2),
    "geometry" geometry(Polygon, 4326) NOT NULL,
    "imported_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "population_grid_cells_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "road_segments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "dataset_version_id" UUID NOT NULL,
    "source_element_type" "ElementType" NOT NULL,
    "source_element_id" BIGINT NOT NULL,
    "name" VARCHAR(255),
    "road_type" VARCHAR(100),
    "geometry" geometry(LineString, 4326) NOT NULL,
    "source_tags" JSONB NOT NULL DEFAULT '{}',
    "imported_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "road_segments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_jobs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "dataset_version_id" UUID NOT NULL,
    "job_type" VARCHAR(50) NOT NULL,
    "status" "ImportJobStatus" NOT NULL DEFAULT 'pending',
    "started_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "records_processed" BIGINT NOT NULL DEFAULT 0,
    "records_inserted" BIGINT NOT NULL DEFAULT 0,
    "records_updated" BIGINT NOT NULL DEFAULT 0,
    "records_failed" BIGINT NOT NULL DEFAULT 0,
    "error_summary" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_projects" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "business_profile_id" UUID NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "geographic_area_id" UUID,
    "status" "ProjectStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archived_at" TIMESTAMPTZ(6),
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "research_projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_notes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title" VARCHAR(200),
    "content" TEXT NOT NULL,
    "candidate_location_id" UUID,
    "location_analysis_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "research_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "discovery_searches" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "business_profile_id" UUID NOT NULL,
    "geographic_area_id" UUID,
    "search_name" VARCHAR(200),
    "search_parameters" JSONB NOT NULL DEFAULT '{}',
    "radius_m" INTEGER NOT NULL,
    "status" "SearchStatus" NOT NULL DEFAULT 'pending',
    "started_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "error_message" VARCHAR(2000),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "discovery_searches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "candidate_locations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "discovery_search_id" UUID NOT NULL,
    "label" VARCHAR(200),
    "location" geography(Point, 4326) NOT NULL,
    "generation_method" "GenerationMethod" NOT NULL,
    "grid_identifier" VARCHAR(150),
    "generation_metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "candidate_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_locations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "candidate_location_id" UUID NOT NULL,
    "location_analysis_id" UUID,
    "label" VARCHAR(200),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "location_analyses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "candidate_location_id" UUID NOT NULL,
    "discovery_search_id" UUID NOT NULL,
    "scoring_config_id" UUID NOT NULL,
    "analysis_radius_m" INTEGER NOT NULL,
    "overall_score" DECIMAL(6,2),
    "confidence_level" "Confidence",
    "analysis_status" "AnalysisStatus" NOT NULL DEFAULT 'pending',
    "analysis_method_version" VARCHAR(100),
    "analysis_summary" TEXT,
    "strengths" JSONB NOT NULL DEFAULT '[]',
    "risks" JSONB NOT NULL DEFAULT '[]',
    "limitations" JSONB NOT NULL DEFAULT '[]',
    "input_snapshot" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),

    CONSTRAINT "location_analyses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analysis_factors" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "location_analysis_id" UUID NOT NULL,
    "scoring_factor_id" UUID NOT NULL,
    "raw_value" DECIMAL(16,4),
    "normalized_score" DECIMAL(6,2),
    "weight_used" DECIMAL(6,4) NOT NULL,
    "weighted_contribution" DECIMAL(8,4),
    "data_status" "FactorDataStatus" NOT NULL,
    "explanation" TEXT,
    "calculation_details" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "analysis_factors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analysis_dataset_references" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "location_analysis_id" UUID NOT NULL,
    "dataset_version_id" UUID NOT NULL,
    "usage_description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "analysis_dataset_references_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "location_comparisons" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(200),
    "business_profile_id" UUID NOT NULL,
    "comparison_summary" TEXT,
    "comparison_context" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "location_comparisons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comparison_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "comparison_id" UUID NOT NULL,
    "candidate_location_id" UUID NOT NULL,
    "location_analysis_id" UUID NOT NULL,
    "display_order" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comparison_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_conversations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "project_id" UUID,
    "business_profile_id" UUID,
    "candidate_location_id" UUID,
    "location_comparison_id" UUID,
    "title" VARCHAR(200),
    "context_snapshot" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "conversation_id" UUID NOT NULL,
    "role" "AiRole" NOT NULL,
    "content" TEXT NOT NULL,
    "model_name" VARCHAR(150),
    "provider_name" VARCHAR(100),
    "evidence_references" JSONB NOT NULL DEFAULT '[]',
    "status" "AiMessageStatus" NOT NULL DEFAULT 'completed',
    "token_usage" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "user_preferences_user_id_key" ON "user_preferences"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "business_categories_name_key" ON "business_categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "business_categories_slug_key" ON "business_categories"("slug");

-- CreateIndex
CREATE INDEX "business_profiles_user_id_idx" ON "business_profiles"("user_id");

-- CreateIndex
CREATE INDEX "scoring_configs_business_category_id_idx" ON "scoring_configs"("business_category_id");

-- CreateIndex
CREATE INDEX "scoring_configs_owner_id_idx" ON "scoring_configs"("owner_id");

-- CreateIndex
CREATE INDEX "scoring_factors_scoring_config_id_idx" ON "scoring_factors"("scoring_config_id");

-- CreateIndex
CREATE UNIQUE INDEX "scoring_factors_scoring_config_id_factor_code_key" ON "scoring_factors"("scoring_config_id", "factor_code");

-- CreateIndex
CREATE UNIQUE INDEX "data_sources_name_key" ON "data_sources"("name");

-- CreateIndex
CREATE UNIQUE INDEX "dataset_versions_data_source_id_dataset_name_version_label_key" ON "dataset_versions"("data_source_id", "dataset_name", "version_label");

-- CreateIndex
CREATE INDEX "geographic_areas_boundary_idx" ON "geographic_areas" USING GIST ("boundary");

-- CreateIndex
CREATE INDEX "geographic_areas_parent_area_id_idx" ON "geographic_areas"("parent_area_id");

-- CreateIndex
CREATE INDEX "points_of_interest_dataset_version_id_idx" ON "points_of_interest"("dataset_version_id");

-- CreateIndex
CREATE INDEX "points_of_interest_category_idx" ON "points_of_interest"("category");

-- CreateIndex
CREATE INDEX "points_of_interest_location_idx" ON "points_of_interest" USING GIST ("location");

-- CreateIndex
CREATE UNIQUE INDEX "uq_poi_source_identity" ON "points_of_interest"("dataset_version_id", "source_element_type", "source_element_id");

-- CreateIndex
CREATE INDEX "population_grid_cells_dataset_version_id_idx" ON "population_grid_cells"("dataset_version_id");

-- CreateIndex
CREATE INDEX "population_grid_cells_geometry_idx" ON "population_grid_cells" USING GIST ("geometry");

-- CreateIndex
CREATE UNIQUE INDEX "uq_population_cells_identity" ON "population_grid_cells"("dataset_version_id", "cell_identifier");

-- CreateIndex
CREATE INDEX "road_segments_dataset_version_id_idx" ON "road_segments"("dataset_version_id");

-- CreateIndex
CREATE INDEX "road_segments_geometry_idx" ON "road_segments" USING GIST ("geometry");

-- CreateIndex
CREATE UNIQUE INDEX "uq_road_source_identity" ON "road_segments"("dataset_version_id", "source_element_type", "source_element_id");

-- CreateIndex
CREATE INDEX "import_jobs_dataset_version_id_idx" ON "import_jobs"("dataset_version_id");

-- CreateIndex
CREATE INDEX "research_projects_user_id_idx" ON "research_projects"("user_id");

-- CreateIndex
CREATE INDEX "research_projects_business_profile_id_idx" ON "research_projects"("business_profile_id");

-- CreateIndex
CREATE INDEX "research_notes_project_id_idx" ON "research_notes"("project_id");

-- CreateIndex
CREATE INDEX "research_notes_user_id_idx" ON "research_notes"("user_id");

-- CreateIndex
CREATE INDEX "discovery_searches_project_id_idx" ON "discovery_searches"("project_id");

-- CreateIndex
CREATE INDEX "discovery_searches_user_id_idx" ON "discovery_searches"("user_id");

-- CreateIndex
CREATE INDEX "discovery_searches_business_profile_id_idx" ON "discovery_searches"("business_profile_id");

-- CreateIndex
CREATE INDEX "candidate_locations_discovery_search_id_idx" ON "candidate_locations"("discovery_search_id");

-- CreateIndex
CREATE INDEX "candidate_locations_location_idx" ON "candidate_locations" USING GIST ("location");

-- CreateIndex
CREATE INDEX "saved_locations_project_id_idx" ON "saved_locations"("project_id");

-- CreateIndex
CREATE INDEX "saved_locations_candidate_location_id_idx" ON "saved_locations"("candidate_location_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_saved_locations_project_candidate" ON "saved_locations"("project_id", "candidate_location_id");

-- CreateIndex
CREATE INDEX "location_analyses_candidate_location_id_idx" ON "location_analyses"("candidate_location_id");

-- CreateIndex
CREATE INDEX "location_analyses_discovery_search_id_idx" ON "location_analyses"("discovery_search_id");

-- CreateIndex
CREATE INDEX "analysis_factors_location_analysis_id_idx" ON "analysis_factors"("location_analysis_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_analysis_factors_pair" ON "analysis_factors"("location_analysis_id", "scoring_factor_id");

-- CreateIndex
CREATE INDEX "analysis_dataset_references_location_analysis_id_idx" ON "analysis_dataset_references"("location_analysis_id");

-- CreateIndex
CREATE INDEX "analysis_dataset_references_dataset_version_id_idx" ON "analysis_dataset_references"("dataset_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_analysis_dataset_refs_pair" ON "analysis_dataset_references"("location_analysis_id", "dataset_version_id");

-- CreateIndex
CREATE INDEX "location_comparisons_project_id_idx" ON "location_comparisons"("project_id");

-- CreateIndex
CREATE INDEX "location_comparisons_user_id_idx" ON "location_comparisons"("user_id");

-- CreateIndex
CREATE INDEX "comparison_items_comparison_id_idx" ON "comparison_items"("comparison_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_comparison_items_pair" ON "comparison_items"("comparison_id", "candidate_location_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_comparison_items_order" ON "comparison_items"("comparison_id", "display_order");

-- CreateIndex
CREATE INDEX "ai_conversations_user_id_idx" ON "ai_conversations"("user_id");

-- CreateIndex
CREATE INDEX "ai_messages_conversation_id_idx" ON "ai_messages"("conversation_id");

-- AddForeignKey
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_profiles" ADD CONSTRAINT "business_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_profiles" ADD CONSTRAINT "business_profiles_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "business_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scoring_configs" ADD CONSTRAINT "scoring_configs_business_category_id_fkey" FOREIGN KEY ("business_category_id") REFERENCES "business_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scoring_configs" ADD CONSTRAINT "scoring_configs_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scoring_configs" ADD CONSTRAINT "scoring_configs_based_on_id_fkey" FOREIGN KEY ("based_on_id") REFERENCES "scoring_configs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scoring_factors" ADD CONSTRAINT "scoring_factors_scoring_config_id_fkey" FOREIGN KEY ("scoring_config_id") REFERENCES "scoring_configs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dataset_versions" ADD CONSTRAINT "dataset_versions_data_source_id_fkey" FOREIGN KEY ("data_source_id") REFERENCES "data_sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "geographic_areas" ADD CONSTRAINT "geographic_areas_parent_area_id_fkey" FOREIGN KEY ("parent_area_id") REFERENCES "geographic_areas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "geographic_areas" ADD CONSTRAINT "geographic_areas_source_dataset_version_id_fkey" FOREIGN KEY ("source_dataset_version_id") REFERENCES "dataset_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "points_of_interest" ADD CONSTRAINT "points_of_interest_dataset_version_id_fkey" FOREIGN KEY ("dataset_version_id") REFERENCES "dataset_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "population_grid_cells" ADD CONSTRAINT "population_grid_cells_dataset_version_id_fkey" FOREIGN KEY ("dataset_version_id") REFERENCES "dataset_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "road_segments" ADD CONSTRAINT "road_segments_dataset_version_id_fkey" FOREIGN KEY ("dataset_version_id") REFERENCES "dataset_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_dataset_version_id_fkey" FOREIGN KEY ("dataset_version_id") REFERENCES "dataset_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_projects" ADD CONSTRAINT "research_projects_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_projects" ADD CONSTRAINT "research_projects_business_profile_id_fkey" FOREIGN KEY ("business_profile_id") REFERENCES "business_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_projects" ADD CONSTRAINT "research_projects_geographic_area_id_fkey" FOREIGN KEY ("geographic_area_id") REFERENCES "geographic_areas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_notes" ADD CONSTRAINT "research_notes_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "research_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_notes" ADD CONSTRAINT "research_notes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_notes" ADD CONSTRAINT "research_notes_candidate_location_id_fkey" FOREIGN KEY ("candidate_location_id") REFERENCES "candidate_locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_notes" ADD CONSTRAINT "research_notes_location_analysis_id_fkey" FOREIGN KEY ("location_analysis_id") REFERENCES "location_analyses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discovery_searches" ADD CONSTRAINT "discovery_searches_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "research_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discovery_searches" ADD CONSTRAINT "discovery_searches_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discovery_searches" ADD CONSTRAINT "discovery_searches_business_profile_id_fkey" FOREIGN KEY ("business_profile_id") REFERENCES "business_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discovery_searches" ADD CONSTRAINT "discovery_searches_geographic_area_id_fkey" FOREIGN KEY ("geographic_area_id") REFERENCES "geographic_areas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate_locations" ADD CONSTRAINT "candidate_locations_discovery_search_id_fkey" FOREIGN KEY ("discovery_search_id") REFERENCES "discovery_searches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_locations" ADD CONSTRAINT "saved_locations_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "research_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_locations" ADD CONSTRAINT "saved_locations_candidate_location_id_fkey" FOREIGN KEY ("candidate_location_id") REFERENCES "candidate_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_locations" ADD CONSTRAINT "saved_locations_location_analysis_id_fkey" FOREIGN KEY ("location_analysis_id") REFERENCES "location_analyses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "location_analyses" ADD CONSTRAINT "location_analyses_candidate_location_id_fkey" FOREIGN KEY ("candidate_location_id") REFERENCES "candidate_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "location_analyses" ADD CONSTRAINT "location_analyses_discovery_search_id_fkey" FOREIGN KEY ("discovery_search_id") REFERENCES "discovery_searches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "location_analyses" ADD CONSTRAINT "location_analyses_scoring_config_id_fkey" FOREIGN KEY ("scoring_config_id") REFERENCES "scoring_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analysis_factors" ADD CONSTRAINT "analysis_factors_location_analysis_id_fkey" FOREIGN KEY ("location_analysis_id") REFERENCES "location_analyses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analysis_factors" ADD CONSTRAINT "analysis_factors_scoring_factor_id_fkey" FOREIGN KEY ("scoring_factor_id") REFERENCES "scoring_factors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analysis_dataset_references" ADD CONSTRAINT "analysis_dataset_references_location_analysis_id_fkey" FOREIGN KEY ("location_analysis_id") REFERENCES "location_analyses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analysis_dataset_references" ADD CONSTRAINT "analysis_dataset_references_dataset_version_id_fkey" FOREIGN KEY ("dataset_version_id") REFERENCES "dataset_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "location_comparisons" ADD CONSTRAINT "location_comparisons_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "research_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "location_comparisons" ADD CONSTRAINT "location_comparisons_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "location_comparisons" ADD CONSTRAINT "location_comparisons_business_profile_id_fkey" FOREIGN KEY ("business_profile_id") REFERENCES "business_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comparison_items" ADD CONSTRAINT "comparison_items_comparison_id_fkey" FOREIGN KEY ("comparison_id") REFERENCES "location_comparisons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comparison_items" ADD CONSTRAINT "comparison_items_candidate_location_id_fkey" FOREIGN KEY ("candidate_location_id") REFERENCES "candidate_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comparison_items" ADD CONSTRAINT "comparison_items_location_analysis_id_fkey" FOREIGN KEY ("location_analysis_id") REFERENCES "location_analyses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_conversations" ADD CONSTRAINT "ai_conversations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_conversations" ADD CONSTRAINT "ai_conversations_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "research_projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_conversations" ADD CONSTRAINT "ai_conversations_business_profile_id_fkey" FOREIGN KEY ("business_profile_id") REFERENCES "business_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_conversations" ADD CONSTRAINT "ai_conversations_candidate_location_id_fkey" FOREIGN KEY ("candidate_location_id") REFERENCES "candidate_locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_conversations" ADD CONSTRAINT "ai_conversations_location_comparison_id_fkey" FOREIGN KEY ("location_comparison_id") REFERENCES "location_comparisons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_messages" ADD CONSTRAINT "ai_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "ai_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written additions (Prisma cannot express these). See ADR-0004.

-- Check constraints ported from the legacy Alembic schema.
ALTER TABLE "users" ADD CONSTRAINT "ck_users_email_present" CHECK (length("email") > 3);
ALTER TABLE "user_preferences" ADD CONSTRAINT "ck_prefs_radius_positive" CHECK ("default_radius_m" IS NULL OR "default_radius_m" > 0);
ALTER TABLE "user_preferences" ADD CONSTRAINT "ck_prefs_language_supported" CHECK ("language" IN ('en', 'km'));
ALTER TABLE "business_profiles" ADD CONSTRAINT "ck_profiles_name_present" CHECK (length("name") > 0);
ALTER TABLE "business_profiles" ADD CONSTRAINT "ck_profiles_budget_min_nonneg" CHECK ("budget_min" IS NULL OR "budget_min" >= 0);
ALTER TABLE "business_profiles" ADD CONSTRAINT "ck_profiles_budget_max_nonneg" CHECK ("budget_max" IS NULL OR "budget_max" >= 0);
ALTER TABLE "business_profiles" ADD CONSTRAINT "ck_profiles_budget_order" CHECK ("budget_min" IS NULL OR "budget_max" IS NULL OR "budget_min" <= "budget_max");
ALTER TABLE "dataset_versions" ADD CONSTRAINT "ck_dataset_ref_year" CHECK ("reference_year" IS NULL OR "reference_year" BETWEEN 1900 AND 2100);
ALTER TABLE "geographic_areas" ADD CONSTRAINT "ck_areas_name_present" CHECK (length("name") > 0);
ALTER TABLE "population_grid_cells" ADD CONSTRAINT "ck_population_ref_year" CHECK ("reference_year" BETWEEN 1900 AND 2100);
ALTER TABLE "population_grid_cells" ADD CONSTRAINT "ck_population_nonneg" CHECK ("population_estimate" IS NULL OR "population_estimate" >= 0);
ALTER TABLE "import_jobs" ADD CONSTRAINT "ck_import_job_failed_nonneg" CHECK ("records_failed" >= 0);
ALTER TABLE "research_projects" ADD CONSTRAINT "ck_projects_name_present" CHECK (length("name") > 0);
ALTER TABLE "research_notes" ADD CONSTRAINT "ck_notes_content_present" CHECK (length("content") > 0);
ALTER TABLE "discovery_searches" ADD CONSTRAINT "ck_searches_radius_positive" CHECK ("radius_m" > 0);
ALTER TABLE "location_analyses" ADD CONSTRAINT "ck_analysis_score_range" CHECK ("overall_score" IS NULL OR ("overall_score" >= 0 AND "overall_score" <= 100));
ALTER TABLE "analysis_factors" ADD CONSTRAINT "ck_analysis_factor_normalized_range" CHECK ("normalized_score" IS NULL OR ("normalized_score" >= 0 AND "normalized_score" <= 100));
ALTER TABLE "ai_messages" ADD CONSTRAINT "ck_ai_messages_content_present" CHECK (length("content") > 0);

-- D-03 / ADR-0005: integer percent weights, each 0-100; a config's total is always 100.
ALTER TABLE "scoring_configs" ADD CONSTRAINT "ck_scoring_total_weight" CHECK ("total_weight" = 100);
ALTER TABLE "scoring_factors" ADD CONSTRAINT "ck_scoring_factor_weight" CHECK ("weight" BETWEEN 0 AND 100);
-- System presets are read-only rows without an owner; account copies always have one.
ALTER TABLE "scoring_configs" ADD CONSTRAINT "ck_scoring_system_has_no_owner" CHECK (("is_system" AND "owner_id" IS NULL) OR (NOT "is_system" AND "owner_id" IS NOT NULL));

-- Up to four candidates per comparison (ADR-0007 allows 2-4).
ALTER TABLE "comparison_items" ADD CONSTRAINT "ck_comparison_items_order_range" CHECK ("display_order" BETWEEN 1 AND 4);

-- Preset identity: one version per category for system rows, one per owner and category for copies.
CREATE UNIQUE INDEX "uq_scoring_configs_system_version" ON "scoring_configs" ("business_category_id", "version") WHERE "owner_id" IS NULL;
CREATE UNIQUE INDEX "uq_scoring_configs_owner_version" ON "scoring_configs" ("owner_id", "business_category_id", "version") WHERE "owner_id" IS NOT NULL;

-- Metre-based radius queries on road lines cast to geography; this index matches that expression.
CREATE INDEX "road_segments_geography_idx" ON "road_segments" USING GIST ((("geometry")::geography));
