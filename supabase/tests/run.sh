#!/usr/bin/env bash
# Applies the migrations to a scratch Postgres and checks tenant isolation rules.
# Needs PGHOST/PGPORT/PGUSER pointing at a throwaway server (CI uses a service container).
set -euo pipefail
cd "$(dirname "$0")/.."
DB=nowtie_test
psql -q -v ON_ERROR_STOP=1 -d postgres -c "drop database if exists $DB" -c "create database $DB"
psql -q -v ON_ERROR_STOP=1 -d $DB -f tests/stub_supabase.sql 2>&1 | grep -v -i "wal_level\|HINT" || true
for f in migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d $DB -f "$f"; done
psql -q -v ON_ERROR_STOP=1 -d $DB -f tests/rls_test.sql
