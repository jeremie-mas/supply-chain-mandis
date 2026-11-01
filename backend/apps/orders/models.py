import uuid
from django.db import models
from django.conf import settings
from apps.catalog.models import Country, Product


def generate_order_number():
    """Génère un numéro de commande unique : ORD-XXXXXXXX (8 hex chars)."""
    short_id = uuid.uuid4().hex[:8].upper()
    return f"ORD-{short_id}"


class Order(models.Model):
    STATUS_CHOICES = [
        ('brouillon',   'Brouillon'),
        ('en_attente',  'En attente de validation'),
        ('validee_do',  'Validée par le DO'),
        ('validee_ventes', 'Validée par les Ventes'),
        ('en_preparation', 'En préparation'),
        ('en_livraison', 'En livraison'),
        ('livree',      'Livrée'),
        ('annulee',     'Annulée'),
    ]

    PAYMENT_STATUS_CHOICES = [
        ('non_paye',    'Non payé'),
        ('partiel',     'Partiellement payé'),
        ('paye',        'Payé'),
        ('rembourse',   'Remboursé'),
    ]

    CLIENT_TYPE_CHOICES = [
        ('commercial_terrain', 'Commercial Terrain'),
        ('boutique',           'Boutique'),
        ('point_de_vente',     'Point de Vente'),
        ('client_grossiste',   'Client Grossiste'),
        ('client_direct',      'Client Direct'),
    ]

    id             = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order_number   = models.CharField(max_length=100, unique=True, blank=True)
    user           = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='orders')
    pays           = models.ForeignKey(Country, on_delete=models.CASCADE, related_name='orders')
    # Infos client dénormalisées (pour cohérence avec Supabase)
    client_name    = models.CharField(max_length=255, blank=True, default='')
    client_type    = models.CharField(max_length=60, choices=CLIENT_TYPE_CHOICES, blank=True, default='')
    # Statut de la commande
    status         = models.CharField(max_length=50, choices=STATUS_CHOICES, default='en_attente')
    # Statut du paiement (séparé du statut de la commande)
    payment_status = models.CharField(max_length=50, choices=PAYMENT_STATUS_CHOICES, default='non_paye')
    payment_method = models.CharField(max_length=100, blank=True, default='')
    payment_reference = models.CharField(max_length=100, blank=True, default='')
    # Montants
    total_amount   = models.DecimalField(max_digits=14, decimal_places=2, default=0.00)
    # Livraison
    shipping_address = models.TextField(blank=True, default='')
    locality        = models.CharField(max_length=255, blank=True, default='')
    notes           = models.TextField(blank=True, default='')
    # Champs opérationnels conservés de l'ancien contrat frontend. Ils sont
    # désormais persistés dans PostgreSQL via Django, pas dans Supabase.
    shipment_transporter = models.CharField(max_length=150, blank=True, default='')
    shipped_at = models.DateTimeField(null=True, blank=True)
    shipped_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='shipped_orders'
    )
    delivery_confirmation_status = models.CharField(max_length=30, blank=True, default='')
    delivery_confirmation_note = models.TextField(blank=True, default='')
    delivery_photo_url = models.CharField(max_length=500, blank=True, default='')
    delivery_confirmed_at = models.DateTimeField(null=True, blank=True)
    # Horodatages de validation
    validated_at    = models.DateTimeField(null=True, blank=True)
    created_at      = models.DateTimeField(auto_now_add=True)
    updated_at      = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        # Génération automatique du numéro de commande à la création
        if not self.order_number:
            # Boucle de sécurité contre les collisions (très rares)
            candidate = generate_order_number()
            while Order.objects.filter(order_number=candidate).exists():
                candidate = generate_order_number()
            self.order_number = candidate
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Commande {self.order_number} ({self.get_status_display()})"


class OrderItem(models.Model):
    id           = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order        = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='items')
    product      = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='order_items')
    # product_name dénormalisé pour garder le nom même si le produit change
    product_name = models.CharField(max_length=255, blank=True, default='')
    quantity     = models.IntegerField(default=1)
    unit_price   = models.DecimalField(max_digits=12, decimal_places=2)
    total_price  = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    voucher_formule = models.CharField(max_length=100, null=True, blank=True)

    def save(self, *args, **kwargs):
        # Calcul automatique du total
        self.total_price = self.unit_price * self.quantity
        # Dénormalisation du nom produit
        if not self.product_name and self.product_id:
            self.product_name = self.product.name
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.quantity}x {self.product_name or self.product.name} (commande {self.order.order_number})"


class Voucher(models.Model):
    FORMULE_CHOICES = [
        ('friendly', 'Friendly'),
        ('queen',    'Queen'),
        ('king',     'King'),
    ]

    STATUS_CHOICES = [
        ('disponible', 'Disponible'),
        ('attribue',   'Attribué'),
        ('utilise',    'Utilisé'),
        ('expire',     'Expiré'),
    ]

    id             = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code           = models.CharField(max_length=100, unique=True)  # voucher_number
    secret_number  = models.CharField(max_length=100, blank=True, default='')
    formule        = models.CharField(max_length=50, choices=FORMULE_CHOICES)
    duree_mois     = models.IntegerField(default=1)
    order_item     = models.ForeignKey(OrderItem, on_delete=models.SET_NULL, null=True, blank=True, related_name='vouchers')
    pays           = models.ForeignKey(Country, on_delete=models.CASCADE, related_name='vouchers')
    status         = models.CharField(max_length=50, choices=STATUS_CHOICES, default='disponible')
    used_by        = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='used_vouchers'
    )
    used_at        = models.DateTimeField(null=True, blank=True)
    expiration_date = models.DateTimeField(null=True, blank=True)
    created_at     = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Voucher {self.code} ({self.get_formule_display()})"
