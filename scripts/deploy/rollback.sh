#!/usr/bin/env bash
# Switches ApplyStraight back to an earlier release on scraper-1.
#
#   sudo bash rollback.sh              # the release before the last deploy
#   sudo bash rollback.sh <release-id> # a named folder under releases/
#   sudo bash rollback.sh --list       # show releases, newest first
#
# Code only: the database is not restored. Migrations are additive, so older
# code keeps working. To restore data too, use a dump in
# /opt/directapply/db-backups with pg_restore (stop directapply-web and
# directapply-sync first).
set -euo pipefail
BASE=/opt/directapply
[[ $EUID -eq 0 ]] || { echo "Run with sudo." >&2; exit 1; }

if [[ "${1:-}" == "--list" ]]; then
  echo "Live: $(readlink -f "$BASE/current")"
  ls -1t "$BASE/releases"
  exit 0
fi

if [[ -n "${1:-}" ]]; then
  TARGET="$BASE/releases/$1"
else
  TARGET="$(cat "$BASE/previous-release")"
fi
[[ -d "$TARGET" && -d "$TARGET/dist" ]] || { echo "Not a built release: $TARGET" >&2; exit 1; }

CURRENT="$(readlink -f "$BASE/current")"
ln -sfn "$TARGET" "$BASE/current.next"
mv -Tf "$BASE/current.next" "$BASE/current"
systemctl restart directapply-web
for _ in $(seq 1 30); do
  if curl -fsS --max-time 5 http://127.0.0.1:3000/api/auth-options > /dev/null \
    || curl -fsS --max-time 5 http://127.0.0.1:3000/ > /dev/null; then
    echo "$CURRENT" > "$BASE/previous-release"
    echo "Live: $TARGET (was $CURRENT)"
    # Put the sync workers on the same code (see release.sh restart_sync).
    systemctl stop directapply-sync-priority 2> /dev/null || true
    systemctl stop directapply-sync
    sudo -u postgres psql -X -q -d directapply -c \
      "select pg_terminate_backend(pid) from pg_stat_activity
        where usename = 'directapply_sync'
          and (query ilike '%refresh_company_tiers%' or query ilike '%refresh_company_grades%')" > /dev/null || true
    systemctl start directapply-sync
    # Releases before 15 Dec have no priority lane: there --priority would be
    # ignored and it would run as a second full worker, so leave it stopped.
    if grep -q -- '--priority' "$TARGET/scripts/sync-worker.mjs" 2> /dev/null; then
      systemctl start directapply-sync-priority 2> /dev/null || true
    fi
    exit 0
  fi
  sleep 2
done
echo "Web service did not answer after switching to $TARGET" >&2
exit 1
