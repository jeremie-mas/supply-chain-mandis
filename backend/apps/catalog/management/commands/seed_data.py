"""
Données de démarrage pour le développement local.

En production, les données viennent de la migration Supabase → Django (étape C1) ;
cette commande ne sert qu'à disposer d'une base de travail cohérente avec Supabase.
Elle est idempotente : on peut la relancer sans créer de doublons.
"""
import os
import secrets

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.accounts.models import ModuleAccess
from apps.catalog.models import DecoderRolePrice, Pays, Product, VoucherFormulePrice
from apps.inventory.models import Stock

User = get_user_model()

PAYS = [
    {'id': 'tg', 'nom': 'Togo', 'code': 'TG', 'devise': 'F CFA'},
    {'id': 'ci', 'nom': "Côte d'Ivoire", 'code': 'CI', 'devise': 'F CFA'},
    {'id': 'bj', 'nom': 'Bénin', 'code': 'BJ', 'devise': 'F CFA'},
]

# Les 3 produits globaux du catalogue (seed.sql des anciennes migrations Supabase)
PRODUCTS = [
    {'name': 'Décodeur STB', 'reference': 'STB-B29H', 'category': 'Décodeur', 'sous_type': 'STB',
     'description': 'Décodeur New World TV (modèle B29H)', 'unite': 'carton', 'colisage': '20 décodeurs / carton'},
    {'name': 'Kit Parabole', 'reference': 'KIT-PARABOLE', 'category': 'Kit Parabole',
     'description': 'Kit parabole complet', 'unite': 'pièce'},
    {'name': 'Voucher', 'reference': 'VOUCHER', 'category': 'Voucher',
     'description': 'Voucher / code promotionnel', 'unite': 'pièce'},
]

# Migration 20260702105608_pricing_vouchers_decoders
VOUCHER_PRICES = {'friendly': 1500, 'queen': 2500, 'king': 5000}
DECODER_PRICES = {
    'client_grossiste': (3500, 70000),
    'point_de_vente': (4000, 80000),
    'boutique': (5000, 100000),
    'commercial_terrain': (4000, 80000),
}

# Modules activés par défaut (migrations module_access de Supabase)
ALL_MODULES = ['orders', 'inventory', 'products', 'deliveries', 'payments', 'users',
               'countries', 'reports', 'settings', 'activity', 'subscriptions']
MODULE_ACCESS = {
    'manager_general': ALL_MODULES,
    'directeur_operations': ALL_MODULES,
    'responsable_operations_pays': ['orders', 'inventory', 'payments', 'users', 'activity'],
    'responsable_ventes': ['orders', 'deliveries', 'payments'],
    'comptable': ['payments', 'reports'],
    'responsable_logistique': ['inventory', 'products', 'deliveries'],
    'vendeur': ['products', 'subscriptions'],
    'point_de_vente': ['subscriptions'],
    'boutique': ['subscriptions'],
    'commercial_terrain': ['subscriptions'],
}


class Command(BaseCommand):
    help = 'Crée les données de démarrage (pays, produits, prix, accès modules, administrateur).'

    @transaction.atomic
    def handle(self, *args, **options):
        for data in PAYS:
            Pays.objects.update_or_create(id=data['id'], defaults=data)
        self.stdout.write(f'Pays : {Pays.objects.count()}')

        for data in PRODUCTS:
            Product.objects.update_or_create(reference=data['reference'], defaults={**data, 'pays': None})
        self.stdout.write(f'Produits : {Product.objects.count()}')

        for formule, prix in VOUCHER_PRICES.items():
            VoucherFormulePrice.objects.update_or_create(formule=formule, defaults={'prix_vente': prix})
        for role, (unite, carton) in DECODER_PRICES.items():
            DecoderRolePrice.objects.update_or_create(
                role=role, defaults={'prix_unite': unite, 'prix_carton': carton},
            )

        for role, modules in MODULE_ACCESS.items():
            for module_key in modules:
                ModuleAccess.objects.get_or_create(role=role, module_key=module_key)
        self.stdout.write(f'Accès modules : {ModuleAccess.objects.count()}')

        togo = Pays.objects.get(id='tg')
        for product in Product.objects.all():
            Stock.objects.get_or_create(product=product, pays=togo, defaults={'quantite': 0})

        self._create_admin()
        self.stdout.write(self.style.SUCCESS('Données de démarrage prêtes.'))

    def _create_admin(self):
        email = os.getenv('SEED_ADMIN_EMAIL') or 'admin@mandis.dev'
        if User.objects.filter(email=email).exists():
            return
        # Mot de passe lu depuis SEED_ADMIN_PASSWORD, sinon généré (jamais de mot de passe fixe dans le dépôt)
        password = os.getenv('SEED_ADMIN_PASSWORD') or secrets.token_urlsafe(16)
        User.objects.create_superuser(
            email=email, password=password, first_name='Administrateur', last_name='Principal',
        )
        if os.getenv('SEED_ADMIN_PASSWORD'):
            self.stdout.write(self.style.SUCCESS(f'Administrateur créé : {email} (mot de passe : SEED_ADMIN_PASSWORD)'))
        else:
            self.stdout.write(self.style.SUCCESS(f'Administrateur créé : {email} / {password}'))
