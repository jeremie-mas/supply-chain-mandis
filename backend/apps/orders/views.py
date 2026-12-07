"""
Commandes, lignes et vouchers. Règles d'accès : orders/policies.py (RLS Supabase).
Les circuits métier (validation, paiement, expédition, modification atomique, annulation)
arrivent à l'étape A4.
"""
from apps.common.policies import PolicyViewSet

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


class OrderItemViewSet(PolicyViewSet):
    policy = OrderItemPolicy()
    serializer_class = OrderItemSerializer
    queryset = OrderItem.objects.all()
    filterset_fields = ('order_id', 'product_id')


class VoucherViewSet(PolicyViewSet):
    policy = VoucherPolicy()
    serializer_class = VoucherSerializer
    queryset = Voucher.objects.all().order_by('-created_at')
    filterset_fields = ('pays_id', 'formule', 'status', 'assigned_to_user_id', 'assigned_order_id')
    search_fields = ('voucher_number',)
