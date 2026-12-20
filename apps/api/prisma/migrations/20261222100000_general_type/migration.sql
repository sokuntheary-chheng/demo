-- "Any business (general)" is the type behind "Find the best areas for any business". It has no competitor place types on purpose,
-- so the competition factor is left out and the other weights are re-normalized (a missing factor is never scored as zero).
-- Its customer drivers (mall, office, university, school, hotel, marketplace, bank) were checked on 2026-12-19 with the same
-- 400-point sample as the other types: 1,726 places citywide, 21% of sample points with none within 1 km.
-- It is a preview: not calibrated, so is_tuned is false and confidence is capped at medium.
INSERT INTO "business_categories"
  ("name", "slug", "parent_category", "competitor_categories", "driver_categories", "customer_segments", "is_tuned", "is_active")
VALUES
  ('Any business (general)', 'general', 'general', '{}', '{mall,office,university,school,hotel,marketplace,bank}', '{}', false, true)
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "scoring_configs"
  ("business_category_id", "is_system", "version", "model_version", "name", "description", "total_weight", "is_active")
SELECT "id", TRUE, 1, 'where2open-5f-v1', 'Any business (general) default', 'Heuristic preset. Not empirically validated.', 100, TRUE
  FROM "business_categories"
 WHERE "slug" = 'general'
ON CONFLICT ("business_category_id", "version") WHERE "owner_id" IS NULL DO NOTHING;

INSERT INTO "scoring_factors"
  ("scoring_config_id", "factor_code", "name", "weight", "position", "normalization_method", "is_required")
SELECT c."id", f."code"::"FactorCode", f."name", f."weight", f."position", f."method", FALSE
  FROM "scoring_configs" c
  JOIN "business_categories" b ON b."id" = c."business_category_id" AND b."slug" = 'general'
  CROSS JOIN (VALUES
    ('population', 'Population', 25, 0, 'log-scale-fixed-bounds'),
    ('target', 'Target customers', 25, 1, 'city-percentile-log'),
    ('competition', 'Competition', 20, 2, 'inverted-u-city-busy-level'),
    ('accessibility', 'Accessibility', 15, 3, 'road-class-length-bus-mean'),
    ('facilities', 'Commercial facilities', 15, 4, 'city-percentile-log')
  ) AS f("code", "name", "weight", "position", "method")
 WHERE c."version" = 1 AND c."owner_id" IS NULL
ON CONFLICT ("scoring_config_id", "factor_code") DO NOTHING;
