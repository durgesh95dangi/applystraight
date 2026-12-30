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
#    refresh_company_grades(), which takes a few minutes before syncing resumes.
#
# 6. Also restarts the priority worker (directapply-sync-priority, 15 Dec):
#    it scans only grade A/B/C companies every 4/8/12 hours. If that systemd
#    unit doesn't exist yet it is created from the directapply-sync unit with
#    --priority added to the command.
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
# Public build settings (PostHog project key and host; they end up in the
# browser bundle, so no secrets here). Only these two names are read.
BUILD_ENV=()
if [[ -f /etc/directapply/build.env ]]; then
  while IFS='=' read -r name value; do
    case "$name" in
      VITE_POSTHOG_KEY|VITE_POSTHOG_HOST) BUILD_ENV+=("$name=$value") ;;
    esac
  done < /etc/directapply/build.env
fi
sudo -u directapply env HOME="$NPM_CACHE" npm_config_cache="$NPM_CACHE" \
  "${BUILD_ENV[@]}" \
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
# Second worker for grade A/B/C companies. Created once, from the main
# worker's unit, so it gets the same user, env file and restart policy.
PRIORITY_UNIT=/etc/systemd/system/directapply-sync-priority.service
install_priority_unit() {
  [[ -f "$PRIORITY_UNIT" ]] && return 0
  local base
  base="$(systemctl show -p FragmentPath --value directapply-sync)"
  if [[ ! -f "$base" ]]; then
    echo "WARNING: directapply-sync unit not found; priority worker not installed" >&2
    return 0
  fi
  sed -e '/^ExecStart=/ s#sync-worker\.mjs#sync-worker.mjs --priority#' \
      -e '/^ExecStart=/ s#sync:worker#sync:priority#' \
      -e 's#^Description=.*#Description=ApplyStraight priority sync worker (grade A/B/C companies)#' \
      "$base" > "$PRIORITY_UNIT"
  if ! grep -q -- '--priority\|sync:priority' "$PRIORITY_UNIT"; then
    rm -f "$PRIORITY_UNIT"
    echo "WARNING: could not derive the priority worker unit from $base" >&2
    return 0
  fi
  systemctl daemon-reload
  systemctl enable directapply-sync-priority
  echo "Installed $PRIORITY_UNIT"
}
# Stop the workers, end any grade/tier refresh left running (its row locks
# would block the next one), then start them on the current release.
restart_sync() {
  echo "== Restarting sync workers"
  install_priority_unit
  systemctl stop directapply-sync-priority 2> /dev/null || true
  systemctl stop directapply-sync
  sudo -u postgres psql -X -q -d directapply -c \
    "select pg_terminate_backend(pid) from pg_stat_activity
      where usename = 'directapply_sync'
        and (query ilike '%refresh_company_tiers%' or query ilike '%refresh_company_grades%')" > /dev/null || true
  systemctl start directapply-sync
  systemctl is-active --quiet directapply-sync \
    && echo "Sync worker running on $(readlink -f "$BASE/current")" \
    || echo "WARNING: directapply-sync did not start; check: journalctl -u directapply-sync -n 50" >&2
  if [[ -f "$PRIORITY_UNIT" ]]; then
    systemctl start directapply-sync-priority
    systemctl is-active --quiet directapply-sync-priority \
      && echo "Priority worker running" \
      || echo "WARNING: directapply-sync-priority did not start; check: journalctl -u directapply-sync-priority -n 50" >&2
  fi
}
switch_to "$RELEASE"
if healthy "$HEALTH_URL"; then
  echo "Live: $RELEASE"
  restart_sync
  echo "$PREVIOUS" > "$BASE/previous-release"
  # The deploy scripts update themselves from the release that just went live.
  install -d -m 755 "$BASE/bin"
  install -m 755 "$RELEASE"/scripts/deploy/*.sh "$BASE/bin/"
  # Keep the live release and one backup (the one it replaced); remove the
  # rest so old copies do not fill the disk (Durga, 30 Dec 2026: "keep one
  # last one backup"). Any release can be rebuilt from its GitHub tag.
  for old in "$BASE"/releases/*; do
    [[ -d "$old" ]] || continue
    resolved="$(readlink -f "$old")"
    [[ "$resolved" == "$RELEASE" || "$resolved" == "$PREVIOUS" ]] && continue
    rm -rf -- "$old" && echo "Removed old release $(basename "$old")"
  done
  rm -f /var/tmp/release-*.tar.gz
else
  echo "Health check failed; switching back to $PREVIOUS" >&2
  switch_to "$PREVIOUS"
  # Older releases may not have /api/auth-options; the home page is enough.
  healthy "http://127.0.0.1:3000/" && echo "Back on $PREVIOUS" >&2
  exit 1
fi
