#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
STATE_DIR="${TMPDIR:-/tmp}/smartcollab-dev"
mkdir -p "$STATE_DIR"

if [[ -f "$ROOT_DIR/.env/gemini.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT_DIR/.env/gemini.env"
  set +a
fi

start_service() {
  local name="$1"
  local workdir="$2"
  shift 2
  local pidfile="$STATE_DIR/$name.pid"

  if [[ -s "$pidfile" ]] && kill -0 "$(cat "$pidfile")" 2>/dev/null; then
    printf '%-16s already running (pid %s)\n' "$name" "$(cat "$pidfile")"
    return
  fi

  (
    cd "$ROOT_DIR/$workdir"
    setsid "$@" >"$STATE_DIR/$name.log" 2>&1 </dev/null &
    echo "$!" > "$pidfile"
  )
  printf '%-16s started; log: %s/%s.log\n' "$name" "$STATE_DIR" "$name"
}

printf 'Starting SmartCollab services. Ensure MariaDB is running on localhost:3307.\n'

start_service auth auth-service/backend \
  env SPRING_DATASOURCE_URL='jdbc:mysql://localhost:3307/auth_db?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC&createDatabaseIfNotExist=true' \
      SPRING_DATASOURCE_USERNAME=root SPRING_DATASOURCE_PASSWORD= mvn spring-boot:run
start_service student student-service/backend \
  env SPRING_DATASOURCE_URL='jdbc:mysql://localhost:3307/student_db?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC&createDatabaseIfNotExist=true' \
      SPRING_DATASOURCE_USERNAME=root SPRING_DATASOURCE_PASSWORD= mvn spring-boot:run
start_service prof prof-service/backend \
  env SPRING_DATASOURCE_URL='jdbc:mysql://localhost:3307/prof_db?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC&createDatabaseIfNotExist=true' \
      SPRING_DATASOURCE_USERNAME=root SPRING_DATASOURCE_PASSWORD= mvn spring-boot:run
start_service admin admin-service/backend \
  env SPRING_DATASOURCE_URL='jdbc:mysql://localhost:3307/admin_db?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC&createDatabaseIfNotExist=true' \
      SPRING_DATASOURCE_USERNAME=root SPRING_DATASOURCE_PASSWORD= mvn spring-boot:run
start_service chat chat-service/backend \
  env SPRING_DATASOURCE_URL='jdbc:mysql://localhost:3307/chat_db?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC&createDatabaseIfNotExist=true' \
      SPRING_DATASOURCE_USERNAME=root SPRING_DATASOURCE_PASSWORD= mvn spring-boot:run
start_service gateway gateway-service/backend mvn spring-boot:run

start_service front frontend node node_modules/vite/bin/vite.js

printf '\nApplication: http://localhost:5173  (login, puis espace selon le rôle : admin / professeur / étudiant)\n'
printf 'Logs and PID files: %s\n' "$STATE_DIR"
