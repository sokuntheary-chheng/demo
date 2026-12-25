-- Removes the street_network dataset (D-71) and nothing else. major_roads, places, population and sangkats are not touched.
-- Run it on one database only, in one transaction:
--   psql "$HOSTED" -v ON_ERROR_STOP=1 --single-transaction -f scripts/street-rollback.sql
DELETE FROM road_segments
 WHERE dataset_version_id IN (SELECT id FROM dataset_versions WHERE dataset_name = 'street_network');
DELETE FROM import_jobs
 WHERE dataset_version_id IN (SELECT id FROM dataset_versions WHERE dataset_name = 'street_network');
DELETE FROM dataset_versions WHERE dataset_name = 'street_network';
