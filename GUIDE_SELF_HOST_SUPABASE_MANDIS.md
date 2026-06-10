# Guide d'installation — Self-hosting Supabase pour MANDIS (Hostinger)

> Guide pas-à-pas pour déployer le backend Supabase auto-hébergé et le frontend
> MANDIS sur un VPS Hostinger KVM 2 (Ubuntu 24.04 LTS).
> Sous-domaines visés : `supply.mandisafrica.pro` (frontend) et `api.mandisafrica.pro` (backend).

⚠️ **Important** : les noms exacts des variables du fichier `.env` Supabase évoluent
selon la version. Réfère-toi toujours au `.env.example` livré avec la version que tu
clones. Ce guide donne la marche à suivre et les variables clés ; adapte-les à ta version.

---

## 0. Prérequis

- VPS Hostinger KVM 2 (2 vCPU, 8 Go RAM, 100 Go NVMe), Ubuntu Server 24.04 LTS.
- Un nom de domaine (`mandisafrica.pro`) avec accès à la zone DNS.
- Un fournisseur SMTP (ex. Brevo, Mailgun, Resend, Amazon SES) pour les e-mails d'authentification.
- La clé `mandis_API_KEY` de la passerelle IA (`ai.gateway.mandis.dev`) pour l'Assistant IA.
- Le code du frontend MANDIS et le dossier `supabase/migrations` + `supabase/functions`.

### Configuration DNS (à faire en premier — la propagation prend du temps)

| Type | Nom | Valeur |
|------|-----|--------|
| A | `supply` | IP publique du VPS |
| A | `api` | IP publique du VPS |
| A | `studio` (optionnel) | IP publique du VPS |

---

## 1. Préparer et sécuriser le serveur

Connexion initiale en root, puis durcissement de base.

```bash
ssh root@IP_DU_VPS

# Mises à jour
apt update && apt upgrade -y

# Créer un utilisateur non-root avec sudo
adduser deploy
usermod -aG sudo deploy

# Pare-feu : n'ouvrir que SSH, HTTP, HTTPS
apt install -y ufw
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw enable

# Protection anti-bruteforce SSH
apt install -y fail2ban
systemctl enable --now fail2ban
```

> Ne PAS ouvrir les ports 5432 (Postgres) ni 8000 (Kong) sur le pare-feu :
> ils ne doivent jamais être exposés publiquement. On y accède via Nginx (443) uniquement.

Bascule sur l'utilisateur `deploy` pour la suite :

```bash
su - deploy
```

---

## 2. Installer Docker et Docker Compose

```bash
# Docker (script officiel)
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# Autoriser l'utilisateur deploy à utiliser Docker sans sudo
sudo usermod -aG docker deploy
newgrp docker

# Vérifier
docker --version
docker compose version
```

---

## 3. Récupérer la pile Supabase

```bash
# Cloner uniquement le dossier docker du dépôt Supabase
git clone --depth 1 https://github.com/supabase/supabase
cd supabase/docker

# Copier le modèle d'environnement
cp .env.example .env
```

Le dossier `docker/` contient le `docker-compose.yml` qui orchestre toute la pile :
PostgreSQL, Auth (GoTrue), PostgREST, Realtime, Storage, Kong (passerelle), Studio,
Edge Functions (Deno), et utilitaires.

---

## 4. Générer les secrets et configurer le `.env`

### 4.1 Générer les secrets de base

```bash
# Mot de passe Postgres et JWT secret (32+ caractères)
openssl rand -base64 32   # → POSTGRES_PASSWORD
openssl rand -base64 32   # → JWT_SECRET
openssl rand -base64 64   # → SECRET_KEY_BASE (si requis par ta version)
openssl rand -base64 32   # → VAULT_ENC_KEY (si requis par ta version)
```

### 4.2 Générer ANON_KEY et SERVICE_ROLE_KEY

Ces deux clés sont des **JWT signés avec ton `JWT_SECRET`**. Génère-les avec l'outil
officiel : page « Self-Hosting → Generate API Keys » de la documentation Supabase
(tu y colles ton `JWT_SECRET`, elle te renvoie `anon` et `service_role`).
Reporte ensuite ces valeurs dans `.env`.

### 4.3 Renseigner le `.env`

Éditer avec `nano .env` et définir au minimum :

```ini
############ Secrets ############
POSTGRES_PASSWORD=<le mot de passe généré>
JWT_SECRET=<le jwt secret généré>
ANON_KEY=<le jwt anon généré>
SERVICE_ROLE_KEY=<le jwt service_role généré>
DASHBOARD_USERNAME=admin
DASHBOARD_PASSWORD=<mot de passe fort pour Studio>

############ URLs publiques ############
SITE_URL=https://supply.mandisafrica.pro
API_EXTERNAL_URL=https://api.mandisafrica.pro
SUPABASE_PUBLIC_URL=https://api.mandisafrica.pro

############ SMTP (auth e-mails) ############
SMTP_HOST=<smtp du fournisseur>
SMTP_PORT=587
SMTP_USER=<identifiant smtp>
SMTP_PASS=<mot de passe smtp>
SMTP_SENDER_NAME=MANDIS
SMTP_ADMIN_EMAIL=no-reply@mandisafrica.pro

############ Inscriptions ############
DISABLE_SIGNUP=true   # les comptes sont créés par l'admin, pas en auto-inscription
```

> Le SMTP est indispensable : sans lui, les invitations d'utilisateurs
> (`admin-invite-user`) et les réinitialisations de mot de passe ne partent pas.

---

## 5. Démarrer la pile

```bash
docker compose pull
docker compose up -d

# Vérifier que tous les conteneurs sont "healthy"
docker compose ps
```

La passerelle Kong écoute en interne sur le port `8000`. On ne l'expose pas
directement : Nginx fera le pont en HTTPS (étape 7).

---

## 6. Mettre Nginx + HTTPS devant le backend

```bash
sudo apt install -y nginx certbot python3-certbot-nginx
```

Créer `/etc/nginx/sites-available/api.mandisafrica.pro` :

```nginx
server {
  server_name api.mandisafrica.pro;

  location / {
    proxy_pass http://localhost:8000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    # Nécessaire pour le temps réel (WebSocket)
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
  }
}
```

Activer le site et obtenir le certificat SSL :

```bash
sudo ln -s /etc/nginx/sites-available/api.mandisafrica.pro /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d api.mandisafrica.pro   # HTTPS + renouvellement auto
```

> Studio (l'interface d'admin) est accessible via Kong mais protégé par
> `DASHBOARD_USERNAME`/`DASHBOARD_PASSWORD`. Restreins-y l'accès (IP de confiance
> ou tunnel SSH), ne l'expose pas librement.

---

## 7. Appliquer les migrations de la base MANDIS

Copie le dossier `supabase/migrations` du projet sur le serveur, puis applique
les fichiers SQL dans l'ordre chronologique sur la base Postgres du conteneur.

```bash
# Depuis la machine, copier les migrations vers le VPS
scp -r supabase/migrations deploy@IP_DU_VPS:/home/deploy/migrations

# Sur le VPS : appliquer chaque migration dans l'ordre
cd /home/deploy/migrations
for f in $(ls *.sql | sort); do
  echo ">> $f"
  docker compose -f /home/deploy/supabase/docker/docker-compose.yml \
    exec -T db psql -U postgres -d postgres < "$f"
done
```

> Vérifie qu'aucune migration ne renvoie d'erreur. L'ordre chronologique est
> garanti par les préfixes de date des fichiers (ex. `20260605130000_vouchers.sql`).
> N'oublie pas la migration `20260608120000_assistant_module_access.sql`.

---

## 8. Déployer les Edge Functions

La pile self-hosted inclut un service `functions` (runtime Deno) qui sert les
fonctions placées dans `supabase/docker/volumes/functions/`.

```bash
cd /home/deploy/supabase/docker

# Copier chaque fonction MANDIS dans le volume des functions
cp -r /chemin/vers/projet/supabase/functions/admin-create-user  volumes/functions/
cp -r /chemin/vers/projet/supabase/functions/admin-update-user  volumes/functions/
cp -r /chemin/vers/projet/supabase/functions/admin-invite-user  volumes/functions/
cp -r /chemin/vers/projet/supabase/functions/scm-assistant      volumes/functions/
```

Ajouter le secret de l'Assistant IA. Dans le `.env`, déclare la clé puis
expose-la au service `functions` (selon ta version, soit via `.env`, soit en
ajoutant la variable au service `functions` du `docker-compose.yml`) :

```ini
# .env
mandis_API_KEY=<clé de la passerelle ai.gateway.mandis.dev>
```

Les variables `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY`
attendues par les fonctions sont fournies par la pile. Redémarre le service :

```bash
docker compose up -d functions
```

Les fonctions seront servies sous `https://api.mandisafrica.pro/functions/v1/<nom>`.

> Sans le secret `mandis_API_KEY`, l'Assistant IA renverra une erreur.
> Pense à plafonner/suivre la consommation de la passerelle IA (coût à l'usage).

---

## 9. Construire et déployer le frontend

Sur la machine de build (ou en CI), créer le fichier `.env` du frontend MANDIS :

```ini
VITE_SUPABASE_URL=https://api.mandisafrica.pro
VITE_SUPABASE_ANON_KEY=<la clé ANON_KEY générée à l'étape 4>
```

Construire :

```bash
npm install
npm run build      # génère le dossier dist/
```

Déployer `dist/` sur le VPS (servi par Nginx) et créer le vhost frontend
`/etc/nginx/sites-available/supply.mandisafrica.pro` :

```nginx
server {
  server_name supply.mandisafrica.pro;
  root /var/www/mandis;          # y déposer le contenu de dist/
  index index.html;

  # SPA : router côté client → tout renvoyer vers index.html
  location / {
    try_files $uri $uri/ /index.html;
  }
}
```

```bash
sudo mkdir -p /var/www/mandis
sudo cp -r dist/* /var/www/mandis/
sudo ln -s /etc/nginx/sites-available/supply.mandisafrica.pro /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d supply.mandisafrica.pro
```

---

## 10. Sauvegardes (à ne pas négliger)

Sauvegarde quotidienne de la base ET des fichiers du Storage, externalisée hors VPS.

```bash
# Exemple : dump quotidien de la base vers un dossier de sauvegarde
mkdir -p /home/deploy/backups
cat > /home/deploy/backup.sh <<'EOF'
#!/bin/bash
cd /home/deploy/supabase/docker
DATE=$(date +%F)
docker compose exec -T db pg_dump -U postgres postgres | gzip > /home/deploy/backups/db_$DATE.sql.gz
# Fichiers du Storage
tar czf /home/deploy/backups/storage_$DATE.tar.gz volumes/storage
# TODO : envoyer db_$DATE.sql.gz et storage_$DATE.tar.gz vers un stockage objet externe (S3, etc.)
# TODO : purger les sauvegardes de plus de 30 jours
EOF
chmod +x /home/deploy/backup.sh

# Planifier à 2h du matin
( crontab -l 2>/dev/null; echo "0 2 * * * /home/deploy/backup.sh" ) | crontab -
```

> **Règle d'or** : teste une restauration au moins une fois par mois sur un
> environnement séparé. Une sauvegarde jamais restaurée n'est pas fiable.
> Externalise les fichiers (hors du VPS) — sinon une panne disque emporte tout.

---

## 11. Supervision

```bash
# Uptime Kuma (sonde de disponibilité) en conteneur
docker run -d --restart=always -p 127.0.0.1:3001:3001 \
  -v uptime-kuma:/app/data --name uptime-kuma louislam/uptime-kuma:1
```

- Surveiller la disponibilité de `supply.` et `api.` (alerte en cas de coupure).
- Surveiller RAM/CPU/disque (sur 8 Go la marge est faible — ajouter du swap aide).
- Alerter en cas d'échec de sauvegarde.

```bash
# Ajouter 2 Go de swap (sécurité mémoire)
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

---

## 12. Checklist de mise en service

- [ ] DNS propagé pour `supply.` et `api.`
- [ ] Pare-feu actif (seuls 22/80/443 ouverts), Postgres/Kong non exposés
- [ ] Pile Supabase démarrée, tous les conteneurs « healthy »
- [ ] HTTPS actif sur `api.` et `supply.`
- [ ] SMTP testé : invitation et réinitialisation de mot de passe reçues
- [ ] Toutes les migrations appliquées sans erreur (vouchers, abonnements, assistant…)
- [ ] Fonctions déployées et testées (création/invitation d'utilisateur, Assistant IA)
- [ ] Secret `mandis_API_KEY` en place ; plafond de coût IA défini
- [ ] Frontend pointant vers `api.mandisafrica.pro` avec la bonne clé anon
- [ ] Accès par rôle et cloisonnement par pays vérifiés sur comptes de test
- [ ] Sauvegardes planifiées ET restauration testée
- [ ] Supervision active avec alertes
- [ ] Accès à Studio restreint

---

## Pièges fréquents

- **CLI locale ≠ self-host de prod** : `supabase start` sert au développement local ;
  la production, c'est la pile Docker du dossier `docker/` que tu administres durablement.
- **WebSocket du temps réel** : sans les en-têtes `Upgrade`/`Connection` dans Nginx,
  les notifications et la synchronisation temps réel ne fonctionnent pas.
- **Clés JWT incohérentes** : `ANON_KEY`/`SERVICE_ROLE_KEY` doivent être signées avec
  le `JWT_SECRET` réellement utilisé. En cas de désync, toutes les requêtes échouent.
- **Mises à jour** : mettre à jour les images Docker régulièrement, en surveillant
  les changements cassants — c'est désormais ta responsabilité, pas celle de Supabase.
- **Studio exposé** : ne jamais laisser l'interface d'admin accessible publiquement
  sans restriction d'accès.
```
