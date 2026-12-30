#!/usr/bin/env bash
# Starts the backend and the website together. Ctrl+C stops both.
cd "$(dirname "$0")" || exit 1
trap 'kill 0' EXIT

(cd polyschema-be && uv run fastapi dev src/polyschema_be/main.py) &
(cd polyschema-fe && bun dev) &
wait -n
