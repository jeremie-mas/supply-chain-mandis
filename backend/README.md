# Backend Django REST Framework — Supply Chain Mandis

Serveur backend REST API pour l'application de gestion de la chaîne d'approvisionnement (Supply Chain Mandis).

## Architecture

Le backend est structuré en applications Django par domaine métier (`apps/`) :
- `accounts` : Authentification JWT, Utilisateurs, Profils & Rôles.
- `catalog` : Pays, Zones commerciales, Catalogue des Produits (STB-B29H, Kit Parabole, Voucher) et Tarifs.
- `inventory` : Stock par localisation, Décodeurs (numéros de série) & Mouvements de stock.
- `orders` : Commandes, Lignes de commande & Génération de Vouchers.
- `deliveries` : Expéditions logistiques, Livraisons et suivi transporteurs.
- `payments` : Transactions de paiement, Méthodes Mobile Money / Carte, Abonnements.
- `activity` : Traçabilité / Logs d'activités & Notifications utilisateur.

---

## Guide de démarrage rapide

### 1. Prérequis
- Python 3.10+ (Python 3.13 recommandé)
- pip

### 2. Création et activation de l'environnement virtuel
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
```

### 3. Installation des dépendances
```powershell
pip install -r requirements.txt
```

### 4. Configuration de l'environnement (`.env`)
Copiez le fichier exemple `.env.example` en `.env` :
```powershell
cp .env.example .env
```

### 5. Migrations de la base de données
```powershell
python manage.py makemigrations
python manage.py migrate
```

### 6. Insertion des données de démonstration / démarrage
```powershell
python manage.py seed_data
```

### 7. Lancement du serveur API
```powershell
python manage.py runserver 8000
```
Le serveur sera disponible sur **`http://127.0.0.1:8000/`**.

---

## Endpoints principaux

- **Documentation Interactive Swagger UI** : `http://127.0.0.1:8000/api/docs/swagger/`
- **Documentation Redoc** : `http://127.0.0.1:8000/api/docs/redoc/`
- **Connexion Auth JWT** : `POST /api/v1/auth/token/`
- **Rafraîchissement JWT** : `POST /api/v1/auth/token/refresh/`
- **Utilisateur connecté** : `GET /api/v1/auth/me/`
- **Catalogue Produits** : `GET /api/v1/catalog/products/`
- **Stocks** : `GET /api/v1/inventory/stocks/`
- **Décodeurs** : `GET /api/v1/inventory/decoders/`
- **Commandes** : `GET /api/v1/orders/orders/`
- **Expéditions** : `GET /api/v1/deliveries/expeditions/`
- **Paiements** : `GET /api/v1/payments/payments/`

---

## Identifiants de connexion par défaut (Générés par `seed_data`)
- **Email** : `admin@mandis.dev`
- **Mot de passe** : valeur de `SEED_ADMIN_PASSWORD` dans `backend/.env`, sinon généré aléatoirement et affiché par `seed_data`
- **Rôle** : `Super Administrateur`
