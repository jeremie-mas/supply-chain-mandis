"""
Demandes d'abonnement saisies sur le terrain (public.subscriptions).

Circuit : en_attente → validee_do → validee_ventes / validee, ou refusee (avec motif).
Les champs propres au formulaire (nom de la boutique, montant, etc.) sont stockés dans `data`.
"""
import uuid

from django.db import models
from django.utils import timezone


class Subscription(models.Model):
    KIND_CHOICES = [
        ('pdv', 'Point de vente'),
        ('boutique', 'Boutique'),
        ('showroom', 'Showroom'),
    ]

    STATUS_CHOICES = [
        ('en_attente',     'En attente'),
        ('validee_do',     'Validée par le DO'),
        ('validee_ventes', 'Validée par les Ventes'),
        ('validee',        'Validée'),
        ('refusee',        'Refusée'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    kind = models.TextField(choices=KIND_CHOICES)
    pays_id = models.TextField()
    client_name = models.TextField()
    decoder_number = models.TextField(null=True, blank=True)
    formula = models.TextField(null=True, blank=True)
    duration = models.TextField(null=True, blank=True)
    sub_type = models.TextField(null=True, blank=True)
    photo_url = models.TextField(null=True, blank=True)
    data = models.JSONField(default=dict, blank=True)
    status = models.TextField(choices=STATUS_CHOICES, default='en_attente')

    created_by = models.UUIDField(null=True, blank=True)
    created_by_name = models.TextField(null=True, blank=True)
    created_by_role = models.TextField(null=True, blank=True)

    validation_do_at = models.DateTimeField(null=True, blank=True)
    validation_do_by = models.UUIDField(null=True, blank=True)
    validation_do_by_name = models.TextField(null=True, blank=True)
    validation_ventes_at = models.DateTimeField(null=True, blank=True)
    validation_ventes_by = models.UUIDField(null=True, blank=True)
    validation_ventes_by_name = models.TextField(null=True, blank=True)
    refusal_reason = models.TextField(null=True, blank=True)

    locality_region = models.TextField(null=True, blank=True)
    locality_prefecture = models.TextField(null=True, blank=True)
    locality_commune = models.TextField(null=True, blank=True)
    locality_canton = models.TextField(null=True, blank=True)
    locality_name = models.TextField(null=True, blank=True)

    voucher = models.ForeignKey(
        'orders.Voucher', on_delete=models.SET_NULL, null=True, blank=True, related_name='subscriptions',
    )
    voucher_number = models.TextField(null=True, blank=True)

    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'subscriptions'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['status'], name='idx_sub_status'),
            models.Index(fields=['pays_id'], name='idx_sub_pays'),
            models.Index(fields=['created_by'], name='idx_sub_creator'),
            models.Index(fields=['kind'], name='idx_sub_kind'),
        ]

    def __str__(self):
        return f"Abonnement {self.client_name} ({self.status})"
