"""
Notifications et journal d'audit automatiques : équivalent Django des triggers Supabase
notify_* et audit_*, et de la fonction log_activity().

Chaque fonction ci-dessous reproduit un trigger SQL (même texte, mêmes destinataires).
Elles sont appelées depuis les modèles (save/delete) ou les signaux de apps/activity/signals.py.

Destinataires : comme les SELECT sur user_roles des triggers, avec en plus l'exclusion des
comptes désactivés (côté Supabase, un compte supprimé n'a plus de rôle).
Auteur des entrées du journal : l'utilisateur de la requête en cours (auth.uid()), sinon
« Système ».
"""
import contextvars
import json
from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from django.contrib.auth import get_user_model
from django.db.models import Q

_current_request = contextvars.ContextVar('current_request', default=None)
_suspended = contextvars.ContextVar('effects_suspended', default=False)


class suspended:
    """Désactive notifications et journal (chargement de données : session_replication_role = replica)."""

    def __enter__(self):
        self.token = _suspended.set(True)

    def __exit__(self, *exc):
        _suspended.reset(self.token)


class CurrentRequestMiddleware:
    """Mémorise la requête : DRF y recopie l'utilisateur authentifié par JWT (auth.uid())."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        token = _current_request.set(request)
        try:
            return self.get_response(request)
        finally:
            _current_request.reset(token)


class acting_as:
    """Exécute un bloc sous l'identité d'un utilisateur (hors requête HTTP : commandes, tests)."""

    def __init__(self, user):
        self.request = type('Request', (), {'user': user})()

    def __enter__(self):
        self.token = _current_request.set(self.request)

    def __exit__(self, *exc):
        _current_request.reset(self.token)


def current_user():
    request = _current_request.get()
    user = getattr(request, 'user', None) if request is not None else None
    return user if user is not None and user.is_authenticated else None


# ------------------------------------------------------------------ outils SQL

def cat(*parts):
    """Concaténation SQL `||` : NULL si une partie est NULL."""
    if any(p is None for p in parts):
        return None
    return ''.join(_sql_text(p) for p in parts)


def _sql_text(value):
    if isinstance(value, bool):
        return 'true' if value else 'false'
    return str(value)


def _json_value(value):
    if isinstance(value, (UUID, Decimal)):
        return str(value) if isinstance(value, UUID) else float(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return value


def row_json(instance):
    """to_jsonb(NEW) : la ligne avec les noms de colonnes Supabase."""
    data = {}
    for field in instance._meta.concrete_fields:
        data[field.column] = _json_value(getattr(instance, field.attname))
    return json.loads(json.dumps(data, default=str))


# ------------------------------------------------------------------ log_activity / notifications

def log_activity(action, module, entity_id, entity_label, pays_id, details):
    from .models import ActivityLog

    if _suspended.get():
        return
    user = current_user()
    ActivityLog.objects.create(
        user_id=user.pk if user else None,
        user_name=(user.full_name if user else None) or 'Système',
        user_role=user.role if user else None,
        action=action, module=module, entity_id=None if entity_id is None else str(entity_id),
        entity_label=entity_label, pays_id=pays_id, details=details,
    )


def recipients(roles=(), country_roles=(), pays_id=None, exclude=None):
    """ur.role IN roles OR (ur.role IN country_roles AND p.pays_id = pays_id)."""
    User = get_user_model()
    condition = Q(role__in=roles)
    if country_roles and pays_id is not None:
        condition |= Q(role__in=country_roles, pays_id=pays_id)
    users = User.objects.filter(condition, is_active=True)
    if exclude is not None:
        users = users.exclude(pk=exclude)
    return users


def notify(users, title, message, type_, link):
    from .models import Notification

    if _suspended.get() or message is None or title is None:
        return  # NOT NULL : en SQL l'insertion échouerait ; jamais atteint avec les colonnes obligatoires
    from apps.realtime.changes import publish

    created = Notification.objects.bulk_create([
        Notification(user_id=pk, title=title, message=message, type=type_, link=link)
        for pk in users.values_list('pk', flat=True)
    ])
    publish(created, 'INSERT')  # bulk_create ne déclenche pas les signaux


def notify_one(user_id, title, message, type_, link):
    from .models import Notification

    if _suspended.get() or user_id is None or message is None:
        return
    if get_user_model().objects.filter(pk=user_id).exists():
        Notification.objects.create(user_id=user_id, title=title, message=message, type=type_, link=link)


# ------------------------------------------------------------------ commandes

ORDERS_LINK = '/dashboard/orders'


def order_inserted(order):
    # trg_audit_orders, puis trg_notify_order_created (ordre alphabétique des triggers)
    log_activity('create', 'orders', order.pk, cat('Commande ', order.order_number, ' - ', order.client),
                 order.pays_id, {'after': row_json(order)})
    notify(
        recipients(('directeur_operations', 'manager_general', 'responsable_ventes'),
                   ('responsable_operations_pays',), order.pays_id),
        'Nouvelle commande à valider',
        cat('Commande ', order.order_number, ' de ', order.client, ' (', order.total,
            ' F CFA) — validation DO requise'),
        'order', ORDERS_LINK,
    )


def audit_order_updated(old, new):
    if old.status != new.status:
        action = {'validee': 'validate', 'annulee': 'cancel'}.get(new.status, 'status_change')
        log_activity(action, 'orders', new.pk,
                     cat('Commande ', new.order_number, ' : ', old.status or '?', ' → ', new.status),
                     new.pays_id, {'before_status': old.status, 'after_status': new.status})
    if old.payment_status != new.payment_status:
        log_activity('status_change', 'payments', new.pk,
                     cat('Paiement commande ', new.order_number, ' : ', old.payment_status or '?', ' → ',
                         new.payment_status),
                     new.pays_id, {'before': old.payment_status, 'after': new.payment_status, 'total': new.total})


def notify_order_updated(old, new):
    """notify_delivery_completed, notify_delivery_confirmed_by_client, notify_order_validated,
    notify_payment_received, notify_payment_submitted (dans cet ordre)."""
    entered = lambda field, value: getattr(new, field) == value and getattr(old, field) != value  # noqa: E731
    pays = new.pays_id

    if entered('status', 'livree'):
        notify(recipients(('manager_general', 'directeur_operations'),
                          ('responsable_logistique', 'responsable_operations_pays'), pays),
               'Livraison terminée',
               cat('La commande ', new.order_number, ' du client ', new.client, ' a été livrée'),
               'delivery', '/dashboard/deliveries')

    if (new.delivery_confirmation_status is not None
            and new.delivery_confirmation_status != old.delivery_confirmation_status):
        note = new.delivery_confirmation_note
        notify(recipients(('manager_general', 'directeur_operations', 'responsable_ventes'),
                          ('responsable_logistique', 'responsable_operations_pays'), pays),
               'Livraison confirmée' if new.delivery_confirmation_status == 'conforme' else 'Litige livraison signalé',
               cat('Commande ', new.order_number, ' — ', new.client, cat(' : ', note) if note is not None else ''),
               'delivery', ORDERS_LINK)

    if entered('status', 'validee_do'):
        notify(recipients(('responsable_ventes',)),
               'Commande à valider (Ventes)',
               cat('Commande ', new.order_number, ' validée par le DO — en attente de votre validation'),
               'order', ORDERS_LINK)

    if entered('status', 'validee_ventes'):
        notify(recipients(('manager_general', 'directeur_operations', 'comptable'),
                          ('responsable_operations_pays',), pays),
               'Commande validée',
               cat('Commande ', new.order_number, ' (', new.total, ' F CFA) validée — en attente de paiement client'),
               'order', ORDERS_LINK)
        notify_one(new.created_by, 'Votre commande est validée',
                   cat('Commande ', new.order_number, ' validée — vous pouvez procéder au paiement'),
                   'order', ORDERS_LINK)

    if entered('payment_status', 'paye'):
        notify(recipients(('manager_general', 'directeur_operations', 'comptable'),
                          ('responsable_operations_pays', 'responsable_logistique'), pays),
               'Paiement validé — à expédier',
               cat('Le paiement de la commande ', new.order_number, ' (', new.total,
                   " F CFA) a été confirmé. Préparez l'expédition."),
               'payment', ORDERS_LINK)

    if entered('payment_status', 'en_attente_validation'):
        notify(recipients(('comptable', 'manager_general', 'directeur_operations'),
                          ('responsable_operations_pays',), pays),
               'Paiement à valider',
               cat('Paiement Mobile Money soumis pour la commande ', new.order_number, ' (', new.total,
                   ' F CFA) — réf. ', new.payment_reference if new.payment_reference is not None else 'n/a'),
               'payment', ORDERS_LINK)


def order_item_inserted(item):
    order = type(item.order).objects.filter(pk=item.order_id).values('pays_id', 'order_number').first() or {}
    log_activity('create', 'order_items', item.pk,
                 cat('Article "', item.product_name, '" x', item.quantity,
                     ' (commande ', order.get('order_number') or '?', ')'),
                 order.get('pays_id'), {'after': row_json(item)})


# ------------------------------------------------------------------ produits, stock

def product_saved(product, created, before=None):
    if created:
        log_activity('create', 'products', product.pk, cat('Produit "', product.name, '" (', product.reference, ')'),
                     product.pays_id, {'after': row_json(product)})
    else:
        log_activity('update', 'products', product.pk, cat('Produit "', product.name, '" modifié'),
                     product.pays_id, {'before': before, 'after': row_json(product)})


def product_deleted(before_row, product):
    log_activity('delete', 'products', product.pk, cat('Produit "', product.name, '" supprimé'),
                 product.pays_id, {'before': before_row})


def stock_saved(stock, old):
    """trg_audit_stock puis trg_notify_low_stock (UPDATE seulement)."""
    from apps.catalog.models import Pays, Product

    name = Product.objects.filter(pk=stock.product_id).values_list('name', flat=True).first()
    if old is None:
        log_activity('create', 'stock', stock.pk, cat('Stock initial "', name or '?', '" : ', stock.quantite),
                     stock.pays_id, {'after': row_json(stock)})
        return
    if old.quantite != stock.quantite:
        log_activity('update', 'stock', stock.pk,
                     cat('Stock "', name or '?', '" : ', old.quantite, ' → ', stock.quantite),
                     stock.pays_id, {'before_qty': old.quantite, 'after_qty': stock.quantite})
    if stock.quantite <= stock.seuil_min and old.quantite > old.seuil_min:
        pays_nom = Pays.objects.filter(pk=stock.pays_id).values_list('nom', flat=True).first()
        notify(recipients(('manager_general', 'directeur_operations'),
                          ('responsable_logistique', 'responsable_operations_pays'), stock.pays_id),
               'Stock bas',
               cat('Le produit "', name or '?', '" au ', pays_nom or '?', ' est à ', stock.quantite,
                   ' unités (seuil: ', stock.seuil_min, ')'),
               'stock', '/dashboard/inventory')


# ------------------------------------------------------------------ abonnements

SUBSCRIPTIONS_LINK = '/dashboard/subscriptions'
SUBSCRIPTION_TITLES = {
    'validee_do': 'Abonnement validé (DO)',
    'validee_ventes': 'Abonnement validé (Ventes)',
    'validee': 'Abonnement entièrement validé',
    'refusee': 'Abonnement refusé',
}


def subscription_saved(sub, old):
    kind = sub.kind.upper() if sub.kind is not None else None
    if old is None:
        log_activity('create', 'subscriptions', sub.pk, cat('Abonnement ', kind, ' — ', sub.client_name),
                     sub.pays_id, {'after': row_json(sub)})
        notify(recipients(('directeur_operations', 'manager_general', 'responsable_ventes'),
                          ('responsable_operations_pays',), sub.pays_id),
               'Nouvel abonnement à valider',
               cat('Abonnement ', kind, ' — ', sub.client_name, ' (déc. ',
                   sub.decoder_number if sub.decoder_number is not None else '?', ')'),
               'subscription', SUBSCRIPTIONS_LINK)
        return
    if old.status == sub.status:
        return
    log_activity('status_change', 'subscriptions', sub.pk,
                 cat('Abonnement ', sub.client_name, ' : ', old.status, ' → ', sub.status),
                 sub.pays_id, {'before': old.status, 'after': sub.status})
    if sub.created_by is not None:
        reason = sub.refusal_reason
        notify_one(sub.created_by, SUBSCRIPTION_TITLES.get(sub.status, 'Abonnement mis à jour'),
                   cat('Abonnement ', kind, ' — ', sub.client_name, cat(' : ', reason) if reason is not None else ''),
                   'subscription', SUBSCRIPTIONS_LINK)
        if sub.status == 'validee_do':
            notify(recipients(('responsable_ventes',)), 'Abonnement à valider (Ventes)',
                   cat('Abonnement ', kind, ' — ', sub.client_name, ' validé par DO'),
                   'subscription', SUBSCRIPTIONS_LINK)


# ------------------------------------------------------------------ documents, utilisateurs

def document_inserted(doc):
    log_activity('create', 'documents', doc.pk, cat('Document "', doc.name, '" ajouté'), doc.pays_id,
                 {'category': doc.category, 'size': doc.file_size})
    by = doc.uploaded_by_name
    notify(recipients(('manager_general', 'directeur_operations'), exclude=doc.uploaded_by_id),
           'Nouveau document',
           cat('Le document "', doc.name, '" a été ajouté', cat(' par ', by) if by is not None else ''),
           'document', '/dashboard/documents')


def document_deleted(before_row, doc):
    log_activity('delete', 'documents', doc.pk, cat('Document "', doc.name, '" supprimé'), doc.pays_id,
                 {'before': before_row})


def user_created(user):
    """notify_new_user : le nouveau compte n'a pas encore de rôle quand le trigger s'exécute."""
    notify(recipients(('manager_general',), exclude=user.pk), 'Nouvel utilisateur',
           cat('Un nouveau compte a été créé : ', user.email if user.email is not None else 'email inconnu'),
           'user', '/dashboard/settings')
