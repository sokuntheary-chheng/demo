-- Restaurant becomes selectable as a preview type. Its competitor and customer-driver place data was checked on 2026-12-18
-- (D-57), but the mapping is not calibrated against real openings, so is_tuned is set to false and results carry lower confidence.
UPDATE "business_categories"
   SET "is_active" = true, "is_tuned" = false
 WHERE "slug" = 'restaurant';
