#!/usr/bin/env bash
# Starts the backend and the website together. Ctrl+C stops both.
cd "$(dirname "$0")" || exit 1
trap 'trap - EXIT; kill 0' EXIT

(cd polyschema-be && uv run fastapi dev src/polyschema_be/main.py) &
(cd polyschema-fe && bun dev) &

# If one of them stops, stop the other too.
wait -n
