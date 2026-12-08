#!/bin/sh
# Sauvegarde quotidienne : base PostgreSQL et fichiers (avatars, documents, photos).
# À lancer depuis le dossier deploy/ (cron conseillé, voir docs/deploiement.md).
# Les archives des 14 derniers jours sont gardées dans deploy/backups/.
set -e
cd "$(dirname "$0")"
mkdir -p backups
stamp=$(date +%Y-%m-%d_%H%M)
docker compose exec -T db pg_dump -U mandis -d mandis --format=custom > "backups/db_$stamp.dump"
docker compose exec -T backend tar -czf - -C /data files > "backups/files_$stamp.tar.gz"
find backups -type f -mtime +14 -delete
echo "Sauvegarde terminée : backups/db_$stamp.dump, backups/files_$stamp.tar.gz"
