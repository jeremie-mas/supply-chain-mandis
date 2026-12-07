"""
Commandes, lignes et vouchers. Règles d'accès : orders/policies.py (RLS Supabase).
Les effets des changements de statut sont dans triggers.py (appelés par Order.save) et
les deux fonctions RPC Supabase dans services.py.
"""
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.policies import PolicyViewSet

from . import services

from .models import Order, OrderItem, Voucher
from .policies import OrderItemPolicy, OrderPolicy, VoucherPolicy
from .serializers import OrderItemSerializer, OrderSerializer, VoucherSerializer


class OrderViewSet(PolicyViewSet):
    policy = OrderPolicy()
    serializer_class = OrderSerializer
    queryset = Order.objects.prefetch_related('order_items').order_by('-created_at')
    http_method_names = ['get', 'post', 'patch', 'put', 'head', 'options']  # pas de DELETE (RLS)
    filterset_fields = ('pays_id', 'status', 'payment_status', 'client_type', 'created_by')
    search_fields = ('order_number', 'client')

    def create_overrides(self):
        user = self.request.user
        return {'created_by': user.pk, 'created_by_role': user.role}

    @action(detail=False, methods=['post'], url_path='check-allowed')
    def check_allowed(self, request):
        """rpc('check_client_order_allowed', {_items}) → {allowed, errors}."""
        items = request.data.get('items', request.data.get('_items')) or []
        return Response(services.check_client_order_allowed(request.user, items))

    @action(detail=True, methods=['post'], url_path='update-with-items')
    def update_with_items(self, request, pk=None):
        """rpc('update_order_with_items', {_order_id, _order, _items}) → nouveau total."""
        data = request.data
        try:
            total = services.update_order_with_items(
                request.user, pk, data.get('order', data.get('_order')), data.get('items', data.get('_items')),
            )
        except services.OrderRpcError as exc:
            return Response({'message': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        total = int(total) if total == total.to_integral_value() else float(total)
        return Response({'total': total})


class OrderItemViewSet(PolicyViewSet):
    policy = OrderItemPolicy()
    serializer_class = OrderItemSerializer
    queryset = OrderItem.objects.all()
    filterset_fields = ('order_id', 'product_id')


class VoucherViewSet(PolicyViewSet):
    policy = VoucherPolicy()
    upsert_conflict_fields = ('voucher_number',)
    serializer_class = VoucherSerializer
    queryset = Voucher.objects.all().order_by('-created_at')
    filterset_fields = ('pays_id', 'formule', 'status', 'assigned_to_user_id', 'assigned_order_id')
    search_fields = ('voucher_number',)
