#!/usr/bin/env bash
# Dumps a database to backups/ and proves the dump restores: it loads it into a temporary container, compares row counts,
# then removes the container. The source database is only read.
#   BACKUP_URL="postgresql://..." bash scripts/backup-restore-check.sh
# For the local database, use host.docker.internal:5433 as the host, because the tools run inside a container.
set -euo pipefail
: "${BACKUP_URL:?set BACKUP_URL to the database to back up}"
cd "$(dirname "$0")/.."
name=w2o-restore-check
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
docker rm -f "$name" >/dev/null 2>&1 || true

major=$(docker run --rm --add-host host.docker.internal:host-gateway postgis/postgis:16-3.4 \
  psql "$BACKUP_URL" -Atc "select current_setting('server_version_num')::int / 10000")
case "$major" in
  16) image=postgis/postgis:16-3.4 ;;
  17) image=postgis/postgis:17-3.5 ;;
  18) image=postgis/postgis:18-3.6 ;;
  *) echo "no restore image for PostgreSQL $major"; exit 2 ;;
esac

docker run -d --name "$name" --add-host host.docker.internal:host-gateway -e POSTGRES_PASSWORD=restore-check "$image" >/dev/null
# The image restarts once while it sets itself up; only the final server listens on TCP.
for _ in $(seq 1 60); do docker exec "$name" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1 && break; sleep 2; done

mkdir -p backups
file="backups/where2open-$(date +%F-%H%M).dump"
docker exec "$name" pg_dump "$BACKUP_URL" -Fc --no-owner --no-acl > "$file"
docker exec "$name" createdb -U postgres restored
# Neon writes a column option into its dumps that plain PostgreSQL rejects. It holds no data, so it is left out.
docker exec -i "$name" pg_restore --no-owner --no-acl -f - < "$file" |
  sed '/^ALTER TABLE ONLY .* ALTER COLUMN .* SET (pg_attver=[0-9]*);$/d' |
  docker exec -i "$name" psql -U postgres -d restored -q -v ON_ERROR_STOP=1 >/dev/null

count="select format('users %s, runs %s, analyses %s, places %s, population cells %s',
  (select count(*) from users), (select count(*) from analysis_runs), (select count(*) from location_analyses),
  (select count(*) from points_of_interest), (select count(*) from population_grid_cells))"
source_counts=$(docker exec "$name" psql "$BACKUP_URL" -Atc "$count")
restored_counts=$(docker exec "$name" psql -U postgres -d restored -Atc "$count")
echo "source:   $source_counts"
echo "restored: $restored_counts"
[ "$source_counts" = "$restored_counts" ] || { echo "counts differ (rows written during the dump can cause this)"; exit 1; }
echo "backup restores: $file ($(du -h "$file" | cut -f1))"
