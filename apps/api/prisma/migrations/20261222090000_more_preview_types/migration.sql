-- Pharmacy, Convenience Store and Hotel become selectable as preview types. Their competitor and customer-driver place data was
-- checked on 2026-12-19 with the same 400-point sample as the restaurant (D-57): enough places citywide, not mostly zero at 1 km,
-- and the competitor set is their own kind. They are not calibrated against real openings, so is_tuned stays false and results
-- carry lower confidence. Grocery, Guesthouse and Fast-Casual Dining passed the data check but overlap Convenience Store, Hotel
-- and Restaurant, so they stay off until the owner switches them on from the admin screen.
UPDATE "business_categories"
   SET "is_active" = true, "is_tuned" = false
 WHERE "slug" IN ('pharmacy', 'convenience', 'hotel');
