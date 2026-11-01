import os
import secrets

from django.core.management.base import BaseCommand
from django.contrib.auth import get_user_model
from apps.catalog.models import Country, Product, CommercialZone
from apps.inventory.models import Inventory, Decoder

User = get_user_model()


class Command(BaseCommand):
    help = 'Peuple la base de données avec les données initiales du projet Supply Chain Mandis.'

    def handle(self, *args, **options):
        self.stdout.write(self.style.SUCCESS('Initialisation des données de démarrage...'))

        # 1. Super-utilisateur
        if not User.objects.filter(email='admin@mandis.dev').exists():
            # Mot de passe lu depuis SEED_ADMIN_PASSWORD, sinon généré aléatoirement
            # (jamais de mot de passe fixe dans le dépôt).
            password = os.getenv('SEED_ADMIN_PASSWORD') or secrets.token_urlsafe(16)
            admin_user = User.objects.create_superuser(
                email='admin@mandis.dev',
                password=password,
                full_name='Administrateur Principal',
                role='administrateur'
            )
            if os.getenv('SEED_ADMIN_PASSWORD'):
                self.stdout.write(self.style.SUCCESS('Superuser cree: admin@mandis.dev (mot de passe : SEED_ADMIN_PASSWORD)'))
            else:
                self.stdout.write(self.style.SUCCESS(f'Superuser cree: admin@mandis.dev / {password}'))
        else:
            admin_user = User.objects.get(email='admin@mandis.dev')

        # 2. Pays
        countries_data = [
            {'name': 'Togo', 'code': 'TG', 'currency': 'XOF', 'flag_emoji': 'TG'},
            {'name': 'Benin', 'code': 'BJ', 'currency': 'XOF', 'flag_emoji': 'BJ'},
            {'name': "Cote d'Ivoire", 'code': 'CI', 'currency': 'XOF', 'flag_emoji': 'CI'},
            {'name': 'Burkina Faso', 'code': 'BF', 'currency': 'XOF', 'flag_emoji': 'BF'},
            {'name': 'Mali', 'code': 'ML', 'currency': 'XOF', 'flag_emoji': 'ML'},
        ]

        created_countries = {}
        for cdata in countries_data:
            country, created = Country.objects.get_or_create(
                code=cdata['code'],
                defaults=cdata
            )
            created_countries[country.code] = country
            if created:
                self.stdout.write(f'  Pays cree: {country.name}')

        # 3. Produits (Les 3 produits du catalogue officiel Mandis)
        products_data = [
            {
                'name': 'Decodeur STB',
                'reference': 'STB-B29H',
                'category': 'Décodeur',
                'sous_type': 'STB',
                'description': 'Decodeur New World TV (modele B29H)',
                'prix_achat': 15000.00,
                'prix_vente': 25000.00,
                'unite': 'carton',
                'colisage': '20 decodeurs / carton',
            },
            {
                'name': 'Kit Parabole',
                'reference': 'KIT-PARABOLE',
                'category': 'Kit Parabole',
                'description': 'Kit parabole complet avec tete LNB',
                'prix_achat': 8000.00,
                'prix_vente': 12000.00,
                'unite': 'piece',
            },
            {
                'name': 'Voucher',
                'reference': 'VOUCHER',
                'category': 'Voucher',
                'description': 'Voucher / code de reabonnement promotionnel',
                'prix_achat': 3000.00,
                'prix_vente': 5000.00,
                'unite': 'piece',
            },
        ]

        togo = created_countries.get('TG')

        for pdata in products_data:
            prod, created = Product.objects.get_or_create(
                reference=pdata['reference'],
                defaults={**pdata, 'pays': togo}
            )
            if created:
                self.stdout.write(f'  Produit cree: {prod.name} [{prod.reference}]')

            # Stocks initiaux
            if togo:
                Inventory.objects.get_or_create(
                    product=prod,
                    pays=togo,
                    localite='Lome Entrepot Central',
                    defaults={'quantity': 500, 'reorder_level': 50}
                )

        # 4. Zones commerciales
        if togo and not CommercialZone.objects.filter(pays=togo).exists():
            CommercialZone.objects.create(
                pays=togo,
                region='Maritime (Lome)',
                prefecture='Golfe',
                commune='Lome Commune',
                scope_level='region'
            )
            CommercialZone.objects.create(
                pays=togo,
                region='Plateaux',
                prefecture='Kloto',
                commune='Kpalime',
                scope_level='prefecture'
            )

        # 5. Echantillons de Decodeurs
        stb_product = Product.objects.filter(reference='STB-B29H').first()
        if stb_product and togo:
            for i in range(1, 6):
                sn = f"NWTV-B29H-2026-000{i}"
                Decoder.objects.get_or_create(
                    serial_number=sn,
                    defaults={
                        'product': stb_product,
                        'pays': togo,
                        'status': 'en_stock',
                        'mac_address': f"00:1A:2B:3C:4D:5{i}"
                    }
                )

        self.stdout.write(self.style.SUCCESS('Donnees de demarrage creees avec succes !'))
