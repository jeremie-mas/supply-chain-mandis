# Déploiement en production (VPS + Docker)

Choix du 2026-12-08 : un serveur Linux avec Docker Compose. Trois conteneurs :

| Service | Rôle |
|---|---|
| `db` | PostgreSQL 16 (volume `db-data`) |
| `backend` | Django + gunicorn : API PostgREST, authentification, fichiers, temps réel, assistant IA. Au démarrage, applique les migrations et prépare les fichiers statiques de l'admin |
| `web` | Caddy : sert le front (build Vite), transmet `/api`, `/rest`, `/storage`, `/realtime` et `/admin` à Django, et obtient le certificat HTTPS (Let's Encrypt) tout seul. Sert aussi l'app mobile Flutter en version web sur `/m/` |

Les fichiers déposés (avatars, documents, photos) sont dans le volume `files` du serveur. Ils ne sont
jamais servis directement : tout passe par `/storage/v1`, qui applique les règles d'accès.

## 1. Prérequis

- Un VPS Linux (Ubuntu 24.04 LTS conseillé), avec au moins 2 vCPU, 4 Go de RAM et 40 Go de disque.
- Un nom de domaine dont l'enregistrement DNS A (et AAAA si IPv6) pointe vers le serveur.
- Les ports 80 et 443 ouverts (pare-feu de l'hébergeur et `ufw`).
- Docker Engine et le plugin Compose : https://docs.docker.com/engine/install/ubuntu/
- Un compte Brevo (SMTP) pour les emails, et une clé Gemini si l'assistant IA doit fonctionner.

## 2. Installation

```sh
git clone <dépôt> mandis && cd mandis/deploy
cp .env.example .env                  # DOMAIN, POSTGRES_PASSWORD
cp backend.env.example backend.env    # SECRET_KEY, admin, Brevo, Gemini
nano .env backend.env
docker compose up -d --build
docker compose ps                     # les trois services doivent être « healthy » / « running »
```

Pour générer les secrets (`POSTGRES_PASSWORD`, `SECRET_KEY`, `SEED_ADMIN_PASSWORD`) :

```sh
python3 -c "import secrets; print(secrets.token_urlsafe(50))"
```

Le certificat HTTPS est demandé au premier démarrage. Le domaine doit donc déjà pointer vers le serveur.


### Derrière un nginx existant

Si un nginx du serveur occupe déjà les ports 80 et 443 (autres sites, certificat Certbot), on ne laisse pas
Caddy les prendre : il écoute en HTTP sur `127.0.0.1:3001` et nginx lui transmet tout le trafic du domaine.
Dans `deploy/.env`, en plus de `DOMAIN` et `POSTGRES_PASSWORD` :

```sh
CADDY_SITE=:80                  # pas de certificat côté Caddy : nginx s'en charge
TRUSTED_PROXIES=private_ranges  # Caddy croit nginx sur le protocole d'origine (https)
HTTP_PORT=127.0.0.1:3001        # joignable uniquement depuis le serveur
HTTPS_PORT=127.0.0.1:3443       # inutilisé dans ce mode
```

Côté nginx, un seul `location /` vers `127.0.0.1:3001`, avec les en-têtes `X-Forwarded-Proto` et WebSocket :
modèle complet dans `deploy/nginx-proxy.conf.example`. Après modification : `sudo nginx -t && sudo systemctl reload nginx`.
Sans `X-Forwarded-Proto: https`, Django redirigerait vers HTTPS en boucle.

### Piloter depuis un dossier parent (structure `/opt/mandis`)

Pour garder `docker-compose.yml` et `.env` à la racine d'un dossier serveur, avec le dépôt cloné dedans :

```
/opt/mandis/
├── docker-compose.yml   ← copie de deploy/racine.docker-compose.yml.example (inclut frontend/deploy/docker-compose.yml)
├── .env                 ← toutes les variables : celles de deploy/.env.example et de deploy/backend.env.example
├── frontend/            ← clone du dépôt
├── backend -> frontend/backend   (lien symbolique facultatif, pour retrouver le code Django à cet endroit)
├── logs/
└── backups/             ← sauvegardes
```

Dans `/opt/mandis/.env`, ajouter `BACKEND_ENV_FILE=/opt/mandis/.env` : le backend lit alors ses secrets
(SECRET_KEY, admin, Brevo, Gemini) dans ce même fichier. Toutes les commandes se lancent depuis `/opt/mandis`
(`docker compose up -d --build`, `docker compose ps`, `docker compose logs -f backend`). Mise à jour :
`git -C frontend pull && docker compose up -d --build`. Sauvegarde :
`COMPOSE_DIR=/opt/mandis BACKUP_DIR=/opt/mandis/backups /opt/mandis/frontend/deploy/backup.sh`.
## 3. Données de départ et premier administrateur

```sh
docker compose exec backend python manage.py seed_data
```

Cette commande crée les pays, les produits du catalogue, les prix, les accès aux modules par rôle et le
compte administrateur `SEED_ADMIN_EMAIL`, avec le mot de passe `SEED_ADMIN_PASSWORD`. Ensuite :

1. Connectez-vous sur `https://<DOMAIN>` avec ce compte, puis changez son mot de passe (Mon profil).
2. Retirez `SEED_ADMIN_PASSWORD` de `backend.env`.
3. Créez les comptes depuis **Utilisateurs** : « Inviter » envoie un email (Brevo) qui permet à la personne
   de choisir son mot de passe. Les données Supabase ne sont pas reprises : chaque compte est créé ici.

## 4. Vérifications après installation (recette)

- `https://<DOMAIN>/healthz` répond `{"status": "ok", "database": true}`.
- Un compte de chaque rôle se connecte et voit les menus attendus.
- Le circuit complet fonctionne : commande, validations DO puis ventes, paiement, validation comptable,
  expédition, confirmation de livraison avec photo, puis abonnement avec photo.
- Un email d'invitation arrive (sinon, vérifiez les identifiants Brevo et `docker compose logs backend`).
- Une notification apparaît en moins de 3 secondes chez le destinataire (temps réel).
- Une fois le HTTPS validé : `SECURE_HSTS_SECONDS=31536000` dans `backend.env`, puis
  `docker compose up -d`.

## 5. Sauvegardes

`deploy/backup.sh` sauvegarde la base (`pg_dump`) et les fichiers dans `deploy/backups/`, et garde
14 jours d'archives. Cron conseillé (tous les jours à 2 h) :

```sh
chmod +x /chemin/mandis/deploy/backup.sh
crontab -e
0 2 * * * /chemin/mandis/deploy/backup.sh >> /var/log/mandis-backup.log 2>&1
```

Copiez aussi ces archives hors du serveur (stockage de l'hébergeur, rclone…) : une sauvegarde restée sur
la machine sauvegardée ne protège pas d'une perte du serveur.

Restauration :

```sh
docker compose exec -T db pg_restore -U mandis -d mandis --clean --if-exists < backups/db_<date>.dump
docker compose exec -T backend tar -xzf - -C /data < backups/files_<date>.tar.gz
```

### Application mobile sur iPhone (`/m/`)

L'image `web` construit aussi l'app Flutter du dossier `mobile/` en version web et la sert sur
`https://<domaine>/m/`, avec la même API (même domaine, pas de CORS à régler). Sur iPhone : ouvrir cette
adresse dans Safari, puis Partager → « Sur l'écran d'accueil ». L'app s'ouvre ensuite en plein écran
comme une application. La page de connexion du site propose ce lien aux visiteurs sur iPhone.

Le premier build de l'image télécharge l'image Flutter (environ 2 Go) : prévoir l'espace disque.

## 6. Mises à jour

```sh
cd mandis && git pull
cd deploy && docker compose up -d --build   # migrations appliquées automatiquement au démarrage
docker image prune -f
```

## 7. Exploitation

- Journaux : `docker compose logs -f backend` (ou `web`, `db`).
- Console Django : `docker compose exec backend python manage.py shell`.
- Administration Django : `https://<DOMAIN>/admin/` (compte staff). La documentation de l'API,
  `/api/docs/swagger/`, est réservée aux comptes staff en production.
- Le journal du temps réel (`realtime_changes`) se purge tout seul : il garde 15 minutes de changements.

## 8. Répétition locale

Le même `docker-compose.yml` tourne sur un poste de développement, avec `DOMAIN=localhost` et d'autres ports
(`HTTP_PORT=8081`, `HTTPS_PORT=8444`). Caddy utilise alors un certificat local, que le navigateur signale comme
non reconnu : c'est attendu.
