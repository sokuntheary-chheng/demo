-- Read only. Streets per class, and the city reference counts. Run it on local and on Neon and compare the output.
SELECT v.dataset_name, r.road_type, count(*) AS ways
  FROM road_segments r
  JOIN dataset_versions v ON v.id = r.dataset_version_id
 WHERE v.dataset_name IN ('street_network', 'major_roads')
 GROUP BY 1, 2
 ORDER BY 1, 2;

SELECT metric, count(*) AS rows FROM city_references GROUP BY 1 ORDER BY 1;
