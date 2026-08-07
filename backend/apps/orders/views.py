from rest_framework import viewsets, status
from rest_framework.response import Response
from .models import Order, OrderItem, Voucher
from .serializers import OrderSerializer, OrderItemSerializer, VoucherSerializer
from .services import process_order_expedition
from apps.accounts.permissions import (
    IsAuthenticatedWithRole,
    IsCountryScopedOrAbove,
    IsGlobalRole,
    GLOBAL_ROLES,
    COUNTRY_SCOPED_ROLES,
    CLIENT_SCOPED_ROLES,
)


class OrderViewSet(viewsets.ModelViewSet):
    """
    Commandes avec synchronisation automatique inter-modules.
    - Status 'en_livraison' -> décrémente stock, vend décodeurs, génère vouchers & livraison
    - Global  : toutes les commandes de tous les pays
    - Pays    : toutes les commandes de leur pays
    - Client  : uniquement leurs propres commandes
    """
    serializer_class = OrderSerializer
    permission_classes = [IsAuthenticatedWithRole]

    def get_queryset(self):
        user = self.request.user
        qs = Order.objects.all().order_by('-created_at')

        if user.role in GLOBAL_ROLES:
            return qs
        if user.role in COUNTRY_SCOPED_ROLES:
            if user.pays_id:
                return qs.filter(pays_id=user.pays_id)
            return qs.none()
        # Rôle client : uniquement ses propres commandes
        return qs.filter(user=user)

    def perform_create(self, serializer):
        """Associer automatiquement l'utilisateur et préremplir client_name/client_type."""
        user = self.request.user
        serializer.save(
            user=user,
            client_name=user.full_name or user.email,
            client_type=user.role if user.role in CLIENT_SCOPED_ROLES else '',
        )

    def perform_update(self, serializer):
        """Déclencher la synchronisation automatique si la commande passe en expédition."""
        old_instance = self.get_object()
        old_status = old_instance.status

        updated_order = serializer.save()

        # Si le statut passe à 'en_livraison' ou 'expediee', déclencher l'expédition auto
        if updated_order.status in ('en_livraison', 'expediee') and old_status not in ('en_livraison', 'expediee'):
            try:
                process_order_expedition(updated_order, operator_user=self.request.user)
            except ValueError as e:
                # Annuler le statut si le contrôle échoue (ex: paiement requis non effectué)
                updated_order.status = old_status
                updated_order.save(update_fields=['status'])
                raise Response({'detail': str(e)}, status=status.HTTP_400_BAD_REQUEST)


class OrderItemViewSet(viewsets.ModelViewSet):
    """
    Lignes de commande : filtrées selon la commande parente.
    """
    serializer_class = OrderItemSerializer
    permission_classes = [IsAuthenticatedWithRole]

    def get_queryset(self):
        user = self.request.user
        if user.role in GLOBAL_ROLES:
            return OrderItem.objects.all()
        if user.role in COUNTRY_SCOPED_ROLES:
            if user.pays_id:
                return OrderItem.objects.filter(order__pays_id=user.pays_id)
            return OrderItem.objects.none()
        return OrderItem.objects.filter(order__user=user)


class VoucherViewSet(viewsets.ModelViewSet):
    """
    Vouchers.
    """
    serializer_class = VoucherSerializer
    permission_classes = [IsAuthenticatedWithRole]

    def get_queryset(self):
        user = self.request.user
        qs = Voucher.objects.all().order_by('-created_at')

        if user.role in GLOBAL_ROLES:
            return qs
        if user.role in COUNTRY_SCOPED_ROLES:
            if user.pays_id:
                return qs.filter(pays_id=user.pays_id)
            return qs.none()
        return qs.filter(order_item__order__user=user)
