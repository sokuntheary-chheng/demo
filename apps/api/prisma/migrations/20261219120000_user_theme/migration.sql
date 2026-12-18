ALTER TABLE "user_preferences" ADD COLUMN "theme" VARCHAR(8) NOT NULL DEFAULT 'system';
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_theme_valid" CHECK ("theme" IN ('system', 'light', 'dark'));
