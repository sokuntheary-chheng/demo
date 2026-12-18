-- Removes the throw-away users the browser and integration tests create (emails starting e2e- or it-) and everything that
-- hangs off them. Local Docker database only. Run by scripts/e2e.sh before each suite.
BEGIN;
CREATE OR REPLACE FUNCTION pg_temp.del_cascade(tbl regclass, cond text, depth int DEFAULT 0) RETURNS void AS $$
DECLARE r record; pcol text; ccol text;
BEGIN
  IF depth > 8 THEN RAISE EXCEPTION 'too deep at %', tbl; END IF;
  FOR r IN SELECT c.conrelid::regclass AS child, c.conkey[1] AS ck, c.confkey[1] AS pk, c.conrelid AS childoid, c.confrelid AS parentoid
           FROM pg_constraint c WHERE c.contype = 'f' AND c.confrelid = tbl AND array_length(c.conkey, 1) = 1 AND c.conrelid <> c.confrelid
  LOOP
    SELECT attname INTO ccol FROM pg_attribute WHERE attrelid = r.childoid AND attnum = r.ck;
    SELECT attname INTO pcol FROM pg_attribute WHERE attrelid = r.parentoid AND attnum = r.pk;
    PERFORM pg_temp.del_cascade(r.child, format('%I IN (SELECT %I FROM %s WHERE %s)', ccol, pcol, tbl, cond), depth + 1);
  END LOOP;
  EXECUTE format('DELETE FROM %s WHERE %s', tbl, cond);
END $$ LANGUAGE plpgsql;
SELECT pg_temp.del_cascade('users', $c$email LIKE 'e2e-%' OR email LIKE 'it-%'$c$);
COMMIT;
