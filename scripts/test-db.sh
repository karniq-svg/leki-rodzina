#!/usr/bin/env bash
# Start the local Postgres 16 used by the database tests (tests/db) and make
# sure the test database exists. Safe to run repeatedly.
set -euo pipefail
pg_ctlcluster 16 main start 2>/dev/null || true
for _ in $(seq 1 20); do pg_isready -q -h 127.0.0.1 && break; sleep 0.5; done
su postgres -c "psql -qtA -c \"alter user postgres password 'postgres'\"" >/dev/null
if ! su postgres -c "psql -qtA -lqt" | cut -d'|' -f1 | grep -qx leki_test; then
  su postgres -c "createdb leki_test"
fi
echo "test database ready: postgres://postgres:postgres@127.0.0.1:5432/leki_test"
