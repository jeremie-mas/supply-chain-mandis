"""
Équivalent Django des triggers métier de public.orders (Supabase).

Ils sont appelés par `Order.save()` à chaque modification d'une commande existante,
comme un trigger PostgreSQL, quelle que soit la vue qui modifie la commande.
Comme les fonctions SQL (SECURITY DEFINER), ils ignorent les règles d'accès.

BEFORE UPDATE
  auto_advance_after_payment        paiement validé → commande en préparation
AFTER UPDATE (ordre alphabétique des triggers PostgreSQL)
  allocate_vouchers_on_expedition   en_livraison → vouchers attribués à l'acheteur + notification
  on_order_expedited                en_livraison → sorties de stock « Commande expédiée … »
  sell_decoders_on_order_validated  en_livraison → cartons de décodeurs vendus
  on_order_validated                validee_ventes → sorties de stock « Commande validée … »

Journal d'audit et notifications : apps/activity/effects.py.
Limite : `Order.objects.filter(...).update(...)` contourne ces effets (comme il contourne
`save()`) ; le code métier passe toujours par `save()`.
"""
from collections import OrderedDict

from django.utils import timezone

PRE_PAYMENT_STATUSES = ('en_attente', 'validee', 'validee_do', 'validee_ventes')


def before_update(old, new):
    """auto_advance_after_payment."""
    if (new.payment_status == 'paye' and old.payment_status != 'paye'
            and new.status in PRE_PAYMENT_STATUSES):
        new.status = 'en_preparation'
        new.payment_validated_at = new.payment_validated_at or timezone.now()


def after_insert(order):
    from apps.activity import effects
    effects.order_inserted(order)


def after_update(old, new):
    """Triggers AFTER UPDATE de orders, dans l'ordre alphabétique de PostgreSQL."""
    from apps.activity import effects

    entered = lambda status: new.status == status and old.status != status  # noqa: E731
    if entered('en_livraison'):
        allocate_vouchers(new)                     # trg_allocate_vouchers_on_expedition
    effects.audit_order_updated(old, new)          # trg_audit_orders
    effects.notify_order_updated(old, new)         # trg_notify_*
    if entered('en_livraison'):
        stock_out(new, 'Commande expédiée ')       # trg_on_order_expedited
        sell_decoders(new)                         # trg_sell_decoders_on_order_validated
    if entered('validee_ventes'):
        stock_out(new, 'Commande validée ')        # trigger_order_validated


def _items_with_product(order):
    # JOIN products : les lignes sans produit (ou au produit supprimé) sont ignorées
    return order.order_items.filter(product__isnull=False).select_related('product')


def stock_out(order, reason_prefix):
    """on_order_validated / on_order_expedited : un mouvement par ligne, stock décrémenté (≥ 0)."""
    from apps.inventory.models import Stock, StockMovement
    from apps.realtime.changes import publish

    items = list(_items_with_product(order))
    movements = StockMovement.objects.bulk_create([
        StockMovement(
            product_id=item.product_id, type='sortie', quantite=item.quantity,
            unite=item.product.unite or 'unité', raison=reason_prefix + order.order_number,
            user_name='Système', pays_id=order.pays_id,
        )
        for item in items
    ])
    publish(movements, 'INSERT')  # bulk_create ne déclenche pas les signaux
    # Somme par produit. (En SQL, UPDATE … FROM avec deux lignes du même produit n'en retient
    # qu'une, au hasard : on décrémente le total, cohérent avec les mouvements créés.)
    per_product = {}
    for item in items:
        per_product[item.product_id] = per_product.get(item.product_id, 0) + item.quantity
    # save() ligne par ligne : déclenche l'audit du stock et l'alerte stock bas, comme en SQL
    for product_id, quantity in per_product.items():
        for stock in Stock.objects.select_for_update().filter(product_id=product_id, pays_id=order.pays_id):
            stock.quantite = max(0, stock.quantite - quantity)
            stock.save()


def sell_decoders(order):
    """sell_decoders_on_order_validated : la quantité commandée est un nombre de cartons complets."""
    from apps.inventory.models import Decoder

    cartons_per_product = OrderedDict()
    for item in _items_with_product(order).filter(product__category='Décodeur'):
        cartons_per_product[item.product_id] = cartons_per_product.get(item.product_id, 0) + item.quantity

    for product_id, cartons in cartons_per_product.items():
        same_stock = Decoder.objects.filter(product_id=product_id, pays_id=order.pays_id)
        incomplete = same_stock.exclude(status='en_stock').values('carton_no')
        chosen = list(
            same_stock.exclude(carton_no__in=incomplete)
            .values_list('carton_no', flat=True).distinct().order_by('carton_no')[:max(cartons, 0)]
        )
        same_stock.filter(carton_no__in=chosen).update(
            status='vendu', assigned_order=order, assigned_at=timezone.now(), updated_at=timezone.now(),
        )


def allocate_vouchers(order):
    """allocate_vouchers_on_expedition."""
    from django.db.models import Q

    from apps.activity.models import Notification

    from .models import Voucher

    per_formule = OrderedDict()
    for item in _items_with_product(order):
        formule = item.voucher_formule or item.product.voucher_formule
        if formule:
            per_formule[formule] = per_formule.get(formule, 0) + item.quantity

    now = timezone.now()
    total = 0
    for formule, quantity in per_formule.items():
        picked = list(
            Voucher.objects.select_for_update(skip_locked=True)
            .filter(formule=formule, status='disponible', expiration_date__gte=timezone.localdate())
            .filter(Q(pays__isnull=True) | Q(pays_id=order.pays_id))
            .order_by('expiration_date', 'created_at')
            .values_list('pk', flat=True)[:max(quantity, 0)]
        )
        total += Voucher.objects.filter(pk__in=picked).update(
            status='attribue', assigned_to_user_id=order.created_by, assigned_order=order,
            assigned_at=now, updated_at=now,
        )

    if total and order.created_by:
        Notification.objects.create(
            user_id=order.created_by, title='Vouchers attribués',
            message=f'{total} voucher(s) ont été attribués à votre commande {order.order_number}.',
            link='/dashboard/products', type='voucher',
        )
