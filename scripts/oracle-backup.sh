#!/usr/bin/env bash
set -euo pipefail

# Backup Postgres database and uploaded product images on the Oracle VM.
# Keeps the last 14 days of backups in /opt/mehar-backups.

DEPLOY_PATH="${DEPLOY_PATH:-/opt/mehar-for-eyes}"
ENV_FILE="${ENV_FILE:-.env.oracle}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.oracle.yml}"
BACKUP_ROOT="${BACKUP_ROOT:-/opt/mehar-backups}"
STAMP="$(date +%Y%m%d-%H%M%S)"
TARGET_DIR="${BACKUP_ROOT}/${STAMP}"

cd "${DEPLOY_PATH}"
mkdir -p "${TARGET_DIR}"

set -a
# shellcheck disable=SC1090
source "${ENV_FILE}"
set +a

PG_USER="${POSTGRES_USER:-mehar}"
PG_DB="${POSTGRES_DB:-mehar}"

echo "==> Backing up Postgres (${PG_DB}) to ${TARGET_DIR}/db.sql.gz"
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T postgres \
  pg_dump -U "${PG_USER}" -d "${PG_DB}" --clean --if-exists | gzip > "${TARGET_DIR}/db.sql.gz"

echo "==> Backing up /data/uploads volume to ${TARGET_DIR}/uploads.tar.gz"
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T api \
  tar -czf - -C /data/uploads . > "${TARGET_DIR}/uploads.tar.gz"

echo "==> Pruning backups older than 14 days"
find "${BACKUP_ROOT}" -mindepth 1 -maxdepth 1 -type d -mtime +14 -exec rm -rf {} +

echo "Backup finished: ${TARGET_DIR}"
