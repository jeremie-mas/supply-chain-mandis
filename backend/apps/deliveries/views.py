from rest_framework import viewsets
from .models import Expedition, Delivery
from .serializers import ExpeditionSerializer, DeliverySerializer
from apps.orders.services import process_delivery_completion
from apps.accounts.permissions import (
    IsAuthenticatedWithRole,
    IsCountryScopedOrAbove,
    IsGlobalRole,
    GLOBAL_ROLES,
    COUNTRY_SCOPED_ROLES,
)


class ExpeditionViewSet(viewsets.ModelViewSet):
    """
    Expéditions logistiques.
    """
    serializer_class = ExpeditionSerializer
    permission_classes = [IsAuthenticatedWithRole]

    def get_queryset(self):
        user = self.request.user
        qs = Expedition.objects.all().order_by('-created_at')
        if user.role in GLOBAL_ROLES:
            return qs
        if user.role in COUNTRY_SCOPED_ROLES:
            if user.pays_id:
                return qs.filter(order__pays_id=user.pays_id)
            return qs.none()
        return qs.filter(order__user=user)


class DeliveryViewSet(viewsets.ModelViewSet):
    """
    Livraisons avec synchronisation automatique sur la commande et l'expédition.
    - Status 'livree' -> marque l'expédition 'recue', la commande 'livree', et notifie le client.
    """
    serializer_class = DeliverySerializer
    permission_classes = [IsAuthenticatedWithRole]

    def get_queryset(self):
        user = self.request.user
        qs = Delivery.objects.all().order_by('-created_at')
        if user.role in GLOBAL_ROLES:
            return qs
        if user.role in COUNTRY_SCOPED_ROLES:
            if user.pays_id:
                return qs.filter(expedition__order__pays_id=user.pays_id)
            return qs.none()
        return qs.filter(expedition__order__user=user)

    def perform_update(self, serializer):
        """Synchroniser le statut de la commande à la livraison."""
        old_delivery = self.get_object()
        old_status = old_delivery.status

        updated_delivery = serializer.save()
        if updated_delivery.status == 'livree' and old_status != 'livree':
            process_delivery_completion(updated_delivery, operator_user=self.request.user)
