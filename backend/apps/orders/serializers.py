from rest_framework import serializers
from .models import Order, OrderItem, Voucher


class OrderItemSerializer(serializers.ModelSerializer):
    product_name = serializers.ReadOnlyField(source='product.name')
    product_reference = serializers.ReadOnlyField(source='product.reference')

    class Meta:
        model = OrderItem
        fields = '__all__'


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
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
