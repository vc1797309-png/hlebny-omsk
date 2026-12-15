#!/usr/bin/env bash
set -euo pipefail

ARTIFACT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ -f "$ARTIFACT_DIR/../../artifacts/hlebny-omsk/package.json" ]; then
  WORKSPACE_ROOT="$(cd "$ARTIFACT_DIR/../.." && pwd)"
else
  WORKSPACE_ROOT="$ARTIFACT_DIR"
fi
CACHE_DIR="$WORKSPACE_ROOT/.cache/hlebny-local"
DATA_DIR="$CACHE_DIR/data"
SOCKET="$CACHE_DIR/mysql.sock"
PID_FILE="$CACHE_DIR/mysql.pid"
PASSWORD_FILE="$CACHE_DIR/dev-secrets"
mkdir -p "$CACHE_DIR"
chmod 700 "$CACHE_DIR"

if [ ! -s "$PASSWORD_FILE" ]; then
  DB_PASS="$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')"
  ADMIN_PASSWORD="$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')"
  umask 077
  printf 'DB_PASS=%s\nADMIN_PASSWORD=%s\n' "$DB_PASS" "$ADMIN_PASSWORD" > "$PASSWORD_FILE"
fi

# This file lives under the ignored .cache directory and is never copied to dist.
# shellcheck disable=SC1090
EXTERNAL_DB_PASS="${DB_PASS:-}"
EXTERNAL_ADMIN_PASSWORD="${ADMIN_PASSWORD:-}"
source "$PASSWORD_FILE"
if [ -n "$EXTERNAL_DB_PASS" ]; then DB_PASS="$EXTERNAL_DB_PASS"; fi
if [ -n "$EXTERNAL_ADMIN_PASSWORD" ]; then ADMIN_PASSWORD="$EXTERNAL_ADMIN_PASSWORD"; fi

if [ ! -d "$DATA_DIR/mysql" ]; then
  mariadb-install-db \
    --datadir="$DATA_DIR" \
    --user="$(id -un)" \
    --auth-root-authentication-method=normal \
    --skip-test-db \
    >/dev/null
fi

if ! mariadb-admin --no-defaults --user=root --socket="$SOCKET" ping >/dev/null 2>&1; then
  mariadbd \
    --user="$(id -un)" \
    --datadir="$DATA_DIR" \
    --socket="$SOCKET" \
    --pid-file="$PID_FILE" \
    --bind-address=127.0.0.1 \
    --port=3306 \
    --skip-name-resolve \
    --log-error="$CACHE_DIR/mysql.log" &
  DB_PID=$!
  for attempt in $(seq 1 40); do
    if mariadb-admin --no-defaults --user=root --socket="$SOCKET" ping >/dev/null 2>&1; then
      break
    fi
    if ! kill -0 "$DB_PID" 2>/dev/null; then
      echo "MariaDB остановилась до запуска API. Проверьте .cache/hlebny-local/mysql.log." >&2
      exit 1
    fi
    sleep 0.5
  done
  if ! mariadb-admin --no-defaults --user=root --socket="$SOCKET" ping >/dev/null 2>&1; then
    echo "MariaDB не запустилась вовремя. Проверьте .cache/hlebny-local/mysql.log." >&2
    exit 1
  fi
  cleanup() {
    if [ -n "${DB_PID:-}" ] && kill -0 "$DB_PID" 2>/dev/null; then
      kill "$DB_PID" 2>/dev/null || true
      wait "$DB_PID" 2>/dev/null || true
    fi
  }
  trap cleanup EXIT INT TERM
fi

mariadb --no-defaults --user=root --socket="$SOCKET" --execute="
  CREATE DATABASE IF NOT EXISTS hlebny_omsk CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  CREATE USER IF NOT EXISTS 'hlebny_dev'@'127.0.0.1' IDENTIFIED BY '$DB_PASS';
  ALTER USER 'hlebny_dev'@'127.0.0.1' IDENTIFIED BY '$DB_PASS';
  GRANT ALL PRIVILEGES ON hlebny_omsk.* TO 'hlebny_dev'@'127.0.0.1';
  FLUSH PRIVILEGES;
"
mariadb --no-defaults --user=root --socket="$SOCKET" hlebny_omsk < "$ARTIFACT_DIR/database/schema.sql"

export DB_HOST=127.0.0.1
export DB_NAME=hlebny_omsk
export DB_USER=hlebny_dev
export DB_PASS
export ADMIN_PASSWORD
export DEMO_ACCOUNTS_ENABLED=true
export APP_ENV=development
DEFAULT_BASE_PATH="/"
if [ "$WORKSPACE_ROOT" != "$ARTIFACT_DIR" ]; then
  DEFAULT_BASE_PATH="/hlebny-omsk/"
fi
export APP_BASE_PATH="${BASE_PATH:-$DEFAULT_BASE_PATH}"
PHP_PORT="${PORT:-8000}"

echo "PHP API и локальная MariaDB готовы; API слушает порт ${PHP_PORT}."
php -S "0.0.0.0:${PHP_PORT}" -t "$ARTIFACT_DIR" "$ARTIFACT_DIR/api/router.php"
