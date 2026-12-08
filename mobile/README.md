# Mandi's Africa — application mobile (Flutter)

Application mobile de la plateforme, pour **tous les rôles**. Elle utilise le même backend Django que le web
et applique les mêmes règles par rôle (Django reste juge des droits).

## Lancer l'app

Le backend Django doit tourner (voir `backend/README.md`).

```bash
cd mobile
flutter pub get

# Émulateur Android : le backend local est joint via http://10.0.2.2:8000 (par défaut)
flutter run

# Autre adresse (téléphone réel sur le même réseau, serveur de production…)
flutter run --dart-define=API_URL=https://api.mondomaine.com
```

Build de production :

```bash
flutter build apk --release --dart-define=API_URL=https://api.mondomaine.com
flutter build ipa --release --dart-define=API_URL=https://api.mondomaine.com
```

> En production, utilisez une adresse **HTTPS** : le HTTP en clair n'est autorisé que dans la version de
> développement Android (`android/app/src/debug/AndroidManifest.xml`).

### Version web et iPhone

En production, l'image Docker `web` construit la version web et la sert sur `https://<domaine>/m/` ; elle
appelle alors l'API du même domaine. Sur iPhone, on l'ouvre dans Safari puis Partager → « Sur l'écran
d'accueil » (l'app l'explique sur sa page de connexion). Voir `docs/deploiement.md`.

Pour tester en local dans un navigateur, indiquez l'adresse du backend (sinon l'app appelle le domaine qui
la sert) et servez `build/web` depuis une origine autorisée par `CORS_ALLOWED_ORIGINS` du backend :

```bash
flutter build web --dart-define=API_URL=http://127.0.0.1:8000
python -m http.server 5173 --bind 127.0.0.1 --directory build/web
```

## Ce que fait l'app

| Écran | Contenu |
|---|---|
| Connexion | Email et mot de passe (`/api/v1/auth/token/`), mot de passe oublié |
| Accueil | Chiffre clé du rôle, actions rapides, bloc « À traiter », dernières commandes |
| Commandes | Filtres (à traiter, en cours, livrées…), recherche, fiche avec suivi des étapes |
| Fiche commande | Actions selon le rôle : valider (DO, Ventes), valider ou rejeter le paiement, expédier, payer par Mobile Money, confirmer la réception, annuler |
| Nouvelle commande | Produits, formule des vouchers, prix décodeur par rôle, zone de livraison (commercial terrain), contrôle des autorisations client |
| Modules | Modules ouverts au rôle (table `module_access`), ceux du web signalés |
| Paiements, Livraisons, Stocks, Abonnements | Listes filtrées et chiffres clés |
| Alertes | Notifications, marquage comme lues |
| Profil | Informations personnelles, mot de passe, thème clair/sombre/automatique |

## Organisation du code

```
lib/
  core/
    api.dart        client Django : session JWT (rafraîchie automatiquement), lecture/écriture PostgREST
    app_state.dart  utilisateur connecté, modules autorisés, marque et thème
    data.dart       requêtes et écritures métier (mêmes données que le web) + actions possibles par commande
    roles.dart      règles par rôle reprises du web (src/lib/roles.ts, orderFlow.ts, useModuleAccess.ts)
    theme.dart      thème de la plateforme (couleurs, police Plus Jakarta Sans, rayon 14 px)
    format.dart     montants F CFA, dates, libellés et couleurs des statuts
  screens/          un fichier par écran
  widgets/          composants partagés (cartes, pastilles, listes)
```

Identité visuelle : bleu New World pour les partenaires terrain (point de vente, boutique, commercial
terrain, grossiste), orange Mandi's pour les autres rôles, comme sur le web.

## Limites de cette première version

- Abonnements, documents, produits, rapports, utilisateurs et paramètres : consultation sur le web
  (les abonnements sont listés, pas encore créés depuis le mobile).
- Paiement par bordereau et photo de réception : sur le web pour l'instant.
- Pas de notifications push : les alertes sont lues à l'ouverture et en tirant pour actualiser.
