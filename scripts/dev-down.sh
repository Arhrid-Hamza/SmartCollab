#!/usr/bin/env bash
set -euo pipefail

STATE_DIR="${TMPDIR:-/tmp}/smartcollab-dev"
for name in front-prof front-student front-admin front-auth gateway admin prof student auth; do
  pidfile="$STATE_DIR/$name.pid"
  [[ -s "$pidfile" ]] || continue
  pid="$(cat "$pidfile")"
  if kill -0 "$pid" 2>/dev/null; then
    kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
    printf '%-16s stopped\n' "$name"
  fi
  rm -f "$pidfile"
done
printf 'MySQL is left running. Stop it separately with docker compose -f docker/docker-compose.yml down\n'
