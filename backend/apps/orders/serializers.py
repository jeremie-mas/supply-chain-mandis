from rest_framework import serializers
from .models import Order, OrderItem, Voucher
from apps.catalog.models import Country


class OrderItemSerializer(serializers.ModelSerializer):
    product_name = serializers.ReadOnlyField(source='product.name')
    product_reference = serializers.ReadOnlyField(source='product.reference')

    class Meta:
        model = OrderItem
        fields = '__all__'


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    # Compatibility names used by the web interface.  Keeping them here makes
    # the Django API the adapter while the database remains normalized.
    order_items = OrderItemSerializer(source='items', many=True, read_only=True)
    client = serializers.CharField(source='client_name', required=False)
    total = serializers.DecimalField(source='total_amount', max_digits=14, decimal_places=2, required=False)
    pays_id = serializers.PrimaryKeyRelatedField(source='pays', queryset=Country.objects.all(), required=False)
    user_email = serializers.ReadOnlyField(source='user.email')
    user_name = serializers.ReadOnlyField(source='user.full_name')
    pays_code = serializers.ReadOnlyField(source='pays.code')

    class Meta:
        model = Order
        fields = '__all__'


class VoucherSerializer(serializers.ModelSerializer):
    pays_code = serializers.ReadOnlyField(source='pays.code')

    class Meta:
        model = Voucher
        fields = '__all__'
