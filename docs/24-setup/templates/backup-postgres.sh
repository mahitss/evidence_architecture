#!/usr/bin/env bash
# =============================================================================
# Daily Encrypted PostgreSQL + Evidence Off-Site Backup Script
# Install path: /opt/casefiles/bin/backup-postgres.sh (chmod 750, casefiles:casefiles)
# Cron entry (/etc/cron.d/casefiles-backup):
#   0 3 * * * casefiles /opt/casefiles/bin/backup-postgres.sh >> /var/log/casefiles-backup.log 2>&1
#
# Required environment file: /etc/casefiles/backup.env (chmod 600, owned by casefiles)
#   DATABASE_URL="postgres://casefiles_app:CHANGE_ME_DB_APP_PASSWORD@127.0.0.1:5432/casefiles_prod?sslmode=disable"
#   AGE_RECIPIENT="age1CHANGE_ME_PUBLIC_KEY_ONLY"
#   RCLONE_REMOTE="offsite:casefiles-prod-backups"
#   EVIDENCE_DIR="/var/lib/casefiles/evidence"
#
# Refs: ADR-020, docs/10-security/SECURITY_ARCHITECTURE.md (Threat T7)
# =============================================================================

set -euo pipefail
umask 077

BACKUP_ENV="${BACKUP_ENV:-/etc/casefiles/backup.env}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/casefiles}"
LOCAL_RETENTION_DAYS="${LOCAL_RETENTION_DAYS:-7}"
REMOTE_RETENTION_DAYS="${REMOTE_RETENTION_DAYS:-30}"

if [[ ! -f "${BACKUP_ENV}" ]]; then
  echo "[ERROR] $(date -u +%FT%TZ) Missing backup config file: ${BACKUP_ENV}" >&2
  exit 1
fi

# shellcheck disable=SC1090
source "${BACKUP_ENV}"

: "${DATABASE_URL:?DATABASE_URL must be set in ${BACKUP_ENV}}"
: "${AGE_RECIPIENT:?AGE_RECIPIENT (age public key) must be set in ${BACKUP_ENV}}"
: "${RCLONE_REMOTE:?RCLONE_REMOTE (e.g. offsite:bucket-name) must be set in ${BACKUP_ENV}}"
EVIDENCE_DIR="${EVIDENCE_DIR:-/var/lib/casefiles/evidence}"

mkdir -p "${BACKUP_DIR}"
TIMESTAMP="$(date -u +%Y%m%d_%H%M%S)"
RAW_DUMP="${BACKUP_DIR}/casefiles_${TIMESTAMP}.dump"
ENC_DUMP="${RAW_DUMP}.age"

cleanup() {
  rm -f "${RAW_DUMP}"
}
trap cleanup EXIT

echo "[INFO] $(date -u +%FT%TZ) Starting PostgreSQL backup -> ${ENC_DUMP}"

# 1. Logical consistent dump in PostgreSQL custom compressed format
pg_dump --format=custom --compress=9 --no-owner --dbname="${DATABASE_URL}" --file="${RAW_DUMP}"

# 2. Encrypt with age public key (private key stays OFFLINE in founder password manager)
age -r "${AGE_RECIPIENT}" -o "${ENC_DUMP}" "${RAW_DUMP}"
rm -f "${RAW_DUMP}"

# 3. Verify encrypted file is non-empty
if [[ ! -s "${ENC_DUMP}" ]]; then
  echo "[ERROR] $(date -u +%FT%TZ) Encrypted dump is empty: ${ENC_DUMP}" >&2
  exit 1
fi

# 4. Upload encrypted DB dump to off-site S3-compatible bucket (R2 / B2)
rclone copyto "${ENC_DUMP}" "${RCLONE_REMOTE}/db/casefiles_${TIMESTAMP}.dump.age"

# 5. Mirror immutable evidence PDFs off-site (append-only copy; never --delete blindly)
if [[ -d "${EVIDENCE_DIR}" ]]; then
  rclone copy "${EVIDENCE_DIR}" "${RCLONE_REMOTE}/evidence"
fi

# 6. Prune local backups older than LOCAL_RETENTION_DAYS
find "${BACKUP_DIR}" -type f -name 'casefiles_*.dump.age' -mtime "+${LOCAL_RETENTION_DAYS}" -delete

# 7. Prune remote DB dumps older than REMOTE_RETENTION_DAYS
rclone delete --min-age "${REMOTE_RETENTION_DAYS}d" "${RCLONE_REMOTE}/db"

echo "[INFO] $(date -u +%FT%TZ) Backup completed successfully: casefiles_${TIMESTAMP}.dump.age"
