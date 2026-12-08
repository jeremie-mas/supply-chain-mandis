#!/bin/sh
# Sauvegarde quotidienne : base PostgreSQL et fichiers (avatars, documents, photos).
# Cron conseillé, voir docs/deploiement.md. Les archives des 14 derniers jours sont gardées.
#   COMPOSE_DIR : dossier d'où lancer docker compose (par défaut : celui du script, deploy/)
#   BACKUP_DIR  : dossier des archives (par défaut : backups/ dans COMPOSE_DIR)
# Exemple avec la structure /opt/mandis :
#   COMPOSE_DIR=/opt/mandis BACKUP_DIR=/opt/mandis/backups /opt/mandis/frontend/deploy/backup.sh
set -e
cd "${COMPOSE_DIR:-$(dirname "$0")}"
dir="${BACKUP_DIR:-backups}"
mkdir -p "$dir"
stamp=$(date +%Y-%m-%d_%H%M)
docker compose exec -T db pg_dump -U mandis -d mandis --format=custom > "$dir/db_$stamp.dump"
docker compose exec -T backend tar -czf - -C /data files > "$dir/files_$stamp.tar.gz"
find "$dir" -type f \( -name 'db_*.dump' -o -name 'files_*.tar.gz' \) -mtime +14 -delete
echo "Sauvegarde terminée : $dir/db_$stamp.dump, $dir/files_$stamp.tar.gz"
