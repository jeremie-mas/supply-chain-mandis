"""
Stock, mouvements de stock et décodeurs (public.stock, stock_movements, decoders).
"""
import uuid

from django.db import models
from django.utils import timezone

from apps.catalog.models import Pays, Product


class Stock(models.Model):
    """public.stock : une ligne par produit et par pays."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='stock')
    quantite = models.IntegerField(default=0)
    seuil_min = models.IntegerField(default=10)
    entrepot = models.TextField(default='Entrepôt principal')
    pays = models.ForeignKey(Pays, on_delete=models.PROTECT, related_name='stock')
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'stock'
        verbose_name_plural = 'Stock'
        constraints = [
            models.UniqueConstraint(fields=['product', 'pays'], name='stock_product_id_pays_id_key'),
        ]

    def __str__(self):
        return f"{self.product_id} / {self.pays_id} : {self.quantite}"


class StockMovement(models.Model):
    """public.stock_movements."""
    TYPE_CHOICES = [
        ('entree', 'Entrée'),
        ('sortie', 'Sortie'),
        ('ajustement', 'Ajustement'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='stock_movements')
    type = models.TextField(choices=TYPE_CHOICES)
    quantite = models.IntegerField()
    unite = models.TextField()
    raison = models.TextField(null=True, blank=True)
    user_name = models.TextField(null=True, blank=True)
    pays = models.ForeignKey(Pays, on_delete=models.PROTECT, related_name='stock_movements')
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'stock_movements'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.type} {self.quantite} {self.unite} ({self.product_id})"


class Decoder(models.Model):
    """public.decoders : décodeurs identifiés par numéro de série, rangés par carton."""
    STATUS_CHOICES = [
        ('en_stock', 'En stock'),
        ('attribue', 'Attribué'),
        ('vendu', 'Vendu'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    serial_number = models.TextField(unique=True)
    carton_no = models.TextField()
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, blank=True, related_name='decoders')
    pays = models.ForeignKey(Pays, on_delete=models.PROTECT, related_name='decoders')
    status = models.TextField(choices=STATUS_CHOICES, default='en_stock')
    assigned_order = models.ForeignKey(
        'orders.Order', on_delete=models.SET_NULL, null=True, blank=True, related_name='decoders',
    )
    assigned_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'decoders'
        indexes = [
            models.Index(fields=['carton_no'], name='idx_decoders_carton'),
            models.Index(fields=['status'], name='idx_decoders_status'),
        ]

    def __str__(self):
        return f"SN {self.serial_number} [{self.status}]"
