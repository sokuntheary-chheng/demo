#!/usr/bin/env bash
# Usage: scripts/e2e.sh [ui|journeys|all]   (run through WSL, see AGENTS.md rule 12)
# Builds the API and web app, starts them on 4100 / 3100 against the LOCAL where2open_test database (pnpm test:db:prepare), runs the browser suites,
# then stops them.
set -u
mode="${1:-all}"
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

case "$mode" in ui | journeys | visual | all) ;; *) echo "mode must be ui, journeys, visual or all"; exit 2 ;; esac

export E2E_DB_NAME="${E2E_DB_NAME:-where2open_test}"
case "$E2E_DB_NAME" in *_test) ;; *) echo "E2E_DB_NAME must end in _test"; exit 2 ;; esac
export DATABASE_URL="postgresql://where2open:where2open_dev@127.0.0.1:5433/$E2E_DB_NAME"
api_port=4100
web_port=3100
status=0

stop_servers() {
  fuser -k "${web_port}/tcp" "${api_port}/tcp" > /dev/null 2>&1
}

cleanup() {
  stop_servers
  rm -rf apps/api/dist-e2e
}
trap cleanup EXIT

stop_servers
docker exec -i "${E2E_DB_CONTAINER:-demo-db-1}" psql -U where2open -d "$E2E_DB_NAME" -v ON_ERROR_STOP=1 -q < scripts/e2e-cleanup.sql > /dev/null 2>&1 ||
  { echo "cannot use $E2E_DB_NAME: start the database and run pnpm test:db:prepare"; exit 1; }
(cd apps/api && pnpm exec tsc -p tsconfig.json --outDir dist-e2e --noEmit false --incremental false) || exit 1
(cd apps/api && API_PORT=$api_port RATE_LIMIT_ENABLED=false node dist-e2e/main.js > /tmp/e2e-api.log 2>&1 &)
(cd apps/web && API_URL="http://localhost:$api_port" pnpm build > /tmp/e2e-web-build.log 2>&1) || { tail -30 /tmp/e2e-web-build.log; exit 1; }
(cd apps/web && pnpm exec next start -p $web_port > /tmp/e2e-web.log 2>&1 &)

wait_for() {
  for _ in $(seq 1 60); do
    curl -sf "$1" > /dev/null && return 0
    sleep 2
  done
  echo "timed out waiting for $1"
  return 1
}
wait_for "http://localhost:$api_port/health" || exit 1
wait_for "http://localhost:$web_port/" || exit 1

run_suite() {
  echo "== $1"
  (cd apps/web && WEB_URL="http://localhost:$web_port" node "e2e/$2") || status=1
}

if [ "$mode" = ui ] || [ "$mode" = all ]; then
  run_suite "ui-smoke (mocked API)" ui-smoke.e2e.mjs
  run_suite "workbench (real API)" workbench.e2e.mjs
fi
if [ "$mode" = journeys ] || [ "$mode" = all ]; then
  run_suite "role journeys" journeys.e2e.mjs
  echo "== headers"
  curl -sI "http://localhost:$web_port/dashboard" | grep -i "content-security\|x-frame\|x-content\|referrer\|x-powered"
  curl -sI "http://localhost:$api_port/health" | grep -i "x-frame\|x-content\|referrer\|x-powered"
fi

if [ "$mode" = visual ]; then
  run_suite "visual (screenshots to /tmp/w2o-shots)" visual.e2e.mjs
fi

echo "e2e exit: $status"
exit $status
