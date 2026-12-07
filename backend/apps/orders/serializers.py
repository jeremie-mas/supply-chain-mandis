from apps.common.serializers import SupabaseModelSerializer

from .models import Order, OrderItem, Voucher


class OrderItemSerializer(SupabaseModelSerializer):
    class Meta:
        model = OrderItem
        fields = '__all__'


class OrderSerializer(SupabaseModelSerializer):
    """Commande avec ses lignes, comme `select('*, order_items(*)')` côté Supabase."""
    order_items = OrderItemSerializer(many=True, read_only=True)

    class Meta:
        model = Order
        fields = '__all__'
        extra_kwargs = {'order_number': {'required': False}}


class VoucherSerializer(SupabaseModelSerializer):
    class Meta:
        model = Voucher
        fields = '__all__'
