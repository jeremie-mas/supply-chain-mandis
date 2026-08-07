import uuid
from django.db import models
from django.conf import settings
from apps.orders.models import Order
from apps.catalog.models import Country


class Payment(models.Model):
    STATUS_CHOICES = [
        ('en_attente', 'En attente'),
        ('paye', 'Payé'),
        ('echoue', 'Échoué'),
        ('rembourse', 'Remboursé'),
    ]

    PAYMENT_METHOD_CHOICES = [
        ('mobile_money', 'Mobile Money'),
        ('carte', 'Carte Bancaire'),
        ('espece', 'Espèces'),
        ('virement', 'Virement Bancaire'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(Order, on_delete=models.SET_NULL, null=True, blank=True, related_name='payments')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='payments')
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    payment_method = models.CharField(max_length=50, choices=PAYMENT_METHOD_CHOICES, default='mobile_money')
    transaction_reference = models.CharField(max_length=100, unique=True)
    status = models.CharField(max_length=50, choices=STATUS_CHOICES, default='en_attente')
    pays = models.ForeignKey(Country, on_delete=models.CASCADE, related_name='payments')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Paiement {self.transaction_reference} - {self.amount} ({self.get_status_display()})"


class Subscription(models.Model):
    STATUS_CHOICES = [
        ('actif', 'Actif'),
        ('expire', 'Expiré'),
        ('resilie', 'Résilié'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='subscriptions')
    formule = models.CharField(max_length=100)
    decoder_serial_number = models.CharField(max_length=100, blank=True, default='')
    start_date = models.DateTimeField()
    end_date = models.DateTimeField()
    status = models.CharField(max_length=50, choices=STATUS_CHOICES, default='actif')
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Abonnement {self.formule} pour {self.user.email} [{self.get_status_display()}]"
