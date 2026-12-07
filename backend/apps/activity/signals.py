"""
Branche les triggers d'audit et de notification (effects.py) sur les modèles.
Les commandes sont traitées directement dans Order.save() (voir apps/orders/triggers.py),
pour garder l'ordre des triggers PostgreSQL.

Comme pour tout signal Django, `QuerySet.update()` et `bulk_create()` ne les déclenchent pas :
le code métier passe par save()/delete().
"""
from django.contrib.auth import get_user_model
from django.db.models.signals import post_delete, post_save, pre_save
from django.dispatch import receiver

from apps.catalog.models import Product
from apps.documents.models import Document
from apps.inventory.models import Stock
from apps.orders.models import OrderItem
from apps.subscriptions.models import Subscription

from . import effects


def _previous(sender, instance):
    if instance._state.adding or instance.pk is None:
        return None
    return sender.objects.filter(pk=instance.pk).first()


@receiver(pre_save, sender=Product)
@receiver(pre_save, sender=Stock)
@receiver(pre_save, sender=Subscription)
def remember_previous(sender, instance, **kwargs):
    instance._previous = _previous(sender, instance)


@receiver(post_save, sender=Product)
def product_saved(sender, instance, created, **kwargs):
    previous = getattr(instance, '_previous', None)
    effects.product_saved(instance, created or previous is None,
                          effects.row_json(previous) if previous is not None else None)


@receiver(post_delete, sender=Product)
def product_deleted(sender, instance, **kwargs):
    effects.product_deleted(effects.row_json(instance), instance)


@receiver(post_save, sender=Stock)
def stock_saved(sender, instance, created, **kwargs):
    effects.stock_saved(instance, None if created else getattr(instance, '_previous', None))


@receiver(post_save, sender=Subscription)
def subscription_saved(sender, instance, created, **kwargs):
    effects.subscription_saved(instance, None if created else getattr(instance, '_previous', None))


@receiver(post_save, sender=OrderItem)
def order_item_saved(sender, instance, created, **kwargs):
    if created:
        effects.order_item_inserted(instance)


@receiver(post_save, sender=Document)
def document_saved(sender, instance, created, **kwargs):
    if created:
        effects.document_inserted(instance)


@receiver(post_delete, sender=Document)
def document_deleted(sender, instance, **kwargs):
    effects.document_deleted(effects.row_json(instance), instance)


@receiver(post_save, sender=get_user_model())
def user_saved(sender, instance, created, **kwargs):
    if created:
        effects.user_created(instance)
