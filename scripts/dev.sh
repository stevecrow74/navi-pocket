#!/bin/sh
# Start the mock Subsonic server and Navi Pocket side-by-side for development.
set -eu
cd "$(dirname "$0")/.."
MOCK_PORT="${MOCK_PORT:-4533}"
APP_PORT="${APP_PORT:-8765}"
python3 scripts/mock_subsonic.py --port "$MOCK_PORT" --user demo --password demo &
MOCK_PID=$!
trap 'kill "$MOCK_PID" 2>/dev/null || true' EXIT INT TERM
NAVI_POCKET_PORT="$APP_PORT" python3 -m navi_pocket.desktop "$@"
