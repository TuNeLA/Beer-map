#!/bin/bash
# A LOCAL Postgres 16+ for the browser tests on the real database functions (R-62). Own port, own folder. Never a Supabase host.
#   bash tests/e2e/realdb/pg.sh up     start it with a movable clock (libfaketime) and build the template database "rdb" (about 20 s)
#   bash tests/e2e/realdb/pg.sh down   stop it
# Env: RDB_PORT (5477), RDB_DIR (/var/tmp/pn-realdb), PGBIN. Needs: Postgres 16 server + contrib, libfaketime (apt install libfaketime).
set -e
export RDB_PORT=${RDB_PORT:-5477} RDB_DIR=${RDB_DIR:-/var/tmp/pn-realdb}
PGBIN=${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}
FT=$(ls /usr/lib/*/faketime/libfaketimeMT.so.1 2>/dev/null | head -1)
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
AS=""; [ "$(id -u)" = 0 ] && AS="runuser -u postgres --"
ctl(){ (cd /tmp && $AS "$@"); }
stop(){ ctl $PGBIN/pg_ctl -D $RDB_DIR/data -m fast -w stop >/dev/null 2>&1 || true; }
if [ "$1" = down ]; then stop; exit 0; fi
[ -n "$FT" ] || { echo "no libfaketime: apt install libfaketime"; exit 2; }
if [ ! -d $RDB_DIR/data ]; then
  mkdir -p $RDB_DIR; [ "$(id -u)" = 0 ] && chown postgres $RDB_DIR
  ctl $PGBIN/initdb -D $RDB_DIR/data -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
  printf "port=%s\nlisten_addresses='127.0.0.1'\nunix_socket_directories='%s'\nfsync=off\nsynchronous_commit=off\nfull_page_writes=off\nmax_connections=60\ntimezone='UTC'\n" "$RDB_PORT" "$RDB_DIR" | tee -a $RDB_DIR/data/postgresql.conf >/dev/null
fi
stop
export PGHOST=127.0.0.1 PGPORT=$RDB_PORT PGUSER=postgres
start(){ ctl env "$@" $PGBIN/pg_ctl -D $RDB_DIR/data -l $RDB_DIR/log -w start >/dev/null || { tail -20 $RDB_DIR/log; exit 2; }; }
start A=1
cd "$ROOT"; node scripts/ci/sql-rehearsal.mjs --prefix rdb | tail -1     # snapshot + every file of release/order.txt
# towns (0018), word filter (0207), flags, and the bars of the test map (tests/e2e/fixtures/bars.json)
node tests/e2e/realdb/refdata.js > $RDB_DIR/ref.sql
psql -X -q -v ON_ERROR_STOP=1 -1 -d rdb_lf -f $RDB_DIR/ref.sql
psql -X -q -d postgres -c "drop database if exists rdb with (force)" -c "alter database rdb_lf rename to rdb"
stop; printf '+0s\n' > $RDB_DIR/clock; chmod 666 $RDB_DIR/clock
start LD_PRELOAD=$FT FAKETIME_TIMESTAMP_FILE=$RDB_DIR/clock FAKETIME_NO_CACHE=1 FAKETIME_DONT_FAKE_MONOTONIC=1
psql -X -At -d rdb -c "select 'realdb: functions '||(select count(*) from pg_proc where pronamespace='public'::regnamespace)||', bars '||(select count(*) from bars_lite)||', towns '||(select count(*) from olnu_towns)"
