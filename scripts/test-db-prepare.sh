#!/usr/bin/env bash
# Rebuilds the local where2open_test database as a copy of the local where2open database, then applies migrations.
# Run through WSL with the Docker database up. It only ever touches the local container.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
container="${E2E_DB_CONTAINER:-demo-db-1}"

docker exec "$container" dropdb -U where2open --if-exists --force where2open_test
docker exec "$container" createdb -U where2open where2open_test
docker exec "$container" sh -c 'pg_dump -U where2open -d where2open -Fc | pg_restore -U where2open -d where2open_test --no-owner --exit-on-error'
cd "$root/apps/api"
DATABASE_URL='postgresql://where2open:where2open_dev@127.0.0.1:5433/where2open_test' pnpm exec prisma migrate deploy
