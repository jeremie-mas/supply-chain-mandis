"""
Commandes, lignes de commande et vouchers (public.orders, order_items, vouchers).

Comme dans Supabase, la commande porte aussi le circuit de validation (DO puis Ventes),
le paiement (soumission puis validation) et la livraison (expédition puis confirmation client).
"""
import uuid

from django.conf import settings
from django.db import models, transaction
from django.utils import timezone

from apps.catalog.models import VOUCHER_FORMULE_CHOICES, Pays, Product


class Order(models.Model):
    STATUS_CHOICES = [
        ('en_attente',     'En attente'),
        ('validee',        'Validée'),
        ('validee_do',     'Validée par le DO'),
        ('validee_ventes', 'Validée par les Ventes'),
        ('en_preparation', 'En préparation'),
        ('en_livraison',   'En livraison'),
        ('livree',         'Livrée'),
        ('annulee',        'Annulée'),
    ]

    PAYMENT_STATUS_CHOICES = [
        ('en_attente',            'En attente'),
        ('en_attente_validation', 'En attente de validation'),
        ('paye',                  'Payé'),
        ('partiel',               'Partiel'),
        ('refuse',                'Refusé'),
        ('rembourse',             'Remboursé'),
    ]

    CLIENT_TYPE_CHOICES = [
        ('grossiste', 'Grossiste'),
        ('boutique',  'Boutique'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order_number = models.TextField(unique=True)
    client = models.TextField()
    client_type = models.TextField(choices=CLIENT_TYPE_CHOICES)
    status = models.TextField(choices=STATUS_CHOICES, default='en_attente')
    total = models.IntegerField(default=0)
    notes = models.TextField(null=True, blank=True)
    pays = models.ForeignKey(Pays, on_delete=models.PROTECT, related_name='orders')
    created_by = models.UUIDField(null=True, blank=True, db_index=True)
    created_by_role = models.TextField(null=True, blank=True)

    # Localité de livraison
    locality_region = models.TextField(null=True, blank=True)
    locality_prefecture = models.TextField(null=True, blank=True)
    locality_commune = models.TextField(null=True, blank=True)
    locality_canton = models.TextField(null=True, blank=True)
    locality_name = models.TextField(null=True, blank=True)

    # Circuit de validation DO → Ventes
    validation_do_at = models.DateTimeField(null=True, blank=True)
    validation_do_by = models.UUIDField(null=True, blank=True)
    validation_do_by_name = models.TextField(null=True, blank=True)
    validation_ventes_at = models.DateTimeField(null=True, blank=True)
    validation_ventes_by = models.UUIDField(null=True, blank=True)
    validation_ventes_by_name = models.TextField(null=True, blank=True)

    # Paiement (soumis par le client, validé par la comptabilité)
    payment_status = models.TextField(choices=PAYMENT_STATUS_CHOICES, default='en_attente')
    payment_method = models.TextField(null=True, blank=True)
    payment_operator = models.TextField(null=True, blank=True)
    payment_phone = models.TextField(null=True, blank=True)
    payment_reference = models.TextField(null=True, blank=True)
    payment_submitted_at = models.DateTimeField(null=True, blank=True)
    payment_validated_at = models.DateTimeField(null=True, blank=True)
    payment_validated_by = models.TextField(null=True, blank=True)

    # Expédition et livraison
    delivery_date = models.TextField(null=True, blank=True)
    shipment_transporter = models.TextField(null=True, blank=True)
    shipped_at = models.DateTimeField(null=True, blank=True)
    shipped_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='shipped_orders',
        db_column='shipped_by',
    )
    delivery_confirmation_status = models.TextField(null=True, blank=True)
    delivery_confirmation_note = models.TextField(null=True, blank=True)
    delivery_photo_url = models.TextField(null=True, blank=True)
    delivery_confirmed_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'orders'
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        if not self.order_number:
            self.order_number = generate_order_number(self.pays_id)
        from . import triggers
        if self._state.adding:
            with transaction.atomic():
                super().save(*args, **kwargs)
                triggers.after_insert(self)
            return
        # Modification : effets des triggers Supabase (voir triggers.py)
        with transaction.atomic():
            # Ligne complète : un champ différé serait relu après l'enregistrement (nouvelle valeur)
            old = Order.objects.select_for_update().filter(pk=self.pk).first()
            if old is None:
                super().save(*args, **kwargs)
                return
            triggers.before_update(old, self)
            if kwargs.get('update_fields') is not None:
                kwargs['update_fields'] = set(kwargs['update_fields']) | {'status', 'payment_validated_at'}
            super().save(*args, **kwargs)
            triggers.after_update(old, self)

    def __str__(self):
        return f"Commande {self.order_number} ({self.status})"


def generate_order_number(pays_id):
    """Même format que le front : CMD-<PAYS>-<horodatage base 36>."""
    millis = int(timezone.now().timestamp() * 1000)
    digits = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    encoded = ''
    while millis:
        millis, rest = divmod(millis, 36)
        encoded = digits[rest] + encoded
    suffix = uuid.uuid4().hex[:3].upper()
    return f"CMD-{(pays_id or 'XX').upper()}-{encoded}{suffix}"


class OrderItem(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='order_items')
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, blank=True, related_name='order_items')
    product_name = models.TextField()
    quantity = models.IntegerField()
    unit_price = models.IntegerField()
    voucher_formule = models.CharField(max_length=20, choices=VOUCHER_FORMULE_CHOICES, null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'order_items'

    def __str__(self):
        return f"{self.quantity} x {self.product_name}"


class Voucher(models.Model):
    """public.vouchers : vouchers importés, puis attribués à un utilisateur ou une commande."""
    STATUS_CHOICES = [
        ('disponible', 'Disponible'),
        ('attribue',   'Attribué'),
        ('utilise',    'Utilisé'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    voucher_number = models.TextField(unique=True)
    secret_number = models.TextField()
    value = models.IntegerField(default=0)
    expiration_date = models.DateField()
    formule = models.CharField(max_length=20, choices=VOUCHER_FORMULE_CHOICES)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='disponible')
    pays = models.ForeignKey(Pays, on_delete=models.PROTECT, null=True, blank=True, related_name='vouchers')
    assigned_to_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='vouchers',
    )
    assigned_order = models.ForeignKey(
        Order, on_delete=models.SET_NULL, null=True, blank=True, related_name='vouchers',
    )
    assigned_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'vouchers'
        indexes = [
            models.Index(fields=['formule', 'status'], name='idx_vouchers_formule_status'),
            models.Index(fields=['expiration_date'], name='idx_vouchers_expiration'),
        ]

    def __str__(self):
        return f"Voucher {self.voucher_number} ({self.formule})"
