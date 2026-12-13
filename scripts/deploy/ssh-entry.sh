#!/usr/bin/env bash
# The only command the GitHub deploy key may run on scraper-1. Installed as
# /opt/directapply/bin/ssh-entry.sh and pinned in ~deploy/.ssh/authorized_keys:
#
#   restrict,command="sudo /opt/directapply/bin/ssh-entry.sh \"$SSH_ORIGINAL_COMMAND\"" ssh-ed25519 AAAA… github-deploy
#
# sudo drops SSH_ORIGINAL_COMMAND, so the requested action arrives as the
# single argument (split on spaces here, never evaluated):
#   deploy <release-id>    source tarball on stdin (gzip, at most 200 MB)
#   rollback [release-id]  previous release, or a named one
#   list                   releases, newest first
set -euo pipefail
BIN=/opt/directapply/bin
read -r -a ARGS <<< "${1:-}"
ACTION="${ARGS[0]:-}"
ID="${ARGS[1]:-}"
ID_PATTERN='^[0-9]{14}-[0-9a-f]{7,40}$'

case "$ACTION" in
  deploy)
    [[ "$ID" =~ $ID_PATTERN ]] || { echo "Bad release id." >&2; exit 2; }
    TARBALL="/var/tmp/applystraight-$ID.tar.gz"
    head -c 209715200 > "$TARBALL"
    gzip -t "$TARBALL" || { echo "Upload is not a gzip tarball." >&2; rm -f "$TARBALL"; exit 2; }
    status=0
    bash "$BIN/release.sh" "$ID" "$TARBALL" || status=$?
    rm -f "$TARBALL"
    exit "$status"
    ;;
  rollback)
    if [[ -n "$ID" ]]; then
      [[ "$ID" =~ $ID_PATTERN || "$ID" =~ ^[0-9]{14}$ ]] || { echo "Bad release id." >&2; exit 2; }
      exec bash "$BIN/rollback.sh" "$ID"
    fi
    exec bash "$BIN/rollback.sh"
    ;;
  list)
    exec bash "$BIN/rollback.sh" --list
    ;;
  *)
    echo "Allowed: deploy <release-id> | rollback [release-id] | list" >&2
    exit 2
    ;;
esac
