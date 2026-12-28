#!/bin/bash
# Puts StemPal on the VPS, or updates it. Run on the Mac:  deploy/deploy.sh
# It is built beside the running one and swapped in at the end. If the new one does not start, the old one comes back.
# (Changes to the database's tables are not undone. A copy of the database is saved first.)
set -euo pipefail
cd "$(dirname "$0")/.."
site=https://socrates.dharoonbalajii.space

(cd server && npm test --silent >/dev/null) || { echo "the server's tests fail, so nothing was sent: cd server && npm test" >&2; exit 1; }
VITE_SUPABASE_URL=$site VITE_SUPABASE_PUBLISHABLE_KEY=public npx vite build --logLevel error

export COPYFILE_DISABLE=1
ssh vps 'install -d -m 755 /usr/local/lib/stempal && install -d -o stempal -g stempal -m 700 /var/lib/stempal && rm -rf /var/lib/stempal/build && install -d -o stempal -g stempal -m 700 /var/lib/stempal/build'
tar --no-xattrs --exclude node_modules --exclude '*.test.mjs' --exclude testing.mjs -cf - dist server supabase/migrations supabase/functions/_shared deploy |
  ssh vps 'tar -C /var/lib/stempal/build --no-same-owner -xf -'

ssh vps bash -s <<'REMOTE'
set -euo pipefail
cd /var/lib/stempal/build
echo '{"type":"module"}' > package.json
# What systemd and root run is copied before anything else can touch the folder.
install -m 644 -o root -g root deploy/*.service deploy/*.timer /etc/systemd/system/
install -m 755 -o root -g root deploy/backup.sh /usr/local/lib/stempal/backup.sh
install -m 755 -o root -g root deploy/stempal-admin /usr/local/bin/stempal-admin
systemctl daemon-reload

chown -R stempal:stempal .
as_stempal() { runuser -u stempal -- env HOME=/var/lib/stempal PGHOST=/var/run/postgresql PGUSER=stempal PGDATABASE=stempal nice -n 10 "$@"; }
(cd server && as_stempal npm ci --omit=dev --ignore-scripts --no-audit --no-fund --loglevel=error)
if systemctl is-active -q stempal; then systemctl start stempal-backup; fi
as_stempal node server/migrate.mjs

rm -rf /opt/stempal.new
install -d -m 755 /opt/stempal.new
cp -r dist server supabase package.json /opt/stempal.new/
chown -R root:root /opt/stempal.new
chmod -R u=rwX,go=rX /opt/stempal.new
rm -rf /opt/stempal.old
[ ! -d /opt/stempal ] || mv /opt/stempal /opt/stempal.old
mv /opt/stempal.new /opt/stempal
systemctl enable -q stempal stempal-backup.timer
systemctl start stempal-backup.timer
systemctl restart stempal
port=$(sed -n 's/^PORT=//p' /etc/stempal/settings)
for _ in $(seq 25); do
  if [ "$(curl -s -m 3 "http://127.0.0.1:$port/health")" = '{"status":"ok"}' ]; then echo "running"; exit 0; fi
  sleep 1
done
echo "the new version did not start:" >&2
journalctl -u stempal -n 25 -o cat --no-pager >&2
if [ -d /opt/stempal.old ]; then
  rm -rf /opt/stempal && mv /opt/stempal.old /opt/stempal && systemctl restart stempal
  echo "the previous version is back" >&2
fi
exit 1
REMOTE
