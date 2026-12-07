"""
Commandes, lignes et vouchers. Règles d'accès provisoires : elles seront remplacées à
l'étape A3 (policies RLS) et les circuits métier (validation, paiement, expédition,
modification atomique, annulation) seront ajoutés à l'étape A4.
"""
from rest_framework import viewsets

from apps.accounts.permissions import COUNTRY_SCOPED_ROLES, GLOBAL_ROLES, IsAuthenticatedWithRole

from .models import Order, OrderItem, Voucher
from .serializers import OrderItemSerializer, OrderSerializer, VoucherSerializer


def scope_orders(qs, user, prefix=''):
    """Global : tout. Rôle pays : son pays. Autres : ses propres commandes."""
    if user.role in GLOBAL_ROLES:
        return qs
    if user.role in COUNTRY_SCOPED_ROLES:
        return qs.filter(**{f'{prefix}pays_id': user.pays_id}) if user.pays_id else qs.none()
    return qs.filter(**{f'{prefix}created_by': user.id})


class OrderViewSet(viewsets.ModelViewSet):
    serializer_class = OrderSerializer
    permission_classes = [IsAuthenticatedWithRole]
    filterset_fields = ('pays_id', 'status', 'payment_status', 'client_type', 'created_by')
    search_fields = ('order_number', 'client')

    def get_queryset(self):
        qs = Order.objects.prefetch_related('order_items').order_by('-created_at')
        return scope_orders(qs, self.request.user)

    def perform_create(self, serializer):
        user = self.request.user
        serializer.save(created_by=user.id, created_by_role=user.role)


class OrderItemViewSet(viewsets.ModelViewSet):
    serializer_class = OrderItemSerializer
    permission_classes = [IsAuthenticatedWithRole]
    filterset_fields = ('order_id', 'product_id')

    def get_queryset(self):
        return scope_orders(OrderItem.objects.all(), self.request.user, prefix='order__')


class VoucherViewSet(viewsets.ModelViewSet):
    serializer_class = VoucherSerializer
    permission_classes = [IsAuthenticatedWithRole]
    filterset_fields = ('pays_id', 'formule', 'status', 'assigned_to_user_id', 'assigned_order_id')
    search_fields = ('voucher_number',)

    def get_queryset(self):
        user = self.request.user
        qs = Voucher.objects.all().order_by('-created_at')
        if user.role in GLOBAL_ROLES:
            return qs
        if user.role in COUNTRY_SCOPED_ROLES:
            return qs.filter(pays_id=user.pays_id) if user.pays_id else qs.none()
        return qs.filter(assigned_to_user=user)
