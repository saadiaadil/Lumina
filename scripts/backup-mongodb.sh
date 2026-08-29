#!/usr/bin/env sh
set -eu
if [ -z "${MONGODB_URI:-}" ]; then echo "MONGODB_URI is required" >&2; exit 1; fi
BACKUP_DIR="${BACKUP_DIR:-./backups}"
mkdir -p "$BACKUP_DIR"
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
mongodump --uri="$MONGODB_URI" --db="${MONGODB_DB:-lumina}" --archive="$BACKUP_DIR/lumina-$STAMP.archive" --gzip
find "$BACKUP_DIR" -type f -name 'lumina-*.archive' -mtime +"${BACKUP_RETENTION_DAYS:-14}" -delete
echo "Backup created: $BACKUP_DIR/lumina-$STAMP.archive"
