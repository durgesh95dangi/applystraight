#!/usr/bin/env bash
# Save the free Google AI Studio key for the AI role check and turn it on.
# Run on the server: ssh -t scraper-1 sudo bash /opt/directapply/current/scripts/deploy/set-gemini-key.sh
# The key is read without showing it, kept only in /etc/directapply/worker.env
# (owner-only), and never printed. Restarts the two sync workers.
set -euo pipefail
env_file=/etc/directapply/worker.env
[[ $EUID -eq 0 ]] || { echo "Run with sudo." >&2; exit 1; }
[[ -f $env_file ]] || { echo "$env_file not found." >&2; exit 1; }
read -rsp "Paste the Gemini API key, then press Enter: " key
echo
[[ $key =~ ^[A-Za-z0-9._-]{20,200}$ ]] || { echo "That does not look like an API key. Nothing changed." >&2; exit 1; }
cp -p "$env_file" "$env_file.bak-$(date -u +%Y%m%d%H%M%S)-gemini"
tmp=$(mktemp)
grep -vE '^(ROLE_AI_CLASSIFIER|ROLE_AI_PROVIDER|GEMINI_API_KEY)=' "$env_file" > "$tmp" || true
printf 'ROLE_AI_CLASSIFIER=on\nROLE_AI_PROVIDER=gemini\nGEMINI_API_KEY=%s\n' "$key" >> "$tmp"
chmod --reference="$env_file" "$tmp"
chown --reference="$env_file" "$tmp"
mv "$tmp" "$env_file"
unset key
systemctl restart directapply-sync directapply-sync-priority
echo "Saved. The AI role check is on."
