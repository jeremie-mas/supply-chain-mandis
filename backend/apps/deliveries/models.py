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
    driver = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='assigned_expeditions'
    )
    driver_name = models.CharField(max_length=150, blank=True, default='')
    driver_phone = models.CharField(max_length=50, blank=True, default='')
    origin = models.CharField(max_length=150, default='Entrepôt Central')
    destination = models.CharField(max_length=150)
    shipping_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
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
        ('litige', 'Litige'),
        ('echec', 'Échec de livraison'),
    ]

    CONFIRMATION_STATUS_CHOICES = [
        ('en_attente', 'En attente'),
        ('conforme', 'Conforme'),
        ('litige', 'Litige'),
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

    # Preuve et confirmation de livraison
    confirmation_status = models.CharField(
        max_length=30,
        choices=CONFIRMATION_STATUS_CHOICES,
        default='en_attente'
    )
    confirmation_note = models.TextField(blank=True, default='')
    delivery_photo_url = models.CharField(max_length=500, blank=True, default='')
    confirmed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='confirmed_deliveries'
    )
    confirmed_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = 'Deliveries'

    def __str__(self):
        return f"Livraison pour {self.recipient_name} ({self.get_status_display()})"


class DeliveryIssue(models.Model):
    ISSUE_TYPE_CHOICES = [
        ('colis_endommage', 'Colis endommagé'),
        ('produit_manquant', 'Produit manquant'),
        ('produit_non_conforme', 'Produit non conforme'),
        ('client_absent', 'Client absent / Injoignable'),
        ('adresse_invalide', 'Adresse erronée / Invalide'),
        ('refus_client', 'Refus de réception client'),
        ('autre', 'Autre incident'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    delivery = models.ForeignKey(Delivery, on_delete=models.CASCADE, related_name='issues')
    issue_type = models.CharField(max_length=50, choices=ISSUE_TYPE_CHOICES)
    description = models.TextField()
    photo_url = models.CharField(max_length=500, blank=True, default='')
    reported_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reported_delivery_issues'
    )
    resolved = models.BooleanField(default=False)
    resolution_note = models.TextField(blank=True, default='')
    resolved_at = models.DateTimeField(null=True, blank=True)
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='resolved_delivery_issues'
    )
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Incident {self.get_issue_type_display()} - Livraison {self.delivery.id}"
