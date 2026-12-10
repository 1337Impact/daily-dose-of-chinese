#!/usr/bin/env bash
# A throwaway API for the end-to-end tests: its own empty database (E2E_DATABASE_URL), dev sign-in on,
# port 8196. Started and stopped by Playwright (playwright.config.ts); never run it against real data.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env; set +a
: "${E2E_DATABASE_URL:?set E2E_DATABASE_URL in backend/.env}"
export DATABASE_URL="$E2E_DATABASE_URL" APP_ENV=test DEV_LOGIN=1 PORT="${E2E_API_PORT:-8196}" TUNNEL=0 LOG_LEVEL=WARNING
.venv/bin/python - <<'PY'
import os, psycopg
with psycopg.connect(os.environ["DATABASE_URL"], autocommit=True) as c:
    c.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public;")
PY
exec .venv/bin/python -m app.serve
