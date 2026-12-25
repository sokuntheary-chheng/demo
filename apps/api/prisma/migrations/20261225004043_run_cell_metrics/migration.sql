-- Raw per-cell figures from the scoring pass. All nullable: earlier runs keep NULL and stay readable.
-- Rollback (loses only these figures): ALTER TABLE "run_cells" DROP COLUMN "residents", DROP COLUMN "competitors",
--   DROP COLUMN "magnets", DROP COLUMN "commercial_places", DROP COLUMN "bus_stops", DROP COLUMN "road_length_m",
--   DROP COLUMN "road_distance_m", DROP COLUMN "khan_code", DROP COLUMN "sangkat_pcode";
-- AlterTable
ALTER TABLE "run_cells" ADD COLUMN     "bus_stops" INTEGER,
ADD COLUMN     "commercial_places" INTEGER,
ADD COLUMN     "competitors" INTEGER,
ADD COLUMN     "khan_code" VARCHAR(50),
ADD COLUMN     "magnets" INTEGER,
ADD COLUMN     "residents" DOUBLE PRECISION,
ADD COLUMN     "road_distance_m" DOUBLE PRECISION,
ADD COLUMN     "road_length_m" DOUBLE PRECISION,
ADD COLUMN     "sangkat_pcode" VARCHAR(20);
