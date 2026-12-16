-- Demo pool: shared sign-in accounts for the public pilot. They are signed in by the server, never by password,
-- cannot change their password or email or delete themselves, and have their data erased when they go idle.
ALTER TABLE "users" ADD COLUMN "is_demo" BOOLEAN NOT NULL DEFAULT false;
