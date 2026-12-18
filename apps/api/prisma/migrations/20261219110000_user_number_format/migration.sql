ALTER TABLE "user_preferences" ADD COLUMN "number_format" VARCHAR(16) NOT NULL DEFAULT 'comma_dot';
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_number_format_valid" CHECK ("number_format" IN ('comma_dot', 'dot_comma', 'space_comma'));
