#!/usr/bin/env bash
# Deploys one ApplyStraight release on scraper-1 from a source tarball.
#
#   sudo bash release.sh <release-id> <tarball>
#
# 1. Backs up the live database (pg_dump -Fc) and checks the backup reads.
# 2. Unpacks the source into /opt/directapply/releases/<release-id>, then
#    npm ci and npm run build as the directapply account.
# 3. Runs migrations as the local postgres superuser over the Unix socket.
# 4. Points /opt/directapply/current at the new release and restarts the web
#    service, then checks /api/auth-options. If that fails it switches back
#    to the previous release and restarts again.
#
# 5. Once the web service is healthy, restarts the sync worker
#    (directapply-sync) so it runs the same code. A worker left on old code
#    saves jobs without what newer code adds (14 Dec: new jobs got
#    no role tag, so role feeds went empty). On start the worker re-runs
#    refresh_company_tiers(), which takes a few minutes before syncing resumes.
#
# Roll back by hand: sudo bash rollback.sh (previous release), or
# sudo bash rollback.sh <release-id>. Migrations are not undone by a code
# rollback; they are additive and older code ignores new tables.
set -euo pipefail

RELEASE_ID="${1:?release id (UTC timestamp) required}"
TARBALL="${2:?source tarball required}"
BASE=/opt/directapply
RELEASE="$BASE/releases/$RELEASE_ID"
BACKUPS="$BASE/db-backups"
NPM_CACHE=/var/cache/directapply-npm
HEALTH_URL="http://127.0.0.1:3000/api/auth-options"

[[ $EUID -eq 0 ]] || { echo "Run with sudo." >&2; exit 1; }
[[ -f "$TARBALL" ]] || { echo "No tarball at $TARBALL" >&2; exit 1; }
[[ ! -e "$RELEASE" ]] || { echo "$RELEASE already exists" >&2; exit 1; }
PREVIOUS="$(readlink -f "$BASE/current")"
echo "Previous release: $PREVIOUS"

echo "== 1/4 Database backup"
install -d -o postgres -g postgres -m 700 "$BACKUPS"
DUMP="$BACKUPS/directapply-$RELEASE_ID.dump"
sudo -u postgres pg_dump -Fc -d directapply -f "$DUMP"
sudo -u postgres pg_restore --list "$DUMP" > /dev/null
echo "Backup: $DUMP ($(du -h "$DUMP" | cut -f1))"
# Keep the 10 newest backups.
ls -1t "$BACKUPS"/directapply-*.dump | tail -n +11 | xargs -r rm -f

echo "== 2/4 Build"
install -d -o directapply -g directapply -m 755 "$RELEASE"
tar -xzf "$TARBALL" -C "$RELEASE"
chown -R directapply:directapply "$RELEASE"
install -d -o directapply -g directapply -m 700 "$NPM_CACHE"
sudo -u directapply env HOME="$NPM_CACHE" npm_config_cache="$NPM_CACHE" \
  bash -c "cd '$RELEASE' && npm ci --no-audit --no-fund && npm run build"

echo "== 3/4 Migrations"
(cd "$RELEASE" && sudo -u postgres env \
  DATABASE_URL='postgresql://postgres@localhost/directapply?host=/var/run/postgresql' \
  node scripts/migrate.mjs)

echo "== 4/4 Switch and restart"
switch_to() {
  ln -sfn "$1" "$BASE/current.next"
  mv -Tf "$BASE/current.next" "$BASE/current"
  systemctl restart directapply-web
}
healthy() {
  for _ in $(seq 1 30); do
    if curl -fsS --max-time 5 "$1" > /dev/null; then return 0; fi
    sleep 2
  done
  return 1
}
# Stop the worker, end any tier refresh it left running (its row locks would
# block the next one), then start it on the current release.
restart_sync() {
  echo "== Restarting sync worker"
  systemctl stop directapply-sync
  sudo -u postgres psql -X -q -d directapply -c \
    "select pg_terminate_backend(pid) from pg_stat_activity
      where usename = 'directapply_sync' and query ilike '%refresh_company_tiers%'" > /dev/null || true
  systemctl start directapply-sync
  systemctl is-active --quiet directapply-sync \
    && echo "Sync worker running on $(readlink -f "$BASE/current")" \
    || echo "WARNING: directapply-sync did not start; check: journalctl -u directapply-sync -n 50" >&2
}
switch_to "$RELEASE"
if healthy "$HEALTH_URL"; then
  echo "Live: $RELEASE"
  restart_sync
  echo "$PREVIOUS" > "$BASE/previous-release"
  # The deploy scripts update themselves from the release that just went live.
  install -d -m 755 "$BASE/bin"
  install -m 755 "$RELEASE"/scripts/deploy/*.sh "$BASE/bin/"
else
  echo "Health check failed; switching back to $PREVIOUS" >&2
  switch_to "$PREVIOUS"
  # Older releases may not have /api/auth-options; the home page is enough.
  healthy "http://127.0.0.1:3000/" && echo "Back on $PREVIOUS" >&2
  exit 1
fi
