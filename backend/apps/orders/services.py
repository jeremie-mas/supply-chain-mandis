"""
Services métier d'interconnexion et de synchronisation automatique entre les modules :
- Commandes (Order)
- Stocks & Mouvements (Inventory / StockMovement)
- Décodeurs (Decoder)
- Vouchers (Voucher)
- Expéditions & Livraisons (Expedition / Delivery)
- Paiements (Payment)
- Activité & Notifications (ActivityLog / Notification)
"""
import uuid
from django.db import transaction
from django.utils import timezone

from apps.catalog.models import Product
from apps.inventory.models import Inventory, Decoder, StockMovement
from apps.orders.models import Order, OrderItem, Voucher
from apps.deliveries.models import Expedition, Delivery
from apps.payments.models import Payment
from apps.activity.models import ActivityLog, Notification

# Rôles devant impérativement payer AVANT expédition
MUST_PAY_BEFORE_EXPEDITION_ROLES = {'point_de_vente', 'client_grossiste'}


@transaction.atomic
def process_order_expedition(order: Order, operator_user=None):
    """
    Déclenché lorsqu'une commande est expédiée (status = 'en_livraison').

    Actions automatiques synchronisées :
    1. Vérification du paiement si obligatoire (PDV, Grossiste)
    2. Décrément du stock dans Inventory
    3. Création d'un StockMovement de type 'OUT'
    4. Vente et assignation des décodeurs unitaires (Decoder -> 'vendu')
    5. Génération/attribution des Vouchers si la commande contient des vouchers
    6. Création automatique de l'Expédition et de la Livraison
    7. Traçabilité : ActivityLog + Notification au client
    """
    # 1. Contrôle paiement obligatoire
    if order.client_type in MUST_PAY_BEFORE_EXPEDITION_ROLES and order.payment_status != 'paye':
        raise ValueError(
            f"La commande {order.order_number} doit être entièrement payée avant l'expédition "
            f"pour le rôle '{order.get_client_type_display() or order.client_type}'."
        )

    # 2 & 3. Décrémenter le stock et créer les mouvements de stock
    for item in order.items.select_related('product').all():
        product = item.product
        if not product:
            continue

        # Décrémenter Inventory pour ce produit et ce pays
        inv, _ = Inventory.objects.get_or_create(
            product=product,
            pays=order.pays,
            defaults={'quantity': 0, 'reorder_level': 10}
        )
        # Empêcher le stock négatif (minimum 0)
        inv.quantity = max(0, inv.quantity - item.quantity)
        inv.save(update_fields=['quantity', 'updated_at'])

        # Enregistrer le mouvement de stock
        StockMovement.objects.create(
            product=product,
            pays=order.pays,
            movement_type='OUT',
            quantity=item.quantity,
            reason=f"Expédition Commande #{order.order_number}",
            user=operator_user or order.user
        )

        # 4. Marquer les décodeurs comme 'vendu' par carton
        if product.category == 'Décodeur':
            available_decoders = Decoder.objects.filter(
                product=product,
                pays=order.pays,
                status='en_stock'
            )[:item.quantity]

            for dec in available_decoders:
                dec.status = 'vendu'
                dec.assigned_user = order.user
                dec.save(update_fields=['status', 'assigned_user', 'updated_at'])

        # 5. Générer les Vouchers si l'article est un voucher
        if product.category == 'Voucher' or item.voucher_formule:
            formule = item.voucher_formule or product.voucher_formule or 'friendly'
            for _ in range(item.quantity):
                code = f"VCH-{uuid.uuid4().hex[:8].upper()}"
                secret = f"{uuid.uuid4().hex[:6].upper()}"
                Voucher.objects.create(
                    code=code,
                    secret_number=secret,
                    formule=formule,
                    duree_mois=1,
                    order_item=item,
                    pays=order.pays,
                    status='attribue',
                    used_by=order.user,
                )

    # 6. Création automatique de l’Expédition & de la Livraison
    expedition, created = Expedition.objects.get_or_create(
        order=order,
        defaults={
            'tracking_number': f"TRK-{order.order_number}",
            'transporter': order.payment_method or 'Transporteur Interne',
            'origin': 'Entrepôt Central',
            'destination': order.shipping_address or order.locality or f"Pays {order.pays.code}",
            'status': 'expediee',
            'shipped_at': timezone.now(),
        }
    )

    if created:
        Delivery.objects.create(
            expedition=expedition,
            recipient_name=order.client_name or order.user.full_name or order.user.email,
            recipient_phone=order.user.phone or '',
            delivery_address=order.shipping_address or order.locality or '',
            status='en_cours',
        )

    # 7. Journal d'activité & Notification
    ActivityLog.objects.create(
        module='orders',
        action='expediee',
        user=operator_user or order.user,
        user_name=(operator_user or order.user).full_name or (operator_user or order.user).email,
        user_role=(operator_user or order.user).role,
        entity_id=str(order.id),
        entity_label=f"Commande {order.order_number}",
        details={
            'status': 'en_livraison',
            'total_amount': float(order.total_amount),
            'items_count': order.items.count(),
        }
    )

    Notification.objects.create(
        user=order.user,
        title="Commande expédiée",
        message=f"Votre commande #{order.order_number} a été expédiée et est en cours de livraison."
    )


@transaction.atomic
def process_payment_confirmation(payment: Payment, operator_user=None):
    """
    Déclenché lorsqu'un paiement passe au statut 'paye'.

    Actions automatiques synchronisées :
    1. Mise à jour de la commande associée (order.payment_status = 'paye')
    2. Recalcul et validation du solde
    3. Notification + Log d'activité
    """
    order = payment.order
    if not order:
        return

    # Calculer la somme de tous les paiements réussis sur cette commande
    total_paid = sum(
        p.amount for p in order.payments.filter(status='paye')
    )

    if total_paid >= order.total_amount:
        order.payment_status = 'paye'
    elif total_paid > 0:
        order.payment_status = 'partiel'
    order.payment_method = payment.payment_method
    order.payment_reference = payment.transaction_reference
    order.save(update_fields=['payment_status', 'payment_method', 'payment_reference', 'updated_at'])

    # Traçabilité & Notification
    ActivityLog.objects.create(
        module='payments',
        action='paye',
        user=operator_user or payment.user,
        user_name=(operator_user or payment.user).full_name or payment.user.email,
        user_role=(operator_user or payment.user).role,
        entity_id=str(payment.id),
        entity_label=f"Paiement {payment.transaction_reference}",
        details={
            'amount': float(payment.amount),
            'order_number': order.order_number,
            'payment_status': order.payment_status,
        }
    )

    Notification.objects.create(
        user=order.user,
        title="Paiement confirmé",
        message=f"Le paiement de {payment.amount} F CFA pour la commande #{order.order_number} a été validé."
    )


@transaction.atomic
def process_delivery_confirmation(delivery: Delivery, status: str, notes: str = '', photo_url: str = '', signature_url: str = '', operator_user=None):
    """
    Déclenché lors de la confirmation d'une livraison (par le destinataire ou livreur).
    - Si status == 'conforme' : marque la livraison comme 'livree', met à jour l'expédition et la commande.
    - Si status == 'litige' : passe la livraison en 'litige', enregistre un incident et alerte la logistique.
    """
    now = timezone.now()
    delivery.confirmation_status = status
    delivery.confirmation_note = notes
    if photo_url:
        delivery.delivery_photo_url = photo_url
    if signature_url:
        delivery.signature_url = signature_url
    if operator_user:
        delivery.confirmed_by = operator_user
    delivery.confirmed_at = now

    expedition = delivery.expedition
    order = expedition.order if expedition else None

    if status == 'conforme':
        delivery.status = 'livree'
        delivery.delivered_at = now
        delivery.save()

        if expedition:
            expedition.status = 'recue'
            expedition.received_at = now
            expedition.save(update_fields=['status', 'received_at'])

        if order:
            order.status = 'livree'
            order.delivery_confirmation_status = 'conforme'
            order.delivery_confirmation_note = notes
            if photo_url:
                order.delivery_photo_url = photo_url
            order.delivery_confirmed_at = now
            order.save(update_fields=[
                'status', 'delivery_confirmation_status',
                'delivery_confirmation_note', 'delivery_photo_url',
                'delivery_confirmed_at', 'updated_at'
            ])

            # Notification au client
            Notification.objects.create(
                user=order.user,
                title="Livraison confirmée",
                message=f"La livraison de votre commande #{order.order_number} a été confirmée comme conforme."
            )

        # Journal d'activité
        ActivityLog.objects.create(
            module='deliveries',
            action='livree',
            user=operator_user or (order.user if order else None),
            user_name=(operator_user or (order.user if order else None)).full_name if (operator_user or order) else 'Système',
            user_role=(operator_user or (order.user if order else None)).role if (operator_user or order) else '',
            entity_id=str(delivery.id),
            entity_label=f"Livraison Commande #{order.order_number if order else ''}",
            details={'status': 'livree', 'confirmation_status': 'conforme', 'notes': notes}
        )

    elif status == 'litige':
        delivery.status = 'litige'
        delivery.save()

        if expedition:
            expedition.status = 'litige'
            expedition.save(update_fields=['status'])

        if order:
            order.delivery_confirmation_status = 'litige'
            order.delivery_confirmation_note = notes
            if photo_url:
                order.delivery_photo_url = photo_url
            order.save(update_fields=[
                'delivery_confirmation_status', 'delivery_confirmation_note',
                'delivery_photo_url', 'updated_at'
            ])

        # Enregistrement de l'incident
        from apps.deliveries.models import DeliveryIssue
        issue = DeliveryIssue.objects.create(
            delivery=delivery,
            issue_type='autre' if not notes else 'produit_non_conforme',
            description=notes or "Litige signalé lors de la réception.",
            photo_url=photo_url,
            reported_by=operator_user or (order.user if order else None)
        )

        # Notification aux gestionnaires logistiques ou au client
        if order:
            Notification.objects.create(
                user=order.user,
                title="Litige de livraison enregistré",
                message=f"Un litige a été enregistré pour la livraison de votre commande #{order.order_number}. L'équipe logistique va examiner l'incident."
            )

        # Journal d'activité
        ActivityLog.objects.create(
            module='deliveries',
            action='litige',
            user=operator_user or (order.user if order else None),
            user_name=(operator_user or (order.user if order else None)).full_name if (operator_user or order) else 'Système',
            user_role=(operator_user or (order.user if order else None)).role if (operator_user or order) else '',
            entity_id=str(delivery.id),
            entity_label=f"Litige Livraison Commande #{order.order_number if order else ''}",
            details={'status': 'litige', 'issue_id': str(issue.id), 'notes': notes}
        )


@transaction.atomic
def process_delivery_completion(delivery: Delivery, operator_user=None):
    """
    Déclenché lorsqu'une livraison passe au statut 'livree'.
    Appelle process_delivery_confirmation avec status='conforme'.
    """
    process_delivery_confirmation(delivery, status='conforme', operator_user=operator_user)

