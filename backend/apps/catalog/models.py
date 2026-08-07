import uuid
from django.db import models


class Country(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=10, unique=True)
    currency = models.CharField(max_length=10, default='XOF')
    flag_emoji = models.CharField(max_length=10, blank=True, default='')
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = 'Countries'

    def __str__(self):
        return f"{self.name} ({self.code})"


class CommercialZone(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    pays = models.ForeignKey(Country, on_delete=models.CASCADE, related_name='commercial_zones')
    region = models.CharField(max_length=100)
    prefecture = models.CharField(max_length=100, null=True, blank=True)
    commune = models.CharField(max_length=100, null=True, blank=True)
    canton = models.CharField(max_length=100, null=True, blank=True)
    scope_level = models.CharField(max_length=50, default='region')
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.region} - {self.pays.name}"


class Product(models.Model):
    CATEGORY_CHOICES = [
        ('Décodeur', 'Décodeur'),
        ('Kit Parabole', 'Kit Parabole'),
        ('Voucher', 'Voucher'),
        ('Autre', 'Autre'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=255)
    reference = models.CharField(max_length=100, unique=True)
    category = models.CharField(max_length=100, choices=CATEGORY_CHOICES)
    sous_type = models.CharField(max_length=100, null=True, blank=True)
    description = models.TextField(blank=True, default='')
    prix_achat = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    prix_vente = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    unite = models.CharField(max_length=50, default='pièce')
    colisage = models.CharField(max_length=100, null=True, blank=True)
    pays = models.ForeignKey(Country, on_delete=models.SET_NULL, null=True, blank=True, related_name='products')
    voucher_formule = models.CharField(max_length=100, null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.name} [{self.reference}]"


class VoucherFormulePrice(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    pays = models.ForeignKey(Country, on_delete=models.CASCADE, related_name='voucher_prices')
    formule = models.CharField(max_length=100)
    duree_mois = models.IntegerField(default=1)
    prix_standard = models.DecimalField(max_digits=12, decimal_places=2)
    prix_partenaire = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('pays', 'formule', 'duree_mois')

    def __str__(self):
        return f"{self.formule} ({self.duree_mois}m) - {self.pays.code}: {self.prix_standard}"
