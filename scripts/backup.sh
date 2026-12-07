#!/bin/sh
# Database backup script for the db-backup container.
# Runs an initial dump on start, then repeats every BACKUP_INTERVAL_SECONDS.
# Old backups beyond BACKUP_RETENTION_DAYS are removed.
#
# Output format: pg_dump -Fc (custom format, compressed) — restore with
#   pg_restore -d <db> <backup-file>
# NOT gunzip: the -Fc format is not a plain SQL stream.

set -eu

BACKUP_INTERVAL=${BACKUP_INTERVAL_SECONDS:-86400}  # default: 24 hours
RETENTION_DAYS=${BACKUP_RETENTION_DAYS:-30}
BACKUP_DIR=${BACKUP_DIR:-/backups}

echo "[backup] Starting backup loop (interval: ${BACKUP_INTERVAL}s, retention: ${RETENTION_DAYS} days)"

while true; do
  TIMESTAMP=$(date -u +%Y%m%d_%H%M%S)
  BACKUP_FILE="${BACKUP_DIR}/db_${TIMESTAMP}.dump"
  TMP_FILE="${BACKUP_FILE}.partial"

  echo "[backup] Dumping database to ${BACKUP_FILE}"
  # Write to a partial file first: a failed dump never leaves a corrupt
  # backup that looks valid. pg_dump failure aborts the script (set -e).
  if pg_dump --format=custom --file="$TMP_FILE" "$PGDATABASE"; then
    mv "$TMP_FILE" "$BACKUP_FILE"

    # Smoke test: pg_restore --list reads the archive TOC without restoring.
    if pg_restore --list "$BACKUP_FILE" > /dev/null; then
      SIZE=$(ls -lh "$BACKUP_FILE" | awk '{print $5}')
      echo "[backup] Backup complete (${SIZE}) and verified"
    else
      echo "[backup] ERROR: dump verification failed for ${BACKUP_FILE}" >&2
      rm -f "$BACKUP_FILE"
    fi
  else
    echo "[backup] ERROR: pg_dump failed" >&2
    rm -f "$TMP_FILE"
  fi

  # Remove backups older than retention period
  find "$BACKUP_DIR" -name "db_*.dump" -mtime +"$RETENTION_DAYS" -delete 2>/dev/null || true
  echo "[backup] Cleaned up backups older than ${RETENTION_DAYS} days"

  sleep "$BACKUP_INTERVAL"
done