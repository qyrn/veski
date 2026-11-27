#!/usr/bin/env bash
set -euo pipefail

project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
unit_dir="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
node_path="$(command -v node)"

command -v yt-dlp >/dev/null || { echo "yt-dlp is missing" >&2; exit 1; }
command -v deno >/dev/null || echo "warning: deno is missing, yt-dlp needs it to solve YouTube challenges" >&2
node -e 'const [major, minor] = process.versions.node.split(".").map(Number); process.exit(major > 23 || (major === 23 && minor >= 6) ? 0 : 1)' \
  || { echo "Node 23.6 or newer is required to run the server" >&2; exit 1; }

mkdir -p "$unit_dir"
cat > "$unit_dir/veski.service" <<UNIT
[Unit]
Description=Veski local yt-dlp stream server

[Service]
WorkingDirectory=$project_dir
ExecStart=$node_path server/main.ts
Restart=on-failure
RestartSec=3

[Install]
WantedBy=default.target
UNIT

systemctl --user daemon-reload
systemctl --user enable --now veski.service
systemctl --user --no-pager status veski.service | head -5
