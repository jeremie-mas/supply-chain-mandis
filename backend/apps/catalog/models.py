"""
Référentiels : pays, produits, prix, localités, zones commerciales, accès produits.

Reprend à l'identique les tables Supabase public.pays, products, voucher_formule_prices,
decoder_role_prices, localities, commercial_zones et client_product_access.
Les montants sont des entiers (F CFA), comme dans Supabase.
"""
import uuid

from django.conf import settings
from django.db import models
from django.db.models.functions import Coalesce
from django.utils import timezone

# Enum Supabase public.voucher_formule
VOUCHER_FORMULE_CHOICES = [
    ('friendly', 'Friendly'),
    ('queen',    'Queen'),
    ('king',     'King'),
]


class Pays(models.Model):
    """public.pays — l'id est un code texte en minuscules (ex. 'tg')."""
    id = models.CharField(primary_key=True, max_length=10)
    nom = models.TextField()
    devise = models.TextField(default='F CFA')
    code = models.TextField(unique=True)

    class Meta:
        db_table = 'pays'
        ordering = ['nom']
        verbose_name_plural = 'Pays'

    def __str__(self):
        return f"{self.nom} ({self.code})"


class Product(models.Model):
    CATEGORY_CHOICES = [
        ('Décodeur', 'Décodeur'),
        ('Kit Parabole', 'Kit Parabole'),
        ('Voucher', 'Voucher'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.TextField()
    reference = models.TextField(unique=True)
    category = models.TextField(choices=CATEGORY_CHOICES)
    sous_type = models.TextField(null=True, blank=True)
    description = models.TextField(null=True, blank=True)
    prix_achat = models.IntegerField(default=0)
    prix_vente = models.IntegerField(default=0)
    unite = models.TextField(default='pièce')
    colisage = models.TextField(null=True, blank=True)
    # NULL = produit global (tous pays), cf. migration 20260608150000_products_global
    pays = models.ForeignKey(Pays, on_delete=models.PROTECT, null=True, blank=True, related_name='products')
    voucher_formule = models.CharField(max_length=20, choices=VOUCHER_FORMULE_CHOICES, null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'products'
        ordering = ['name']

    def __str__(self):
        return f"{self.name} [{self.reference}]"


class VoucherFormulePrice(models.Model):
    """public.voucher_formule_prices : un prix par formule (clé primaire = formule)."""
    formule = models.CharField(primary_key=True, max_length=20, choices=VOUCHER_FORMULE_CHOICES)
    prix_achat = models.IntegerField(default=0)
    prix_vente = models.IntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'voucher_formule_prices'

    def __str__(self):
        return f"{self.formule} : {self.prix_vente}"


class DecoderRolePrice(models.Model):
    """public.decoder_role_prices : prix des décodeurs selon le rôle de l'acheteur."""
    role = models.TextField(primary_key=True)
    prix_unite = models.IntegerField()
    prix_carton = models.IntegerField()
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'decoder_role_prices'

    def __str__(self):
        return f"{self.role} : {self.prix_unite} / {self.prix_carton}"


class Locality(models.Model):
    """public.localities : référentiel administratif région → préfecture → commune → canton → localité."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    pays_id = models.TextField(default='tg')
    region = models.TextField()
    prefecture = models.TextField()
    commune = models.TextField(null=True, blank=True)
    canton = models.TextField()
    localite = models.TextField()
    type = models.TextField(null=True, blank=True)
    cat_type = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'localities'
        verbose_name_plural = 'Localities'
        constraints = [
            models.UniqueConstraint(
                'pays_id', 'region', 'prefecture', Coalesce('commune', models.Value('')), 'canton', 'localite',
                name='uq_localities_full',
            ),
        ]
        indexes = [
            models.Index(fields=['pays_id', 'region'], name='idx_localities_pays_region'),
            models.Index(fields=['prefecture'], name='idx_localities_prefecture'),
            models.Index(fields=['canton'], name='idx_localities_canton'),
        ]

    def __str__(self):
        return f"{self.localite} ({self.canton}, {self.prefecture})"


class CommercialZone(models.Model):
    """public.commercial_zones : zone d'intervention d'un utilisateur terrain."""
    SCOPE_CHOICES = [
        ('region', 'Région'),
        ('prefecture', 'Préfecture'),
        ('commune', 'Commune'),
        ('canton', 'Canton'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='commercial_zones')
    pays_id = models.TextField(default='tg')
    scope_level = models.TextField(choices=SCOPE_CHOICES)
    region = models.TextField()
    prefecture = models.TextField(null=True, blank=True)
    commune = models.TextField(null=True, blank=True)
    canton = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    created_by = models.UUIDField(null=True, blank=True)

    class Meta:
        db_table = 'commercial_zones'
        indexes = [models.Index(fields=['user'], name='idx_commercial_zones_user')]

    def __str__(self):
        return f"{self.scope_level} {self.region} ({self.user_id})"


class ClientProductAccess(models.Model):
    """public.client_product_access : produits autorisés et quota mensuel par client."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='product_access')
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='client_access')
    is_allowed = models.BooleanField(default=True)
    monthly_quota = models.IntegerField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'client_product_access'
        verbose_name_plural = 'Client product access'
        constraints = [
            models.UniqueConstraint(fields=['user', 'product'], name='client_product_access_user_id_product_id_key'),
        ]

    def __str__(self):
        return f"{self.user_id} → {self.product_id} ({'oui' if self.is_allowed else 'non'})"
