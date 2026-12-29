#!/bin/bash
# Saves the database to /var/lib/stempal/backups and keeps the newest 14. Runs as user stempal.
set -euo pipefail
cd /var/lib/stempal/backups
name=stempal-$(date -u +%Y%m%dT%H%M%SZ).dump
# Written under another name first, so a half-finished copy is never mistaken for a good one.
trap 'rm -f -- "$name.part"' EXIT
pg_dump --format=custom --file="$name.part" stempal
# Not piped: grep stops at the first match, and pg_restore then fails now and again.
inside=$(pg_restore --list "$name.part")
grep -q 'TABLE DATA auth users' <<<"$inside"
mv -- "$name.part" "$name"
ls -1 stempal-*.dump | sort -r | tail -n +15 | while read -r old; do rm -f -- "$old"; done
echo "saved $name ($(stat -c %s "$name") bytes)"
