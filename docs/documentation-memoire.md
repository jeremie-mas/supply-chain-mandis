# Mandi's @frica Network
## Supply Chain & Logistics Management
### Documentation projet — Chapitres 2 à 6

**Projet :** supply-chain-mandis  
**Client / Partenaire :** New World TV — Mandi's Africa  
**Périmètre géographique :** Côte d'Ivoire, Sénégal, Mali, Burkina Faso, Togo, Bénin  
**Date :** Août 2026

---

# CHAPITRE 2 — ÉTUDE PRÉALABLE DU PROJET (ÉTUDE DE L'EXISTANT)

## 2.1 Présentation du projet (système proposé)

**Mandi's @frica Network** est une plateforme web de gestion de la supply chain conçue pour la distribution de produits pay-TV (décodeurs STB, kits parabole, vouchers d'abonnement) sur **6 pays d'Afrique de l'Ouest francophone** : Côte d'Ivoire, Sénégal, Mali, Burkina Faso, Togo et Bénin.

Le système centralise :

- la gestion des **stocks** et des **mouvements** ;
- le cycle de vie des **commandes** (création → validation → préparation → livraison) ;
- le suivi des **paiements** (Orange Money, MTN MoMo, Moov Money, Wave) ;
- la traçabilité des **décodeurs** (numéros de série, cartons de 20 unités) ;
- la gestion des **vouchers** (formules Friendly / Queen / King, attribution FIFO) ;
- les **abonnements TV** (PDV, boutique, showroom) ;
- les **tableaux de bord**, rapports et assistant IA.

**Architecture retenue :** application web SPA (React) + backend-as-a-service Supabase (PostgreSQL, Auth, Storage, Edge Functions).

## 2.2 Problématique (dysfonctionnements actuels dans la chaîne)

| Dysfonctionnement | Impact |
|---|---|
| Gestion manuelle (Excel, WhatsApp) | Erreurs de stock, doublons, retards |
| Absence de traçabilité des décodeurs | Perte de visibilité sur les numéros de série vendus |
| Workflows hétérogènes selon les rôles | Confusion paiement avant/après livraison |
| Multi-pays sans outil unifié | Données fragmentées, reporting incohérent |
| Vouchers mal gérés | Risque d'expiration, attribution non FIFO |
| Validations bloquantes | Retards d'expédition |
| Absence d'audit centralisé | Difficulté de conformité et de recouvrement |
| Anomalies non détectées | Ruptures, commandes en attente, litiges livraison |

**Problématique formulée :**

> Comment digitaliser et harmoniser la chaîne d'approvisionnement multi-pays de New World TV, en garantissant traçabilité, contrôle des accès par rôle et visibilité opérationnelle en temps réel ?

## 2.3 Objectifs généraux et spécifiques

### Objectif général

Concevoir et mettre en œuvre une plateforme intégrée de gestion supply chain pour la distribution pay-TV en Afrique de l'Ouest.

### Objectifs spécifiques

1. Centraliser stocks, commandes, livraisons et paiements sur une plateforme unique.
2. Implémenter **14 rôles métier** avec droits différenciés.
3. Assurer la traçabilité unitaire des décodeurs et des vouchers.
4. Automatiser les effets de bord (décrément stock, attribution décodeur/voucher à l'expédition).
5. Fournir des KPI et alertes (ruptures, anomalies, retards).
6. Permettre l'export de rapports (PDF, CSV).
7. Préparer une extension mobile (Capacitor Android).

## 2.4 Résultats attendus

| Résultat | Indicateur |
|---|---|
| Réduction des erreurs de stock | Mouvements tracés, seuils d'alerte |
| Traçabilité complète | Chaque décodeur lié à une commande |
| Accélération des flux | Expédition possible sans validation DO/Ventes obligatoire |
| Visibilité multi-pays | Tableaux de bord par pays et global |
| Sécurisation des accès | RLS PostgreSQL + rôles + modules configurables |
| Aide à la décision | Assistant IA (Gemini) sur données live |
| Auditabilité | Journal d'activité (activity_logs) |

## 2.5 Analyse de l'existant (flux, acteurs, outils, points faibles)

### Flux actuel (avant digitalisation)

```
Fournisseur → Entrepôt pays → Responsable logistique
    → Commercial / PDV / Boutique → Client final
         ↕ Paiement mobile money (hors système)
```

### Acteurs (14 rôles)

| Catégorie | Rôles |
|---|---|
| Supervision globale | Administrateur, Manager général, Directeur opérations |
| Niveau pays / région | Resp. opérations pays, Resp. régional, Resp. ventes, Comptable, Resp. logistique |
| Terrain / client | Vendeur, PDV, Commercial terrain, Boutique, Client grossiste, Client direct |

### Outils existants (avant projet)

- Feuilles Excel pour stocks et commandes
- WhatsApp / appels pour validations
- Registres papier pour numéros de série
- Pas de base centralisée multi-pays

### Points faibles

- Pas de contrôle d'accès granulaire
- Pas de workflow commande standardisé
- Pas d'alertes automatiques
- Reporting manuel et tardif

## 2.6 Critique de l'existant

L'existant présente une **adéquation fonctionnelle faible** face à la complexité métier :

- **14 profils** avec règles de paiement/livraison différentes ;
- **3 types de produits** (décodeur unitaire, kit, voucher avec formule) ;
- **6 juridictions** avec même devise mais entrepôts distincts.

Les outils manuels ne supportent ni la **traçabilité sérialisée**, ni les **déclencheurs automatiques** (stock, vouchers FIFO), ni la **sécurité multi-tenant** par pays.

## 2.7 Proposition de solution

### Approche logicielle

- **Frontend :** SPA React + TypeScript (Vite, shadcn/ui, Tailwind)
- **Backend :** Supabase (PostgreSQL + Auth + Storage + Edge Functions Deno)
- **Logique métier :** triggers PostgreSQL + règles frontend (orderFlow.ts)
- **IA :** Edge Function scm-assistant (Gemini 2.0 Flash)
- **Mobile (prévu) :** Capacitor Android (app.mandisafrica.pro)

### Approche matérielle

- Postes de travail / smartphones des opérateurs terrain
- Connexion Internet (4G/Wi-Fi)
- Pas de capteurs IoT : traçabilité via **saisie/scan** des numéros de série et photos de livraison (Storage Supabase)
- Hébergement : conteneur Docker (nginx) + Supabase Cloud

## 2.8 Étude technique et financière

### Stack technique

| Couche | Technologie |
|---|---|
| Présentation | React 18, TypeScript, Vite 5, Tailwind, shadcn/ui |
| État serveur | TanStack React Query |
| Données | PostgreSQL (Supabase), RLS |
| Auth | Supabase Auth (email/mot de passe) |
| Fichiers | Supabase Storage |
| Serverless | Edge Functions Deno |
| Déploiement | Docker + nginx |
| Mobile | Capacitor 8 (Android) |

### Estimation des coûts (indicatif, annuel)

| Poste | Estimation |
|---|---|
| Supabase Pro | 300–600 USD/an |
| Hébergement VPS / cloud (frontend) | 120–360 USD/an |
| Domaine + SSL | 20 USD/an |
| Gemini API (assistant IA) | 50–200 USD/an |
| Développement (projet académique) | Coût interne / stage |
| **Total exploitation légère** | **500–1 200 USD/an** |

### Planning indicatif

| Phase | Durée | Livrables |
|---|---|---|
| Analyse & conception | 4 sem. | UML, MER, specs |
| MVP (auth, commandes, stock) | 6 sem. | Version alpha |
| Modules avancés (décodeurs, vouchers, abonnements) | 4 sem. | Version bêta |
| Tests, déploiement, formation | 2 sem. | Production |
| **Total** | **16 sem.** | Plateforme opérationnelle |

---

# CHAPITRE 3 — ANALYSE ET CONCEPTION

## 3.1 Méthodologie adoptée

- **Analyse orientée objet (OO)** : entités métier (Commande, Stock, Décodeur, Voucher…)
- **UML** : cas d'utilisation, activités, séquences
- **Agile / Scrum** : sprints de 2 semaines, livraisons incrémentales
- **Approche BaaS** : logique métier répartie entre frontend, triggers SQL et Edge Functions

## 3.2 Modélisation

### Diagramme de contexte

Le système Mandi's @frica Network interagit avec :

- **Acteurs internes :** managers, responsables logistique, commerciaux, PDV, comptables, administrateurs
- **Acteurs externes :** clients finaux, opérateurs mobile money
- **Sous-systèmes :** application React, Supabase (PostgreSQL, Auth, Storage), assistant IA Gemini

### Cas d'utilisation principaux

| Acteur | Cas d'utilisation |
|---|---|
| PDV / Boutique | Créer commande, payer, confirmer livraison |
| Resp. logistique | Préparer, expédier, gérer stock |
| Resp. ventes / DO | Valider commande (optionnel) |
| Comptable | Valider paiements, rapports financiers |
| Administrateur | Gérer utilisateurs, modules, paramètres |
| Manager | Consulter KPI, rapports multi-pays |

### Workflow commande (diagramme d'activités)

```
[Création] → [Validation DO*] → [Validation Ventes*] → [Préparation]
    → [Expédition] → [Livraison] → [Confirmation]
         ↕ Paiement (avant ou après selon rôle)
* étapes optionnelles
```

**Règles métier clés :**

- **Paiement avant livraison :** point_de_vente, client_grossiste
- **Livraison avant paiement :** commercial_terrain, boutique
- La logistique n'expédie les commandes PDV/grossiste qu'**après paiement**

### Statuts commande

`en_attente` → `validee_do` → `validee_ventes` → `en_preparation` → `en_livraison` → `livree` / `annulee`

Les effets de bord (décrément stock, attribution décodeur/voucher) se déclenchent à l'**expédition** (`en_livraison`).

## 3.3 Architecture fonctionnelle et technique

### Architecture fonctionnelle (modules)

| Module | Route | Fonction |
|---|---|---|
| Tableau de bord | /dashboard | KPI, graphiques, alertes |
| Commandes | /dashboard/orders | CRUD, workflow, paiement |
| Stocks | /dashboard/inventory | Niveaux, mouvements, décodeurs |
| Produits | /dashboard/products | Catalogue |
| Livraisons | /dashboard/deliveries | Suivi expédition |
| Paiements | /dashboard/payments | Enregistrement, validation |
| Abonnements | /dashboard/subscriptions | Demandes TV |
| Rapports | /dashboard/reports | Export PDF/CSV |
| Assistant IA | /dashboard/assistant | Chatbot SCM |
| Paramètres | /dashboard/settings | Users, modules, tarifs |

### Architecture technique

```
┌─────────────────────────────────────────┐
│  Tier Présentation                      │
│  React SPA (Vite) + Capacitor Android   │
└──────────────────┬──────────────────────┘
                   │ HTTPS (Supabase JS)
┌──────────────────▼──────────────────────┐
│  Tier Application (distribué)           │
│  • Hooks React + validations Zod        │
│  • Edge Functions (admin, IA)           │
│  • Triggers PostgreSQL (stock, vouchers)│
│  • Realtime (notifications, sync)       │
└──────────────────┬──────────────────────┘
                   │
┌──────────────────▼──────────────────────┐
│  Tier Données                           │
│  PostgreSQL + Storage + Auth (Supabase) │
└─────────────────────────────────────────┘
```

**Note :** architecture **SPA + BaaS serverless** (pas de serveur applicatif dédié type Django/Node en production).

## 3.4 Modèle de données (MER) et diagramme de classes

### Entités principales

```
PAYS ──< PROFILES ──< USER_ROLES
  │
  ├──< STOCK >── PRODUCTS
  ├──< ORDERS ──< ORDER_ITEMS >── PRODUCTS
  │       ├──< DECODERS
  │       └──< VOUCHERS (attribués)
  ├──< SUBSCRIPTIONS
  ├──< STOCK_MOVEMENTS
  ├──< DOCUMENTS
  └──< NOTIFICATIONS / ACTIVITY_LOGS
```

### Tables clés

| Table | Rôle |
|---|---|
| pays | Pays (CI, SN, ML, BF, TG, BJ) |
| profiles | Profil utilisateur + pays_id |
| user_roles | Rôle métier (enum app_role) |
| products | STB-B29H, KIT-PARABOLE, VOUCHER |
| stock | Quantité par produit/pays/entrepôt |
| orders / order_items | Commandes et lignes |
| decoders | Numéro série, carton, statut, commande |
| vouchers | Numéro, secret, formule, expiration, FIFO |
| module_access | Activation modules par rôle |
| activity_logs | Audit |

### Produits du catalogue

- **STB-B29H** — Décodeur (set-top box)
- **KIT-PARABOLE** — Kit parabole satellite
- **VOUCHER** — Voucher d'abonnement (formule Friendly / Queen / King)

## 3.5 Scénarios et cas de tests

| ID | Scénario | Résultat attendu |
|---|---|---|
| TC-01 | PDV crée commande décodeur | Commande en_attente, stock non décrémenté |
| TC-02 | PDV paie puis logistique expédie | Stock décrémenté, décodeur attribué |
| TC-03 | Boutique expédie sans paiement | Autorisé (paiement différé) |
| TC-04 | PDV confirme livraison sans paiement | Refusé |
| TC-05 | Expédition commande voucher | Voucher FIFO attribué (formule correcte) |
| TC-06 | Stock sous seuil | Alerte dashboard (vigilance → rupture) |
| TC-07 | Utilisateur sans accès module | Redirection /unauthorized |
| TC-08 | Export rapport commandes | Fichier PDF/CSV généré |

**État des tests automatisés :** Vitest configuré, couverture minimale. Qualité assurée par TypeScript, RLS PostgreSQL et tests manuels.

---

# CHAPITRE 4 — RÉALISATION ET MISE EN ŒUVRE

## 4.1 Matériels et logiciels utilisés

### Matériel

- PC développeur (Windows/Linux/macOS)
- Serveur/VPS ou cloud pour le conteneur frontend
- Smartphones Android (Capacitor, déploiement terrain futur)

### Logiciels

- Node.js 20, npm, Vite, Git
- VS Code / Cursor
- Supabase CLI + Dashboard
- Docker Desktop
- Android Studio (build APK)

## 4.2 Implémentation

### Frontend

- **Pages :** Orders.tsx, Inventory.tsx, Deliveries.tsx, Payments.tsx, Subscriptions.tsx, etc.
- **Auth :** AuthContext.tsx (session Supabase, sélection pays)
- **Guards :** ProtectedRoute.tsx, useModuleAccess.ts
- **Export :** jsPDF, xlsx

### Backend (Supabase)

- **40+ migrations SQL** : schéma, RLS, triggers, RPC
- **Edge Functions :**
  - admin-create-user, admin-update-user, admin-invite-user
  - scm-assistant (IA avec outils Supabase)

### API

Accès via **PostgREST** auto-généré et RPC :

```typescript
supabase.from('orders').select('*, order_items(*)')
supabase.rpc('check_client_order_allowed', { _items })
supabase.functions.invoke('scm-assistant', { body: { messages } })
```

### Traçabilité matérielle (décodeurs)

- Table decoders : numéro de série, numéro de carton (20 unités/carton)
- Statuts : en_stock → attribue → vendu
- Attribution automatique à l'expédition via trigger PostgreSQL

## 4.3 Architecture technique détaillée

```
src/
├── pages/           # Écrans métier
├── components/      # UI (sidebar, décodeurs, vouchers…)
├── contexts/        # AuthContext
├── hooks/           # Notifications, module access, realtime
├── lib/             # orderFlow, roles, stockAlerts, export
├── types/auth.ts    # 14 rôles, 6 pays
└── integrations/supabase/

supabase/
├── migrations/      # Schéma PostgreSQL
└── functions/       # Edge Functions Deno
```

**Temps réel :** channels Supabase pour notifications et sync des paramètres admin.

## 4.4 Extraits de code / services implémentés

### Configuration des pays (src/types/auth.ts)

```typescript
export const PAYS_LIST: Pays[] = [
  { id: 'ci', nom: 'Côte d\'Ivoire', devise: 'F CFA', code: 'CI' },
  { id: 'sn', nom: 'Sénégal', devise: 'F CFA', code: 'SN' },
  { id: 'ml', nom: 'Mali', devise: 'F CFA', code: 'ML' },
  { id: 'bf', nom: 'Burkina Faso', devise: 'F CFA', code: 'BF' },
  { id: 'tg', nom: 'Togo', devise: 'F CFA', code: 'TG' },
  { id: 'bj', nom: 'Bénin', devise: 'F CFA', code: 'BJ' },
];
```

### Règles de flux commande (src/lib/orderFlow.ts)

```typescript
export const PAY_BEFORE_DELIVERY_ROLES = ['client_grossiste', 'point_de_vente'];
export const DELIVER_BEFORE_PAY_ROLES = ['commercial_terrain', 'boutique'];
```

### Dockerfile (déploiement)

```dockerfile
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

## 4.5 Sécurité et gestion des accès

| Niveau | Mécanisme |
|---|---|
| Authentification | Supabase Auth (email/mot de passe, JWT) |
| Autorisation frontend | ProtectedRoute, ROLES_CONFIG, useModuleAccess |
| Autorisation backend | Row-Level Security (RLS) sur toutes les tables |
| Fonctions sécurisées | has_role(), get_user_role() (SECURITY DEFINER) |
| Admin | Edge Functions avec service role + vérification rôle |
| Audit | activity_logs + log_activity() RPC |
| Isolation pays | pays_id sur profils + policies RLS |
| IA | JWT validé en Edge Function, requêtes scopées par pays |

---

# CHAPITRE 5 — GUIDE DE DÉPLOIEMENT ET D'EXPLOITATION

## 5.1 Pré-requis matériels et logiciels

### Serveur frontend

- Linux (Ubuntu 22.04+ recommandé)
- 1 vCPU, 1 Go RAM minimum
- Docker 24+

### Supabase (cloud)

- Projet Supabase créé
- Variables : VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
- Secrets Edge Functions : GEMINI_API_KEY, service role key

### Build local

```bash
npm install
npm run build
docker build -t mandis-scm .
docker run -p 80:80 mandis-scm
```

## 5.2 Procédure de déploiement

### Frontend (Docker + nginx)

1. Cloner le dépôt
2. Créer le fichier .env avec les clés Supabase
3. Exécuter npm run build
4. Exécuter docker build -t mandis-scm .
5. Déployer le conteneur (VPS, Railway, Render, etc.)
6. Configurer HTTPS (Let's Encrypt / reverse proxy)

### Supabase

1. supabase link --project-ref \<ref\>
2. supabase db push (migrations)
3. supabase functions deploy (admin + assistant)
4. Configurer les secrets dans le dashboard

### Mobile (optionnel)

```bash
npm run build
npx cap sync android
npx cap open android
```

## 5.3 Supervision et maintenance

| Aspect | Outil / action |
|---|---|
| Logs applicatifs | Dashboard Supabase (Edge Functions, Postgres) |
| Disponibilité frontend | Health check HTTP port 80 |
| Sauvegardes | Backups automatiques Supabase (Pro) |
| Migrations | supabase/migrations/ versionnées Git |
| SLA indicatif | 99 % uptime (Supabase Pro + VPS fiable) |
| Maintenance | Mises à jour npm, migrations SQL, rotation clés API |

## 5.4 Plan de formation des utilisateurs

| Public | Durée | Contenu |
|---|---|---|
| Administrateurs | 2 h | Users, rôles, modules, paramètres |
| Resp. logistique | 3 h | Stock, expédition, décodeurs, vouchers |
| Commerciaux / PDV | 2 h | Création commande, paiement, livraison |
| Comptables | 1 h 30 | Paiements, rapports, validation |
| Managers | 1 h | Dashboard KPI, rapports multi-pays |
| Support | 1 h | Assistant IA, anomalies, escalade |

---

# CHAPITRE 6 — GUIDE D'UTILISATION

## 6.1 Utilisation pour les opérateurs

### Réception / stock (Resp. logistique)

1. Aller dans **Stocks** → consulter niveaux par pays/entrepôt
2. Enregistrer une **entrée** (réception cartons décodeurs)
3. Importer ou saisir les **numéros de série** (20 par carton)
4. Surveiller les **alertes** (seuil vigilance → rupture)

### Préparation / expédition

1. **Commandes** → filtrer validee_* ou en_preparation
2. Préparer le colis (décodeurs + kit + voucher si applicable)
3. Cliquer **Expédier** → statut en_livraison
   - Stock décrémenté automatiquement
   - Décodeurs/vouchers attribués

### Point de vente (paiement avant livraison)

1. **Nouvelle commande** → choisir produits et quantités
2. **Payer** (Orange Money, MTN, etc.)
3. Attendre expédition logistique
4. **Confirmer livraison** à réception

### Commercial terrain (livraison avant paiement)

1. Créer commande pour le client
2. Logistique expédie **sans paiement préalable**
3. Livrer au client → confirmer livraison
4. Encaisser paiement ensuite dans **Paiements**

## 6.2 Utilisation pour les managers

### Tableau de bord (/dashboard)

- KPI : commandes du jour, CA, stock critique, livraisons en cours
- Graphiques Recharts (évolution commandes, répartition par statut)
- Recommandations d'anomalies (stock bas, paiements en attente, retards)

### Rapports (/dashboard/reports)

- Filtres par période, pays, statut
- Export **PDF** ou **CSV**

### Paramètres (admin)

- Gestion utilisateurs et rôles
- Activation modules par rôle (module_access)
- Tarifs décodeurs par rôle, prix vouchers par formule

### Assistant IA (/dashboard/assistant)

- Questions en langage naturel : « Quel est le stock de décodeurs en CI ? »
- Réponses basées sur données live Supabase

## 6.3 Scénarios d'exploitation courante

### Scénario A — Commande PDV standard

```
PDV crée commande (2 décodeurs + 2 vouchers Queen)
  → PDV paie via Orange Money
  → Logistique expédie
  → PDV confirme livraison
  → Décodeurs passent en "vendu", vouchers attribués
```

### Scénario B — Commercial terrain avec crédit

```
Commercial crée commande pour boutique partenaire
  → Logistique expédie sans paiement
  → Commercial livre et confirme
  → Paiement enregistré sous 7 jours
  → Comptable valide le paiement
```

### Scénario C — Alerte rupture stock

```
Stock décodeurs CI < seuil_min
  → Dashboard affiche alerte "urgence"
  → Manager consulte rapport stock
  → Resp. logistique planifie réapprovisionnement
```

### Scénario D — Abonnement TV showroom

```
Vendeur crée demande abonnement (client + n° décodeur)
  → Resp. régional valide
  → Document justificatif uploadé (Storage)
  → Historique tracé dans activity_logs
```

---

## Synthèse

Cette documentation couvre les chapitres 2 à 6 du projet **Mandi's @frica Network — Supply Chain & Logistics Management**, plateforme de distribution pay-TV multi-pays pour New World TV.

**Points forts :**

- 14 rôles et workflows différenciés
- Traçabilité sérialisée des décodeurs
- Architecture serverless moderne (Supabase)
- Couverture 6 pays Afrique de l'Ouest
- Assistant IA intégré (Gemini)

---

*Document généré automatiquement à partir du dépôt supply-chain-mandis.*
