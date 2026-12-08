# Plan de migration : Supabase → Django (parité complète)

_Établi le 2026-12-07. S'appuie sur [audit-parite-django.md](audit-parite-django.md) (2026-11-01), qui détaille chaque écart table par table._

## Objectif

Le backend Django doit faire **tout ce que fait Supabase aujourd'hui** : authentification, données, règles d'accès, circuits métier, effets automatiques (notifications, audit, stock), fichiers, temps réel et assistant IA. Chaque fonctionnalité développée avec Supabase doit marcher à l'identique avec Django. Ensuite, Supabase est retiré du projet.

**Règle de référence** : en cas de doute sur un comportement, c'est Supabase qui fait foi (policies RLS, triggers, fonctions SQL dans `supabase/migrations/`, edge functions dans `supabase/functions/`). Depuis le bloc 6, ce dossier n'est plus dans le dépôt : on le consulte dans l'historique git (`git show f9ab223:supabase/migrations/…`).

## Décisions retenues

Découlent de l'objectif « fonctionner comme Supabase » :

| Sujet | Décision |
|---|---|
| Vouchers | Comme Supabase : **import en masse puis attribution** (on abandonne la génération automatique côté Django) |
| Temps réel | Mises à jour **en direct** via WebSocket (Django Channels) sur les mêmes flux que Supabase |
| Mots de passe | **Migration transparente** : un hasher Django vérifie les hash bcrypt de Supabase et les convertit à la première connexion |
| Abonnements | Le modèle Django est remplacé par la « demande terrain » de Supabase (photo, double validation, voucher) |
| Paiements et livraisons | Portés par la commande, comme Supabase. Les modèles Django `Payment`, `Expedition`, `Delivery` et `DeliveryIssue` sont supprimés (étape A1) pour éviter deux sources de vérité |

Emails (réinitialisation de mot de passe, invitations) : **Brevo** (SMTP `smtp-relay.brevo.com`), décidé le 2026-12-07.

Temps réel : **interrogation toutes les 3 secondes** d'un journal des changements tenu par Django (sans Redis ni serveur supplémentaire), décidé le 2026-12-08.

Hébergement : **un VPS Linux avec Docker Compose** (PostgreSQL, Django, Caddy pour le front et le HTTPS), fichiers sur le disque du serveur, décidé le 2026-12-08. Application Android (Capacitor) abandonnée le même jour.

## Données existantes : non reprises (décision du 2026-12-07)

Les données de Supabase **ne sont pas migrées** : Django démarre sur une base neuve, initialisée par `manage.py seed_data` (pays, produits, prix, droits des modules, compte administrateur), puis les utilisateurs sont recréés depuis l'administration. Le projet Supabase distant n'est plus nécessaire et peut être arrêté dès maintenant (l'application actuelle, encore branchée dessus, cessera alors de fonctionner jusqu'à la bascule).

Les fichiers de `supabase/migrations/` ont servi de référence locale aux comparaisons automatiques (`replay_supabase`, `check_rls_parity`, `check_business_parity`) jusqu'au bloc 6, où ils ont été retirés avec ces outils après un dernier passage sans écart.

## Principes

1. **Backend d'abord, front ensuite.** Le front n'est rebranché que quand l'API Django couvre le module concerné et que ses tests passent.
2. **Jamais deux chemins d'écriture actifs.** Une donnée est écrite soit par Supabase, soit par Django, jamais les deux. La bascule finale se fait en une fois, avec la migration des données.
3. **Le travail du front se fait sur une branche** (`migration-django`), module par module, contre un Django local alimenté par une copie des données réelles.
4. **Une couche d'accès unique côté front** : toutes les pages passent par des hooks React Query (`src/lib/api/*.ts`), plus aucun appel direct au client HTTP depuis les pages.
5. **Types générés** : schéma OpenAPI de drf-spectacular → `openapi-typescript` → types TS, pour remplacer `integrations/supabase/types.ts`.

---

## Reste à faire : 7 blocs (plan resserré le 2026-12-07)

Les 25 étapes d'origine (tableaux A, B, C ci-dessous, gardés comme référence) sont regroupées pour avancer plus vite :

- A0 à A4 sont **faites**.
- **A9** (tests de parité) n'est plus une étape à part : chaque bloc livre ses tests, et les comparaisons automatiques avec Supabase (`check_rls_parity`, `check_business_parity`) ont été relancées à chaque bloc, jusqu'à leur retrait au bloc 6.
- **A8** est déjà couverte pour l'essentiel (filtres, recherche, opérations groupées) ; les calculs du tableau de bord et des rapports se font avec leurs écrans (bloc 4).
- Le socle du front (client HTTP, connexion, référentiels, paramètres) passe en bloc 2 ; ensuite chaque fonctionnalité backend est livrée **avec son écran**, au lieu d'attendre toute la partie B. Le front branché sur Django reste sur la branche `migration-django` jusqu'au jour J (principe 2).

| Bloc | Contenu | Étapes d'origine | Est. |
|---|---|---|---|
| 1 | ✅ Fait (voir le détail sous le tableau) | A5 | — |
| 2 | ✅ Fait (voir le détail sous le tableau) | B0, B1, B2, B3 | — |
| 3 | ✅ Fait (voir le détail sous le tableau) | A6, B8 | — |
| 4 | ✅ Fait (voir le détail sous le tableau) | A7, A8, B9, B10 | — |
| 5 | ✅ Fait (voir le détail sous le tableau) | B4, B5, B6, B7 | — |
| 6 | ✅ Fait (voir le détail sous le tableau) | B11, A9 | — |
| 7 | 🟡 Préparé : configuration, images Docker, guide et répétition locale faits. Reste le déploiement sur le VPS, la recette en ligne et la création des comptes (voir le détail sous le tableau) | C2, C3, C4 | 0,5–1 j |

**Total restant : environ 0,5 à 1 jour** (déploiement sur le VPS et recette) (estimations « humaines » d'origine ; le rythme réel est plus rapide).

---

## Partie A — Backend Django

État au 2026-12-07 : **étapes A0 à A4 terminées**. La suite est organisée en blocs (voir ci-dessus).

| # | Étape | Contenu | Est. |
|---|---|---|---|
| A0 | Socle | ✅ Fait | — |
| A1 | Modèle de données | ✅ Fait (voir le détail sous le tableau) | — |
| A2 | Auth & utilisateurs | ✅ Fait (voir le détail sous le tableau) | — |
| A3 | Permissions | ✅ Fait (voir le détail sous le tableau) | — |
| A4 | Circuits métier | ✅ Fait (voir le détail sous le tableau) | — |
| A5 | Effets automatiques | Les 11 notifications, l'audit automatique sur 6 tables, l'alerte stock bas, la notification de nouvel utilisateur. (Mouvements de stock, vente des décodeurs et attribution des vouchers : faits en A4.) | 2 j |
| A6 | Fichiers | Documents, avatars, photos d'abonnement ; upload, téléchargement authentifié, URL signées ; `django-storages` pour la production. | 2 j |
| A7 | Temps réel & IA | Django Channels + Redis : flux `orders`, `notifications`, `stock`, `stock_movements`, `activity_logs`, `module_access`, `view_settings`. Endpoint `POST /assistant/` (port de `scm-assistant`, clé Gemini côté serveur). | 3 j |
| A8 | API pour le front | Filtres utilisés par le front (pays, statut, dates, créateur), recherche globale, endpoints d'agrégation pour tableau de bord et rapports (la pagination à 20 casserait les calculs actuels). | 1–2 j |
| A9 | Tests de parité | Tests par rôle et par circuit, calqués sur le comportement Supabase (qui voit quoi, qui peut faire quoi, quels effets). | 4–5 j |



### Détail du bloc 7 (préparé le 2026-12-08)

- **Hébergement retenu** : VPS Linux et Docker Compose (`deploy/docker-compose.yml`), avec trois services :
  - PostgreSQL 16 ;
  - Django sous gunicorn (`backend/Dockerfile`) : migrations et fichiers statiques appliqués au démarrage,
    contrôle de santé `/healthz` ;
  - Caddy (`Dockerfile` racine et `deploy/Caddyfile`) : il sert le front, transmet l'API à Django et obtient
    seul le certificat HTTPS Let's Encrypt. Il remplace l'ancien `nginx.conf`, qui ne servait que le front.
- **Réglages de production** (`backend/config/settings.py`) :
  - `DEBUG` désactivé par défaut ;
  - HTTPS derrière le proxy, avec cookies sécurisés et `CSRF_TRUSTED_ORIGINS` ;
  - HSTS activable par variable, une fois le HTTPS validé ;
  - connexions PostgreSQL persistantes et journaux sur la console ;
  - documentation de l'API réservée aux comptes staff.

  `check --deploy` ne signale plus que HSTS, volontairement laissé à activer après validation.
- **Configuration** : `deploy/.env.example` (domaine, mot de passe PostgreSQL) et
  `deploy/backend.env.example` (clé secrète, premier administrateur, Brevo, Gemini). Les vrais fichiers sont
  ignorés par git. L'adresse du premier administrateur se règle avec `SEED_ADMIN_EMAIL`.
- **Sauvegardes** : `deploy/backup.sh` fait chaque jour un `pg_dump` et une archive des fichiers, avec 14 jours
  conservés. Le guide décrit la restauration.
- **Guide** : [docs/deploiement.md](deploiement.md) (installation, premier administrateur, recette, sauvegardes,
  mises à jour, exploitation).
- **Répétition locale de toute la pile** (`DOMAIN=localhost`) : les deux images se construisent et les trois
  services démarrent en bonne santé. Ont été vérifiés : les données de départ, la redirection HTTP vers HTTPS,
  le front, les fichiers statiques de l'admin, la connexion, une requête PostgREST, le temps réel, le dépôt de
  fichier, le lien signé, la suppression, et la documentation de l'API refusée aux anonymes. La répétition a
  révélé un oubli : `requests` (utilisé par l'assistant IA) manquait dans `requirements.txt`, et Django
  n'aurait pas démarré. C'est corrigé.
- **Application Android supprimée** à la demande (dossier `android/`, `capacitor.config.ts`, paquets
  `@capacitor/*`). Le front ne les utilisait pas.
- **Reste à faire, sur le serveur** :
  1. Louer le VPS et faire pointer le domaine vers lui.
  2. Remplir `deploy/.env` et `deploy/backend.env`, avec les identifiants Brevo et la clé Gemini.
  3. Lancer `docker compose up -d --build`, puis `seed_data`.
  4. Faire la recette en ligne (section 4 du guide), puis créer les comptes par invitation.

### Détail du bloc 6 (terminé le 2026-12-08)

- **Dernier passage des comparaisons**, avant leur retrait : parité RLS 2 380 vérifications et parité métier
  35 scénarios, aucun écart ; 76 tests Django verts.
- **Front sans Supabase** :
  - les pages importent `backend` depuis `@/lib/backend` (34 fichiers) ;
  - `src/integrations/supabase/` est supprimé, et les types de la base passent dans `src/lib/database.types.ts`.
    Les types générés depuis l'OpenAPI de Django (principe 5) n'ont pas été nécessaires : ce fichier décrit
    déjà les tables telles que l'API les sert ;
  - `src/lib/api-django.ts` (client désactivé, vide) est supprimé ;
  - les commentaires et le message d'accès restreint de `ShopsTracking.tsx` ne parlent plus de Supabase ;
  - le `.env.example` documente `VITE_API_URL`, la variable que lit vraiment le client.
- **Dépendances** : `@supabase/supabase-js` est retiré. `@supabase/postgrest-js` est déclaré directement : c'est
  la bibliothèque qui construit les requêtes au format PostgREST (`from().select().eq()…`). C'est la seule
  mention restante dans `src` (`grep -ri supabase src` → 1 ligne, l'import dans `src/lib/backend.ts`).
- **Dépôt** : dossier `supabase/` (migrations, edge functions, configuration du CLI) et outils de comparaison
  (`replay_supabase`, `check_rls_parity`, `check_business_parity`) retirés. Ils restent dans l'historique git
  (commit f9ab223). Les commentaires du backend qui citent la politique ou le trigger Supabase d'origine sont
  conservés : ils documentent d'où vient chaque règle.
- **Base locale** : la base `supabase_replay` du PostgreSQL local ne sert plus et peut être supprimée.
- **Vérifié** : TypeScript (les 13 erreurs préexistantes, inchangées), build de production, les 13 écrans du
  manager sans requête en erreur, temps réel, dépôt, lien signé et suppression de fichier.

### Détail du bloc 5 (terminé le 2026-12-08)

Les écrans métier passaient déjà par l'API compatible du bloc 2. Le bloc a consisté à vérifier, et aucune
correction n'a été nécessaire.

- **Lectures** : `manage.py check_front_queries` (nouvelle commande, réutilisable) extrait les 58 requêtes
  `from(…).select(…)` distinctes du front et les exécute sur Django. Aucune erreur (colonnes, ressources
  imbriquées, tables).
- **Écrans, rôle par rôle** : un compte de test local par rôle (15 rôles). Pour chacun, chaque entrée du menu
  a été ouverte : aucune requête en erreur, aucune erreur JavaScript, aucune redirection inattendue. Les
  menus correspondent au rôle (13 entrées pour la direction, 6 pour la boutique, 2 pour le client direct…).
- **Circuits de bout en bout**, avec le client du front et les charges utiles exactes des pages, chaque
  étape par le rôle concerné :
  - produit, stock et entrée de stock ;
  - commande et lignes (boutique) ;
  - validation DO puis validation ventes ;
  - paiement mobile money (boutique), puis validation comptable, avec passage automatique en préparation ;
  - expédition avec transporteur (logistique) ;
  - photo et confirmation de livraison (boutique) ;
  - voucher et import de vouchers ;
  - abonnement avec photo (commercial terrain), puis validation DO et validation ventes ;
  - import de décodeurs, accès produits d'un client, zone commerciale, contrôle de commande client ;
  - notifications marquées comme lues, import de produits.

  Tout est accepté, sauf deux comportements hérités de Supabase et déjà listés dans les points
  d'attention : la boutique ne peut pas écrire les mouvements de stock à la livraison, et le commercial
  terrain ne peut pas changer le statut d'un voucher. Les pages ignoraient déjà ces refus.
- Les données créées pour ces essais ont été supprimées. Les comptes de test `test-<rôle>@mandis.dev`
  restent dans la base locale pour les prochains contrôles.

### Détail du bloc 4 (terminé le 2026-12-08)

- **Temps réel par interrogation** (`backend/apps/realtime/`, choix du 2026-12-08) : chaque INSERT, UPDATE ou
  DELETE d'une table exposée par l'API est ajouté au journal `realtime_changes` après le commit (une
  transaction annulée ne publie rien). Les notifications et les mouvements de stock créés en masse sont
  publiés explicitement. `GET /realtime/v1/changes?since=…&tables=…` ne renvoie que les lignes que
  l'utilisateur peut lire (DELETE : la clé seule, comme Supabase). Le journal est purgé au bout de 15 min.
- **Client du front** : `channel(...).on('postgres_changes', …).subscribe()` et `removeChannel` ont la même
  interface que Supabase, avec les filtres `colonne=eq.valeur`. Un seul minuteur sert tous les écrans : une
  requête toutes les 3 s, en pause quand l'onglet est masqué, avec rattrapage au retour. Aucune page
  modifiée. `broadcast` est accepté mais jamais reçu. C'était déjà le cas avec Supabase, puisque l'émetteur et
  les abonnés n'utilisaient pas le même nom de canal ; les paramètres se synchronisent par `postgres_changes`.
- **Limite connue** : la visibilité d'une ligne est vérifiée au moment de la lecture. Une ligne créée puis
  supprimée entre deux tours n'émet donc que sa suppression.
- **Assistant IA** (`backend/apps/assistant/`, `POST /api/v1/assistant/`) : portage de la fonction
  `scm-assistant`, avec les mêmes outils (commandes, stock bas, meilleures ventes, KPIs, paiements en
  attente), les mêmes rôles autorisés, le même périmètre pays, Gemini `gemini-2.0-flash`, 5 tours d'outils
  au maximum et un nouvel essai en cas de surcharge. La clé `GEMINI_API_KEY` se met dans `backend/.env`.
  Elle est envoyée dans un en-tête et non plus dans l'URL.
- **Tableau de bord, rapports, recherche, historique** : ils passaient déjà par l'API du bloc 2 et ont été
  vérifiés à l'écran sans requête en erreur.
- **Vérifié dans le navigateur** : une commande et des notifications créées côté serveur apparaissent sans
  rechargement (liste des commandes, badges du menu). L'assistant affiche un message clair tant que la clé
  n'est pas configurée.
- **Tests** : 76 tests Django (dont 6 pour le temps réel et 7 pour l'assistant). Les parités RLS et métier
  ne montrent aucun écart.

### Détail du bloc 3 (terminé le 2026-12-07)

- **Stockage compatible Supabase Storage** (`backend/apps/documents/storage.py`, `/storage/v1/object/...`) :
  upload (multipart, en-tête `x-upsert`, 409 si le fichier existe, 50 Mo max), suppression groupée
  (`prefixes`), liens temporaires signés (`django.core.signing`, sans connexion pour les ouvrir) et URL
  publiques. Les règles d'accès reprennent les politiques Storage de Supabase :
  `avatars` public en lecture, écriture limitée au dossier de l'utilisateur ; `documents` lisible et
  déposable par tout utilisateur connecté, supprimable par manager_general et directeur_operations, pas de
  remplacement ; `subscriptions` lisible par tout utilisateur connecté, déposable par les rôles terrain, de
  vente, manager_general et administrateur.
- **Fichiers** dans le stockage Django `files` (`FILES_ROOT`, par défaut `backend/storage_files/`, ignoré par
  git, jamais servi directement). En production, ce stockage peut être remplacé par S3/MinIO
  (`django-storages`) sans toucher au code.
- **Client du front** : `storage.from(bucket)` (`upload`, `remove`, `createSignedUrl`, `getPublicUrl`) ajouté à
  `src/lib/backend.ts`, proxy `/storage` dans Vite. Aucune page modifiée.
- **Vérifié dans le navigateur** : dépôt, téléchargement par lien signé et suppression d'un document
  (fichier effacé du disque), photo de profil (URL publique servie en image/png).
- Tests : 63 tests Django (dont 5 pour le stockage), parités RLS et métier sans écart.

### Détail du bloc 2 (terminé le 2026-12-07)

- **API au format PostgREST** (`backend/apps/common/postgrest.py`, `/rest/v1/<table>` et `/rest/v1/rpc/<fonction>`) :
  Django répond aux mêmes requêtes que Supabase (filtres `eq`, `neq`, `gt(e)`, `lt(e)`, `in`, `is`, `like`,
  `ilike`, `not`, `or`, tri, `range`, `count: 'exact'`, `.single()`, ressources imbriquées comme
  `order_items(*, products(name))`, `insert`, `update`, `upsert` avec `onConflict`, `delete`), avec les règles
  d'accès de A3 et la sémantique de PostgreSQL (lignes hors périmètre ignorées en UPDATE/DELETE, erreur
  42501 à l'insertion). `profiles` et `user_roles` sont deux vues de la table `users`. RPC :
  `get_user_profile`, `get_user_role`, `check_client_order_allowed`, `update_order_with_items`.
- **Client du front** (`src/lib/backend.ts`) : même interface que le client Supabase (`from`, `rpc`, `auth`,
  `functions.invoke`), construit sur `@supabase/postgrest-js`. `src/integrations/supabase/client.ts` le
  réexporte sous le nom `supabase` : **aucune page n'a eu à changer**. Session JWT dans le localStorage,
  renouvelée automatiquement (une seule requête partagée). Lien de réinitialisation `?uid=…&token=…` reconnu
  (`PASSWORD_RECOVERY`). Fichiers et temps réel : remplacés par des versions inactives jusqu'aux blocs 3 et 4.
- **Vérifié dans le navigateur** : connexion, tableau de bord, produits, paramètres (accès aux modules,
  utilisateurs), profil, création d'un utilisateur, déconnexion, connexion avec un rôle boutique (menus et pays
  restreints), renouvellement d'un jeton expiré : aucune requête en erreur.
- Tests : 58 tests Django (dont 9 pour l'API PostgREST), parités RLS et métier sans écart.

### Détail du bloc 1 (terminé le 2026-12-07)

- **Notifications et journal d'audit automatiques** (`apps/activity/effects.py`) : les 11 triggers
  `notify_*`, les 6 triggers `audit_*` et `log_activity()`, avec les mêmes textes, les mêmes destinataires
  et le même ordre que PostgreSQL. Branchés sur les modèles (`apps/activity/signals.py`, et `Order.save()`
  pour les commandes).
- **Auteur des entrées du journal** : l'utilisateur connecté de la requête (middleware
  `CurrentRequestMiddleware`, équivalent d'`auth.uid()`), sinon « Système ».
- **Parité vérifiée** : `check_business_parity` compare désormais 35 scénarios sur 11 tables, dont toutes
  les notifications et tout le journal : aucun écart. Des sabotages volontaires (texte, destinataires,
  condition d'alerte) sont détectés.
- **Écart voulu** : les comptes désactivés ne reçoivent plus de notifications (côté Supabase, un compte
  supprimé n'a plus de rôle).
- Comme pour tout effet branché sur les modèles, `QuerySet.update()` et `bulk_create()` ne déclenchent rien :
  le code métier passe par `save()`.

### Détail de l'étape A1 (terminée le 2026-12-07)

- **Schéma identique à Supabase** : les 20 tables `public` existent dans Django sous le même nom, avec les mêmes colonnes, les mêmes types (montants en entiers) et la même nullabilité. Une comparaison automatique avec les types générés depuis la base Supabase réelle ne relève aucun écart.
- **Utilisateurs** : `auth.users`, `profiles` et `user_roles` sont fusionnés dans la table `users` (un rôle par utilisateur, 15 rôles dont `audit_controle`). L'id est celui de Supabase.
- **Applications** : `accounts` (utilisateurs, `module_access`, `view_settings`), `catalog` (pays, produits, prix vouchers et décodeurs, localités, zones commerciales, accès produits client), `inventory` (stock, mouvements, décodeurs), `orders` (commandes, lignes, vouchers), `subscriptions`, `documents`, `activity` (journal, notifications). Les applications `deliveries` et `payments` sont supprimées, ainsi que `orders/services.py` (logique à réécrire en A4 à partir des triggers Supabase).
- **API** : CRUD sur chaque table sous `/api/v1/…`. Les champs portent les noms Supabase (`pays_id`, `product_id`, `order_items` imbriqués…). Les règles d'accès restent provisoires jusqu'à A3.
- **Migrations Django** repartant de zéro, `seed_data` réécrit (pays, 3 produits, prix, accès modules, administrateur) et 6 tests d'API (`apps/common/tests.py`).

### Détail de l'étape A2 (terminée le 2026-12-07)

| Supabase (front) | Django |
|---|---|
| `auth.signInWithPassword` | `POST /api/v1/auth/token/` (renvoie aussi le profil) |
| refresh automatique de session | `POST /api/v1/auth/token/refresh/` (rotation, ancien jeton invalidé) |
| `auth.signOut` | `POST /api/v1/auth/logout/` (jeton de rafraîchissement mis en liste noire) |
| `auth.signUp` + trigger `handle_new_user` | `POST /api/v1/auth/register/` (toujours `client_direct`) |
| `auth.resetPasswordForEmail` | `POST /api/v1/auth/password/reset/` (email avec lien vers `/reset-password`) |
| page `/reset-password` | `POST /api/v1/auth/password/reset/confirm/` (lien à usage unique, 24 h) |
| `auth.updateUser({ password })` | `POST /api/v1/auth/me/password/` |
| `get_user_profile`, `get_user_role` | `GET /api/v1/auth/me/` |
| edge functions `admin-create-user`, `admin-invite-user`, `admin-update-user` | `POST /api/v1/auth/admin/create-user/`, `invite-user/`, `update-user/` (mêmes corps JSON et réponses) |

- Jeton d'accès de 1 h comme Supabase. Un compte désactivé ne peut plus se connecter et ses jetons sont refusés immédiatement.
- Mots de passe Supabase (bcrypt) reconnus tels quels et convertis à la première connexion (`accounts/passwords.py`, utilisé à l'étape C1).
- Règles reprises de Supabase : 6 caractères minimum, emails en minuscules. Gestion des comptes réservée à administrateur, manager général et directeur des opérations.
- Limitation de débit sur la connexion, l'inscription et la réinitialisation. Un utilisateur ne peut pas modifier lui-même son rôle, son statut, son pays ni son email.
- Emails affichés dans la console en développement ; SMTP via `EMAIL_HOST` (voir `.env.example`).
- 18 tests (`apps/accounts/tests.py`).

### Détail de l'étape A3 (terminée le 2026-12-07)

- **Référence exacte** : `manage.py replay_supabase` rejoue les 40 migrations Supabase dans une base PostgreSQL locale (`supabase_replay`), sans erreur : 72 policies, 31 fonctions, 32 triggers.
- **Traduction** : chaque table a sa policy Django (`apps/*/policies.py`), avec les mêmes conditions que la RLS pour la lecture, la création, la modification et la suppression. Comme PostgreSQL, la ligne est revérifiée après écriture (ex. un responsable pays ne peut pas déplacer une commande vers un autre pays). Les lignes invisibles renvoient 404, les écritures refusées 403.
- **Preuve de parité** : `manage.py check_rls_parity` charge les mêmes données dans Django et dans PostgreSQL (17 utilisateurs couvrant les 15 rôles, 20 tables), puis compare chaque action : **2 380 vérifications, aucun écart**. Un écart volontaire est bien détecté.
- 12 tests d'API supplémentaires (`apps/common/test_policies.py`), 36 au total.

**Écarts volontaires avec Supabase :**
- Un utilisateur ne peut pas modifier lui-même son pays, son rôle, son statut ni son email (Supabase le permettait sur `profiles`, ce qui pouvait élargir les données visibles).
- `view_settings` : les réglages par utilisateur fonctionnent. Dans Supabase, l'ancienne unicité (rôle, module, colonne) n'a jamais été supprimée et empêche ces surcharges.

**Particularités de Supabase reproduites telles quelles (à confirmer avec toi) :**
- `administrateur` ne lit pas le journal d'activité, ne supprime ni produits ni documents, et ne crée ni ne modifie de pays.
- Aucune policy n'autorise l'écriture dans `decoder_role_prices` : l'enregistrement des prix décodeurs depuis Paramètres échoue, sauf si la base réelle a été modifiée depuis le tableau de bord.
- Ces règles viennent des migrations. Si des policies ont été changées directement dans le tableau de bord Supabase, elles ne sont pas prises en compte ; à vérifier lors de la migration des données (C1).

---

### Détail de l'étape A4 (terminée le 2026-12-07)

- **Effets des changements de statut** (`apps/orders/triggers.py`, appelés par `Order.save()` comme des
  triggers) : avance automatique en préparation après paiement, sorties de stock à `validee_ventes` et à
  `en_livraison`, vente des cartons complets de décodeurs, attribution des vouchers à l'acheteur et sa
  notification.
- **RPC** (`apps/orders/services.py`) : `POST /api/v1/orders/orders/check-allowed/` (`{items}` →
  `{allowed, errors}`) et `POST /api/v1/orders/orders/<id>/update-with-items/` (`{order, items}` →
  `{total}`, erreurs `400 {message}` avec les messages SQL d'origine). Les règles d'accès de l'utilisateur
  s'appliquent, comme la fonction SQL (SECURITY INVOKER).
- **Opérations groupées** sur toutes les tables (`PolicyViewSet`) : POST d'une liste (`insert([...])`, tout
  ou rien), `POST …/upsert/` (`upsert(rows, { onConflict })` pour produits, accès clients, décodeurs,
  vouchers), `PATCH …/bulk/ {ids, values}` et `DELETE …/bulk/?ids=` (`.in('id', ids)`, lignes hors RLS
  ignorées).
- Les autres circuits (validation DO/Ventes, soumission et refus de paiement, expédition, confirmation de
  livraison, annulation, abonnements terrain) sont des écritures directes du front : déjà couverts par l'API
  et les règles d'accès de A3.
- **Parité vérifiée** : `manage.py check_business_parity` rejoue 13 scénarios dans Django et dans
  `supabase_replay` avec les vrais triggers, et compare 7 tables : aucun écart. Un sabotage volontaire
  est bien détecté.
- **Écart voulu** : si une commande contient deux lignes du même produit, Supabase ne décrémente le stock
  que d'une seule ligne (au hasard) ; Django décrémente la somme, cohérente avec les mouvements créés.
- **Particularités Supabase reproduites, à trancher** : la règle « payer avant expédition » (PDV,
  grossistes) n'existe que dans le front ; les rôles terrain ne peuvent pas changer le statut du voucher
  d'un abonnement (RLS), donc la synchronisation faite par le front échoue en silence pour eux ; la
  confirmation de livraison dans `Orders.tsx` refait une sortie de stock déjà faite à l'expédition.

## Partie B — Front (remplacement des appels Supabase)

Aujourd'hui : 35 fichiers, 118 `supabase.from`, 12 `auth`, 12 `storage`, 6 `channel`, 5 `rpc`, 3 edge functions. Chaque étape dépend de l'étape backend indiquée.

| # | Module | Fichiers principaux | Dépend de | Est. |
|---|---|---|---|---|
| B0 | Client HTTP | `lib/api-django.ts` : fetch + JWT, refresh automatique, gestion 401/403, erreurs → toasts. Types générés depuis OpenAPI. | A1 | 1 j |
| B1 | Authentification | `AuthContext`, `Login`, `ResetPassword`, `Profile`, `UserSettings`, `ProtectedRoute` | A2 | 1,5 j |
| B2 | Référentiels | `Countries`, `Products`, `CommercialZonesDialog`, `LocalitySelector`, `useCommercialZones`, prix vouchers/décodeurs | A1, A3 | 1 j |
| B3 | Permissions & paramètres | `useModuleAccess`, `useViewSettings`, `Settings` (21 appels), `ClientProductAccessDialog`, `UsersAdmin` | A3 | 1,5 j |
| B4 | Stock, décodeurs, vouchers | `Inventory`, `DecodersList`, `VouchersAdmin`, `MyVouchers` | A4, A5 | 1,5 j |
| B5 | Commandes | `Orders` (17 appels, dont la modification et l'annulation en cours de développement) | A4 | 1,5 j |
| B6 | Paiements & livraisons | `Payments`, `Deliveries` | A4 | 1 j |
| B7 | Abonnements & boutiques | `Subscriptions`, `ShopsTracking` | A4, A6 | 1 j |
| B8 | Fichiers | `Documents`, avatars | A6 | 0,5 j |
| B9 | Temps réel, notifications, activité | `useRealtimeSync`, `useNotifications`, `Activity`, `activityLogger` | A5, A7 | 1 j |
| B10 | Tableau de bord, rapports, recherche, IA | `Dashboard`, `Reports`, `AnomalyRecommendations`, `useGlobalSearch`, `Assistant` | A7, A8 | 1 j |
| B11 | Nettoyage | Supprimer `integrations/supabase`, `supabase/functions`, `@supabase/supabase-js`, variables `VITE_SUPABASE_*` ; vérifier `grep -r supabase src` = 0 | tout | 0,5 j |

**Sous-total front : ~12–13 jours.**

---

## Partie C — Bascule

| # | Étape | Contenu | Est. |
|---|---|---|---|
| C1 | ~~Script de migration des données~~ (abandonné : pas de reprise des données) | Export Supabase → import Django, dans l'ordre des dépendances (pays → utilisateurs → produits → stock → commandes → lignes → paiements → vouchers/décodeurs → abonnements → documents → journaux). UUID conservés, hash bcrypt conservés, fichiers copiés et chemins réécrits. | 2 j |
| C2 | Répétition à blanc | Migration complète sur une copie, puis recette de tous les écrans avec chaque rôle. | 1–2 j |
| C3 | Production | `DEBUG=False`, Gunicorn + Daphne (WebSocket), proxy `/api` et `/ws` dans `nginx.conf`, Dockerfile backend, Redis, stockage fichiers. | 1–2 j |
| C4 | Jour J | Gel des écritures Supabase → migration finale → déploiement du front Django → vérifications → Supabase en lecture seule pendant quelques semaines, puis arrêt. | 0,5 j |

**Sous-total bascule : ~5–6 jours.**

---

## Total

Estimation d'origine : 44 à 50 jours. Après les étapes A0 à A4, le regroupement en blocs et l'abandon de la reprise des données : **environ 0,5 à 1 jour restant** (après la préparation du bloc 7 : le déploiement sur le VPS).

## Points d'attention

- **Travail en cours dans `Orders.tsx`** (modification et annulation de commande, non commité) : il s'appuie sur la RPC Supabase `update_order_with_items`, dont l'équivalent Django existe depuis A4 (`POST /api/v1/orders/orders/<id>/update-with-items/`). Il sera porté au bloc 5.
- **Les règles métier sont aujourd'hui côté base** (triggers, RLS). Les recopier fidèlement est le cœur du travail : la moindre omission ouvre une faille (ex. un rôle qui voit les commandes d'un autre pays).
- **Ne pas brancher le front par morceaux en production.** Les sessions Supabase et les JWT Django ne sont pas compatibles : une page Django et une page Supabase ne peuvent pas coexister pour un même utilisateur connecté.
