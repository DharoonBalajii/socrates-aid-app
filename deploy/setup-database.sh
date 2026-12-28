#!/bin/bash
# Prepares the VPS for StemPal: its user, its settings and an empty database. Safe to run again.
# Uses the PostgreSQL that is already there. Run on the Mac:  deploy/setup-database.sh   then:  deploy/deploy.sh
set -euo pipefail
ssh vps bash -s <<'REMOTE'
set -euo pipefail
id stempal >/dev/null 2>&1 || useradd --system --home-dir /var/lib/stempal --shell /usr/sbin/nologin stempal
install -d -m 700 /etc/stempal
if [ ! -f /etc/stempal/settings ]; then
  umask 077
  cat > /etc/stempal/settings <<SETTINGS
# StemPal's settings. Change them with stempal-admin.
PORT=8797
PGHOST=/var/run/postgresql
PGUSER=stempal
PGDATABASE=stempal
# Signs people in. Changing it signs everyone out.
TOKEN_SECRET=$(openssl rand -hex 32)
OPENROUTER_API_KEY=
RESEND_API_KEY=
QUESTIONS_A_DAY=50
SETTINGS
fi
cd /tmp
as_postgres() { runuser -u postgres -- "$@"; }
has_role() { [ -n "$(as_postgres psql -qAtc "select 1 from pg_roles where rolname='$1'")" ]; }
has_role stempal || as_postgres createuser stempal
# The access rules in supabase/migrations are written for these roles. Nobody can log in as them.
has_role anon || as_postgres psql -qc "create role anon nologin"
has_role authenticated || as_postgres psql -qc "create role authenticated nologin"
has_role service_role || as_postgres psql -qc "create role service_role nologin bypassrls"
as_postgres psql -qc "grant anon, authenticated, service_role to stempal"
[ -n "$(as_postgres psql -qAtc "select 1 from pg_database where datname='stempal'")" ] || as_postgres createdb -O stempal -T template0 -E UTF8 -l C.UTF-8 stempal
as_postgres psql -qc "revoke all on database stempal from public"
echo "database ready"
REMOTE
