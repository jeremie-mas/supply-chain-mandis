# Audit de parité : Supabase → Django

_Établi le 2026-11-01 à partir de la base Supabase réelle (projet `yhshqlqrkqdwfoillear`), du code front (`src/`) et du backend Django (`backend/`)._

**Objectif** : Django gère tout (auth, données, règles métier, fichiers, temps réel) sur sa propre base PostgreSQL, indépendante de Supabase. Le front ne sera rebranché qu'une fois la parité atteinte et testée.

**Légende** : ✅ présent et conforme · 🟡 partiel ou divergent · ❌ absent

---

## 1. Synthèse

| Domaine | État Django | Écart principal |
|---|---|---|
| Authentification | 🟡 | Login JWT OK ; pas de reset mot de passe, invitation, changement de mot de passe/email |
| Utilisateurs & rôles | 🟡 | 14 rôles au lieu de 15 (`audit_controle` manquant) ; rôles globaux incomplets |
| Permissions configurables | ❌ | `module_access` et `view_settings` absents (tout l'écran Paramètres) |
| Catalogue produits | 🟡 | Produits OK ; `decoder_role_prices` absent ; tarifs voucher de structure différente |
| Localités & zones commerciales | 🟡 | `localities` absent ; zones non rattachées à un utilisateur |
| Accès produits client / quotas | ❌ | `client_product_access` et `check_client_order_allowed` absents |
| Commandes | 🟡 | Pas de circuit de validation DO → Ventes ; colonnes et statuts divergents |
| Paiements | 🟡 | Modèle séparé au lieu du flux soumission → validation sur la commande |
| Livraisons / expéditions | 🟡 | Modèle plus riche que Supabase, mais à réconcilier avec les colonnes de `orders` |
| Stock & mouvements | 🟡 | Seuil d'alerte présent, pas d'alerte stock bas ni d'entrepôt |
| Décodeurs | 🟡 | Statuts et rattachement à la commande divergents ; pas de prix par rôle |
| Vouchers | 🟡 | Génération présente ; import en masse et attribution manuelle absents |
| Abonnements (terrain) | ❌ | Le modèle Django ne correspond pas : Supabase = demande terrain avec double validation et photo |
| Documents & fichiers | ❌ | Aucun stockage (documents, avatars, photos d'abonnement) |
| Notifications | 🟡 | Modèle présent ; ~11 déclencheurs Supabase non reproduits |
| Journal d'activité / audit | 🟡 | Modèle présent ; audit automatique (6 tables) non reproduit |
| Temps réel | ❌ | 6 tables diffusées en direct côté Supabase, rien côté Django |
| Assistant IA | ❌ | Fonction `scm-assistant` (Gemini) non portée |
| Rapports / tableau de bord | 🟡 | Calculés côté front ; la pagination Django (20) casserait ces calculs |
| Tests | ❌ | 1 fichier (livraisons, 94 lignes) |

**Conclusion** : Django couvre environ **40 %** des fonctionnalités utilisées par le front. Il n'est pas prêt à être branché.

---

## 2. Détail par domaine

### 2.1 Authentification
| Fonction front (Supabase) | Django | Action |
|---|---|---|
| `signInWithPassword` | ✅ `POST /auth/token/` | Accepter l'email comme identifiant (Django utilise `username`) |
| `signUp` | 🟡 `POST /auth/register/` | Vérifier qu'aucun rôle restreint n'est attribuable |
| `resetPasswordForEmail` + page `/reset-password` | ❌ | Endpoints demande + confirmation par jeton, envoi d'email (SMTP) |
| `updateUser` (mot de passe, email) | ❌ | `POST /auth/me/password/`, `PATCH /auth/me/` |
| `getSession` / `onAuthStateChange` | 🟡 | Refresh JWT OK ; le front devra gérer le stockage et le renouvellement |
| `signOut` | ❌ | Liste noire des refresh tokens (`token_blacklist` de simplejwt) |
| Fonctions `admin-create-user`, `admin-invite-user`, `admin-update-user` | 🟡 | `UserViewSet` réservé aux rôles globaux ; ajouter invitation par email et attribution de rôle/pays |
| `handle_new_user` (crée profil + rôle à l'inscription) | ✅ | Implicite : un seul modèle `User` |
| `get_user_profile`, `get_user_role` | ✅ | `GET /auth/me/` |

### 2.2 Rôles et permissions
- Ajouter `audit_controle` à `ROLE_CHOICES` et aligner `GLOBAL_ROLES` sur le front (`administrateur`, `manager_general`, `directeur_operations`, `audit_controle`).
- **Réécrire les règles d'accès à partir des policies RLS Supabase**, table par table : c'est la vraie spécification. Les permissions Django actuelles (`IsAuthenticatedWithRole`, `IsCountryScopedOrAbove`) sont plus grossières. Exemples d'écarts :
  - `orders` : le responsable régional, le comptable et `audit_controle` lisent tout en Supabase ; en Django, ils seraient limités à leur pays ou à leurs propres commandes.
  - Modification de commande : limitée aux statuts avant expédition, avec la liste de rôles de la migration `20261028120000`.
  - Défaut DRF `IsAuthenticatedOrReadOnly` : les vues sans `permission_classes` (catalogue, stock) sont **lisibles sans connexion**. Passer le défaut à `IsAuthenticated`.
- ❌ `module_access` (activation des modules par rôle) et `view_settings` (colonnes et boutons visibles par rôle/utilisateur) : modèles + endpoints CRUD + données par défaut.
- ❌ `is_voucher_manager` : permission dédiée à la gestion des vouchers.

### 2.3 Catalogue, prix, localités
| Supabase | Django | Action |
|---|---|---|
| `pays` (id texte, nom, devise, code) | 🟡 `Country` (UUID, champs anglais) | Conserver l'id texte (ex. `TG`) pour faciliter la migration des données |
| `products` | ✅ `Product` | Aligner `voucher_formule` et `category` (`Voucher`, `Décodeur`, …) |
| `voucher_formule_prices` (formule → prix achat/vente) | 🟡 `VoucherFormulePrice` (par pays, durée, prix standard/partenaire) | Choisir un modèle ; le front lit `formule`, `prix_vente` |
| `decoder_role_prices` (prix unité/carton par rôle) | ❌ | Modèle + endpoint ; utilisé pour le prix des commandes |
| `localities` (référentiel région → localité) | ❌ | Modèle + import du référentiel (53+ lignes) + endpoint de recherche |
| `commercial_zones` (zone d'un utilisateur) | 🟡 | Ajouter le lien `user` et `created_by` |
| `client_product_access` (produits autorisés + quota mensuel) | ❌ | Modèle + endpoint + contrôle à la création de commande |

### 2.4 Commandes
| Fonction | Supabase | Django |
|---|---|---|
| Création par le client | ✅ | ✅ |
| Contrôle produits autorisés / quota (`check_client_order_allowed`) | ✅ | ❌ |
| Validation DO puis Ventes (`validee_do`, `validee_ventes`, qui, quand) | ✅ | ❌ statuts présents, aucun champ ni endpoint de validation |
| Validation facultative avant expédition | ✅ | ❌ |
| Paiement obligatoire avant expédition (PDV, grossiste) | ✅ | ✅ dans `process_order_expedition` |
| Modification atomique (`update_order_with_items`) | ✅ | ❌ |
| Annulation avec motif | ✅ (front en cours) | ❌ |
| Vente des décodeurs à la validation | ✅ trigger | 🟡 fait à l'expédition, pas à la validation |
| Attribution des vouchers à l'expédition | ✅ trigger | ✅ génère des vouchers (Supabase **attribue** des vouchers importés : à trancher) |
| Confirmation de livraison par le client (photo, note) | ✅ | ✅ via `Delivery` |
| Localité détaillée (5 niveaux) | ✅ | 🟡 un seul champ texte |

Colonnes à aligner : `client`, `total`, `created_by`, `created_by_role`, `payment_operator`, `payment_phone`, `payment_submitted_at`, `payment_validated_at/by`, `validation_do_*`, `validation_ventes_*`, `locality_*`, `delivery_date`.

### 2.5 Paiements
Supabase : le paiement est porté **par la commande** (`payment_status` : `en_attente` → `en_attente_validation` → `paye` / `refuse` / `rembourse` / `partiel`), avec soumission par le client puis validation par le comptable, et avance automatique du statut après paiement (`auto_advance_after_payment`).

Django : un modèle `Payment` séparé avec ses propres statuts (`echoue` au lieu de `refuse`, pas de `en_attente_validation`).

**Action** : garder `Payment` (utile pour l'historique et les paiements partiels) mais reproduire exactement le circuit soumission → validation → refus, et la mise à jour de `orders.payment_status`.

### 2.6 Stock, décodeurs, vouchers
- Stock : ajouter `entrepot`, l'alerte stock bas (`notify_low_stock`), les mouvements depuis toutes les actions (le front en crée dans 6 écrans).
- Décodeurs : statuts Supabase `en_stock` / `attribue` / `vendu`, `carton_no`, `assigned_order_id` ; import en masse par numéros de série.
- Vouchers : import en masse (upsert par `voucher_number`), attribution à un utilisateur, statut `utilise` lié à la validation d'un abonnement, écran « Mes vouchers ».

### 2.7 Abonnements (terrain)
Le modèle Django `Subscription` (formule, dates de début/fin) **ne correspond pas** à la table Supabase, qui représente une **demande d'abonnement saisie sur le terrain** : type, client, numéro de décodeur, formule, durée, photo, données libres, double validation DO/Ventes, motif de refus, localité, lien avec un voucher.

**Action** : remplacer le modèle et reproduire le circuit (création → `validee_do` → `validee_ventes`/`validee` ou `refusee`) avec ses notifications et la mise à jour du voucher.

### 2.8 Fichiers
| Bucket Supabase | Usage | Action Django |
|---|---|---|
| `avatars` (public) | Photo de profil | `ImageField` + stockage (disque ou S3) |
| `documents` (privé, URL signées) | Module Documents, pièces jointes commandes/livraisons/paiements | Modèle `Document` + upload + téléchargement authentifié ou URL signées |
| `subscriptions` (privé) | Photos des demandes d'abonnement | Upload + URL signées |

Prévoir le stockage en production (le conteneur actuel n'a pas de volume persistant) : S3/MinIO via `django-storages`.

### 2.9 Notifications, audit, temps réel
- **Notifications** : reproduire les 11 déclencheurs (`notify_order_created`, `_validated`, `_payment_submitted`, `_payment_received`, `_delivery_completed`, `_delivery_confirmed_by_client`, `_document_uploaded`, `_low_stock`, `_new_user`, `_subscription_created`, `_subscription_status`). Les placer dans une couche de services appelée par les vues, pas dans des signaux dispersés. Ajouter `type` et `link` au modèle.
- **Audit** : journaliser automatiquement les créations/modifications/suppressions sur `orders`, `order_items`, `products`, `stock`, `documents`, `subscriptions` (champs `pays_id`, `user_role`, `details`).
- **Temps réel** : le front écoute `orders`, `notifications`, `stock`, `stock_movements`, `activity_logs`, `module_access`, `view_settings`. Options : Django Channels (WebSocket) ou Server-Sent Events ; à défaut, rafraîchissement périodique côté front.

### 2.10 Assistant IA
Porter la fonction `scm-assistant` (appels d'outils Gemini filtrés par pays) dans un endpoint Django `POST /assistant/`. La clé `GEMINI_API_KEY` reste côté serveur.

### 2.11 API et infrastructure
- Pagination : le front charge des listes complètes pour ses calculs (tableau de bord, rapports). Soit désactiver la pagination sur ces endpoints, soit ajouter des endpoints d'agrégation dédiés.
- Filtres : le front filtre par pays, statut, dates, créateur → `django-filter`.
- Base : PostgreSQL dédié (pas SQLite), connexion via `backend/.env`, `DEFAULT_AUTO_FIELD` cohérent avec les UUID.
- Production : `DEBUG=False`, `CORS_ALLOW_ALL_ORIGINS` désactivé, Gunicorn, proxy `/api` dans `nginx.conf`, Dockerfile backend.
- Dépôt : `backend/` n'est pas suivi par git ; ajouter un `.gitignore` (`venv/`, `db.sqlite3`, `.env`, `media/`).

---

## 3. Migration des données (Supabase → PostgreSQL Django)
- Script d'export/import par table, dans l'ordre des dépendances (pays → utilisateurs → produits → stock → commandes → lignes → paiements → vouchers/décodeurs → abonnements → documents → journaux).
- **Utilisateurs** : Supabase stocke des mots de passe bcrypt (`$2a$`). Un hasher Django personnalisé peut les vérifier puis les re-hacher à la première connexion ; sinon, réinitialisation de mot de passe pour tous.
- **Fichiers** : copier les 3 buckets vers le nouveau stockage et réécrire les chemins.
- Conserver les UUID existants pour ne pas casser les liens.

---

## 4. Plan de mise à niveau (avant tout branchement du front)

| Étape | Contenu | Estimation |
|---|---|---|
| 0. Socle | Git + `.gitignore`, PostgreSQL dédié, `.env`, défaut `IsAuthenticated`, `django-filter`, structure de services | 1 j |
| 1. Modèle de données | Réaligner tous les modèles sur le schéma Supabase (colonnes, statuts, id texte des pays, tables manquantes) ; nouvelles migrations Django depuis zéro | 3–4 j |
| 2. Auth & utilisateurs | Login par email, reset/changement de mot de passe, invitation, déconnexion, gestion admin | 2 j |
| 3. Permissions | Règles par table reprises des policies RLS, `module_access`, `view_settings`, gestionnaire de vouchers | 3 j |
| 4. Circuits métier | Validation DO/Ventes, paiement soumis/validé/refusé, expédition, livraison, annulation, modification atomique, quotas clients, abonnements terrain | 5–6 j |
| 5. Effets automatiques | Notifications (11), audit (6 tables), alerte stock bas, mouvements de stock, vouchers et décodeurs | 3 j |
| 6. Fichiers | Documents, avatars, photos d'abonnement, URL signées, stockage S3 | 2 j |
| 7. Temps réel & assistant | WebSocket/SSE pour 7 flux, endpoint assistant IA | 3 j |
| 8. Tests de parité | Tests par rôle et par circuit, calqués sur les comportements Supabase | 4–5 j |
| 9. Migration des données | Scripts d'import, mots de passe bcrypt, fichiers, répétition à blanc | 2–3 j |

**Total : environ 28 à 32 jours de développement** avant de rebrancher le front, qui demandera ensuite de remplacer ~100 appels Supabase et l'authentification (estimation séparée).

## 5. Décisions à prendre
1. **Vouchers** : les générer (Django actuel) ou attribuer des vouchers importés (Supabase actuel) ?
2. **Temps réel** : WebSocket (Django Channels) ou simple rafraîchissement périodique ?
3. **Mots de passe** : migration transparente (hasher bcrypt) ou réinitialisation pour tous ?
4. **Hébergement** de PostgreSQL et des fichiers en production.
