import uuid
from django.db import models
from apps.catalog.models import Product, Country
from django.conf import settings


class Inventory(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='inventory_records')
    pays = models.ForeignKey(Country, on_delete=models.CASCADE, related_name='inventory_records')
    localite = models.CharField(max_length=150, blank=True, default='Entrepôt Central')
    quantity = models.IntegerField(default=0)
    reorder_level = models.IntegerField(default=10)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = 'Inventories'
        unique_together = ('product', 'pays', 'localite')

    def __str__(self):
        return f"{self.product.name} - {self.pays.code} ({self.quantity} {self.product.unite})"


class Decoder(models.Model):
    STATUS_CHOICES = [
        ('en_stock', 'En Stock'),
        ('vendu', 'Vendu'),
        ('perdu', 'Perdu'),
        ('defectueux', 'Défectueux'),
        ('en_transit', 'En Transit'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    serial_number = models.CharField(max_length=100, unique=True)
    mac_address = models.CharField(max_length=100, null=True, blank=True)
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, blank=True, related_name='decoders')
    pays = models.ForeignKey(Country, on_delete=models.CASCADE, related_name='decoders')
    status = models.CharField(max_length=50, choices=STATUS_CHOICES, default='en_stock')
    assigned_user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='assigned_decoders')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"SN: {self.serial_number} [{self.get_status_display()}]"


class StockMovement(models.Model):
    MOVEMENT_TYPE_CHOICES = [
        ('IN', 'Entrée de stock'),
        ('OUT', 'Sortie de stock'),
        ('TRANSFER', 'Transfert'),
        ('ADJUSTMENT', 'Ajustement'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='stock_movements')
    pays = models.ForeignKey(Country, on_delete=models.CASCADE, related_name='stock_movements')
    movement_type = models.CharField(max_length=20, choices=MOVEMENT_TYPE_CHOICES)
    quantity = models.IntegerField()
    reason = models.CharField(max_length=255, blank=True, default='')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.movement_type} {self.quantity} {self.product.name} ({self.created_at.strftime('%Y-%m-%d')})"
