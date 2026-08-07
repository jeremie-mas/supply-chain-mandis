import uuid
from django.db import models
from django.conf import settings
from apps.orders.models import Order
from apps.catalog.models import Country


class Expedition(models.Model):
    STATUS_CHOICES = [
        ('en_preparation', 'En préparation'),
        ('expediee', 'Expédiée / En route'),
        ('recue', 'Reçue'),
        ('litige', 'Litige'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tracking_number = models.CharField(max_length=100, unique=True)
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='expeditions')
    transporter = models.CharField(max_length=150, blank=True, default='')
    driver_name = models.CharField(max_length=150, blank=True, default='')
    driver_phone = models.CharField(max_length=50, blank=True, default='')
    origin = models.CharField(max_length=150, default='Entrepôt Central')
    destination = models.CharField(max_length=150)
    status = models.CharField(max_length=50, choices=STATUS_CHOICES, default='en_preparation')
    shipped_at = models.DateTimeField(null=True, blank=True)
    received_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Expédition #{self.tracking_number} ({self.get_status_display()})"


class Delivery(models.Model):
    STATUS_CHOICES = [
        ('planifiee', 'Planifiée'),
        ('en_cours', 'En cours'),
        ('livree', 'Livrée'),
        ('echec', 'Échec de livraison'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    expedition = models.ForeignKey(Expedition, on_delete=models.CASCADE, related_name='deliveries')
    recipient_name = models.CharField(max_length=150)
    recipient_phone = models.CharField(max_length=50)
    delivery_address = models.TextField()
    status = models.CharField(max_length=50, choices=STATUS_CHOICES, default='planifiee')
    delivered_at = models.DateTimeField(null=True, blank=True)
    signature_url = models.CharField(max_length=500, null=True, blank=True)
    notes = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = 'Deliveries'

    def __str__(self):
        return f"Livraison pour {self.recipient_name} ({self.get_status_display()})"
