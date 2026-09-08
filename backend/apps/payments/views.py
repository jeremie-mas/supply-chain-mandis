from rest_framework import viewsets
from .models import Payment, Subscription
from .serializers import PaymentSerializer, SubscriptionSerializer
from apps.orders.services import process_payment_confirmation
from apps.accounts.permissions import (
    IsAuthenticatedWithRole,
    IsCountryScopedOrAbove,
    IsGlobalRole,
    GLOBAL_ROLES,
    COUNTRY_SCOPED_ROLES,
)


class PaymentViewSet(viewsets.ModelViewSet):
    """
    Paiements avec synchronisation automatique sur les commandes.
    - Quand un paiement passe à 'paye' -> met à jour order.payment_status = 'paye'
    """
    serializer_class = PaymentSerializer
    permission_classes = [IsAuthenticatedWithRole]

    def get_queryset(self):
        user = self.request.user
        qs = Payment.objects.all().order_by('-created_at')
        if user.role in GLOBAL_ROLES:
            return qs
        if user.role in COUNTRY_SCOPED_ROLES:
            if user.pays_id:
                return qs.filter(pays_id=user.pays_id)
            return qs.none()
        return qs.filter(user=user)

    def perform_create(self, serializer):
        """Associer l'utilisateur et synchroniser le statut du paiement sur la commande."""
        payment = serializer.save(user=self.request.user)
        if payment.status == 'paye':
            process_payment_confirmation(payment, operator_user=self.request.user)

    def perform_update(self, serializer):
        """Déclencher la mise à jour de la commande si le paiement est validé."""
        old_payment = self.get_object()
        old_status = old_payment.status

        updated_payment = serializer.save()
        if updated_payment.status == 'paye' and old_status != 'paye':
            process_payment_confirmation(updated_payment, operator_user=self.request.user)


class SubscriptionViewSet(viewsets.ModelViewSet):
    """
    Abonnements.
    """
    serializer_class = SubscriptionSerializer
    permission_classes = [IsAuthenticatedWithRole]

    def get_queryset(self):
        user = self.request.user
        qs = Subscription.objects.all().order_by('-created_at')
        if user.role in GLOBAL_ROLES:
            return qs
        if user.role in COUNTRY_SCOPED_ROLES:
            if user.pays_id:
                return qs.filter(user__pays_id=user.pays_id)
            return qs.none()
        return qs.filter(user=user)
