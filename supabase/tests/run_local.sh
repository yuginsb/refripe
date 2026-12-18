#!/usr/bin/env bash
# Applique stubs + migrations + seed (+ scénario v4) sur un PostgreSQL 16 nu (sans Docker).
# Usage : PGHOST=/tmp/pg PGPORT=55432 PGUSER=postgres supabase/tests/run_local.sh [nom_de_base]
# Prérequis : extensions pgcrypto, unaccent et pg_cron installées
# (shared_preload_libraries='pg_cron', cron.database_name = la base de test).
set -euo pipefail
DB="${1:-refripe}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PSQL=(psql -X -q -v ON_ERROR_STOP=1)
"${PSQL[@]}" -d postgres -c "drop database if exists \"$DB\" with (force)" -c "create database \"$DB\""
"${PSQL[@]}" -d "$DB" -f "$ROOT/tests/stubs.sql"
for f in "$ROOT"/migrations/*.sql; do
  echo "== $(basename "$f")"
  "${PSQL[@]}" -d "$DB" -1 -f "$f" >/dev/null
done
echo "== seed.sql"
"${PSQL[@]}" -d "$DB" -f "$ROOT/seed.sql" >/dev/null
echo "== tests/v4_scenario.sql"
"${PSQL[@]}" -d "$DB" -f "$ROOT/tests/v4_scenario.sql"
echo "== tests/security_scenario.sql"
"${PSQL[@]}" -d "$DB" -f "$ROOT/tests/security_scenario.sql"
echo "== tests/referral_scenario.sql"
"${PSQL[@]}" -d "$DB" -f "$ROOT/tests/referral_scenario.sql"
echo "== tests/admin_scenario.sql"
"${PSQL[@]}" -d "$DB" -f "$ROOT/tests/admin_scenario.sql"
echo "== tests/photo_scan_scenario.sql"
"${PSQL[@]}" -d "$DB" -f "$ROOT/tests/photo_scan_scenario.sql"
echo "== tests/assistant_scenario.sql"
"${PSQL[@]}" -d "$DB" -f "$ROOT/tests/assistant_scenario.sql"
echo "== tests/short_refs_scenario.sql"
"${PSQL[@]}" -d "$DB" -f "$ROOT/tests/short_refs_scenario.sql"
echo "== tests/deletions_scenario.sql"
"${PSQL[@]}" -d "$DB" -f "$ROOT/tests/deletions_scenario.sql"
echo "== tests/settlements_scenario.sql"
"${PSQL[@]}" -d "$DB" -f "$ROOT/tests/settlements_scenario.sql"
