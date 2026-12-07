"""
Équivalents Django des fonctions RPC Supabase sur les commandes :

  check_client_order_allowed(_items)                      → check_client_order_allowed()
  update_order_with_items(_order_id, _order, _items)      → update_order_with_items()

Mêmes entrées, mêmes résultats et mêmes messages d'erreur que les fonctions SQL.
"""
import uuid
from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.utils import timezone

from .models import Order, OrderItem
from .policies import OrderItemPolicy, OrderPolicy

QUOTA_ROLES = ('client_grossiste', 'point_de_vente', 'commercial_terrain', 'boutique', 'client_direct')
EDITABLE_STATUSES = ('en_attente', 'validee_do', 'validee_ventes', 'en_preparation')
LOCALITY_FIELDS = ('locality_region', 'locality_prefecture', 'locality_commune',
                   'locality_canton', 'locality_name')


class OrderRpcError(Exception):
    """Équivalent d'un RAISE EXCEPTION : renvoyé au front sous la forme {message}."""


def _int(value, default=0):
    if value is None or value == '':
        return default
    try:
        return int(value)
    except (TypeError, ValueError):
        return int(Decimal(str(value)))


def check_client_order_allowed(user, items):
    """Produits autorisés et quotas mensuels (client_product_access) pour les rôles clients."""
    from apps.catalog.models import ClientProductAccess

    if not (user and user.is_authenticated):
        return {'allowed': False, 'errors': [{'reason': 'not_authenticated'}]}
    if user.role not in QUOTA_ROLES:
        return {'allowed': True, 'errors': []}

    month_start = timezone.localtime().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    errors = []
    for item in items or []:
        product_id = item.get('product_id')
        name = item.get('product_name') or ''
        quantity = _int(item.get('quantity'))
        access = ClientProductAccess.objects.filter(user=user, product_id=product_id).first() if product_id else None
        if access is None or not access.is_allowed:
            errors.append({'product_id': product_id, 'product_name': name, 'reason': 'not_allowed'})
            continue
        if access.monthly_quota is not None:
            used = sum(OrderItem.objects.filter(
                order__created_by=user.pk, product_id=product_id,
                order__created_at__gte=month_start,
            ).exclude(order__status='annulee').values_list('quantity', flat=True))
            if used + quantity > access.monthly_quota:
                errors.append({
                    'product_id': product_id, 'product_name': name, 'reason': 'quota_exceeded',
                    'quota': access.monthly_quota, 'used': used, 'requested': quantity,
                })
    return {'allowed': not errors, 'errors': errors}


def _validate_items(items):
    if not isinstance(items, list) or not items:
        raise OrderRpcError('La commande doit contenir au moins un article.')
    for item in items:
        try:
            quantity = _int(item.get('quantity'))
            price = item.get('unit_price')
            price = Decimal('-1') if price is None else Decimal(str(price))
        except (InvalidOperation, ValueError, TypeError, AttributeError):
            raise OrderRpcError('Quantité ou prix unitaire invalide.')
        if quantity <= 0 or price < 0:
            raise OrderRpcError('Quantité ou prix unitaire invalide.')


def update_order_with_items(user, order_id, order_data, items):
    """
    Modifie l'en-tête d'une commande et remplace toutes ses lignes en une transaction.
    Fonction SQL SECURITY INVOKER : les règles d'accès (RLS) de l'utilisateur s'appliquent.
    Renvoie le nouveau total.
    """
    _validate_items(items)
    order_data = order_data if isinstance(order_data, dict) else {}

    try:
        order_id = uuid.UUID(str(order_id))
    except ValueError:
        raise OrderRpcError('Commande introuvable ou non autorisée.')

    with transaction.atomic():
        visible = OrderPolicy().scope(user, 'select', Order.objects.all())
        order = visible.select_for_update().filter(pk=order_id).first()
        if order is None:
            raise OrderRpcError('Commande introuvable ou non autorisée.')
        if order.status not in EDITABLE_STATUSES:
            raise OrderRpcError(f'Cette commande ne peut plus être modifiée (statut : {order.status}).')

        total = sum(Decimal(str(i['unit_price'])) * _int(i['quantity']) for i in items)

        if not OrderPolicy().row_matches(user, 'update', order):
            raise OrderRpcError("Vous n'êtes pas autorisé à modifier cette commande.")
        if order_data.get('client') is not None:
            order.client = order_data['client']
        if order_data.get('client_type') is not None:
            order.client_type = order_data['client_type']
        notes = order_data.get('notes')
        order.notes = (str(notes).strip() or None) if notes is not None else None
        for field in LOCALITY_FIELDS:
            if field in order_data:
                setattr(order, field, order_data[field] if order_data[field] not in (None, '') else None)
        order.total = int(total)
        order.save()
        if not OrderPolicy().row_matches(user, 'update_check', order):
            raise OrderRpcError("Vous n'êtes pas autorisé à modifier cette commande.")

        item_policy = OrderItemPolicy()
        existing = order.order_items.all()
        deletable = item_policy.scope(user, 'delete', existing)
        if deletable.count() != existing.count():
            raise OrderRpcError("Vous n'êtes pas autorisé à modifier les articles de cette commande.")
        deletable.delete()

        # create() ligne par ligne : déclenche l'audit des lignes (trigger audit_order_items)
        created = [
            OrderItem.objects.create(
                order=order, product_id=i.get('product_id') or None, product_name=i.get('product_name'),
                quantity=_int(i['quantity']), unit_price=int(Decimal(str(i['unit_price']))),
                voucher_formule=i.get('voucher_formule') or None,
            )
            for i in items
        ]
        allowed = item_policy.scope(user, 'insert', OrderItem.objects.filter(pk__in=[c.pk for c in created])).count()
        if allowed != len(created):
            raise OrderRpcError('new row violates row-level security policy for table "order_items"')

    return total
