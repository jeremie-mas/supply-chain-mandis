#!/bin/sh
# Démarrage du conteneur : schéma de la base à jour et fichiers statiques de l'admin, puis gunicorn.
set -e
python manage.py migrate --noinput
python manage.py collectstatic --noinput --verbosity 0
exec "$@"
