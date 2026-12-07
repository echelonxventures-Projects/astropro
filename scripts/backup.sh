#!/bin/sh
# Database backup script for the db-backup container.
# Runs an initial dump on start, then repeats every BACKUP_INTERVAL_SECONDS.
# Old backups beyond BACKUP_RETENTION_DAYS are removed.

set -e

BACKUP_INTERVAL=${BACKUP_INTERVAL_SECONDS:-86400}  # default: 24 hours
RETENTION_DAYS=${BACKUP_RETENTION_DAYS:-30}
BACKUP_DIR=${BACKUP_DIR:-/backups}

echo "[backup] Starting backup loop (interval: ${BACKUP_INTERVAL}s, retention: ${RETENTION_DAYS} days)"

while true; do
  TIMESTAMP=$(date -u +%Y%m%d_%H%M%S)
  BACKUP_FILE="${BACKUP_DIR}/db_${TIMESTAMP}.sql.gz"

  echo "[backup] Dumping database to ${BACKUP_FILE}"
  pg_dump -Fc "$PGDATABASE" | gzip > "$BACKUP_FILE"

  SIZE=$(ls -lh "$BACKUP_FILE" | awk '{print $5}')
  echo "[backup] Backup complete (${SIZE})"

  # Remove backups older than retention period
  find "$BACKUP_DIR" -name "db_*.sql.gz" -mtime +"$RETENTION_DAYS" -delete 2>/dev/null || true
  echo "[backup] Cleaned up backups older than ${RETENTION_DAYS} days"

  sleep "$BACKUP_INTERVAL"
done