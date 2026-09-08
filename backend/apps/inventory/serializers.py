from rest_framework import serializers
from .models import Inventory, Decoder, StockMovement


class InventorySerializer(serializers.ModelSerializer):
    product_name = serializers.ReadOnlyField(source='product.name')
    product_reference = serializers.ReadOnlyField(source='product.reference')
    pays_code = serializers.ReadOnlyField(source='pays.code')

    class Meta:
        model = Inventory
        fields = '__all__'


class DecoderSerializer(serializers.ModelSerializer):
    pays_name = serializers.ReadOnlyField(source='pays.name')

    class Meta:
        model = Decoder
        fields = '__all__'


class StockMovementSerializer(serializers.ModelSerializer):
    product_name = serializers.ReadOnlyField(source='product.name')
    user_email = serializers.ReadOnlyField(source='user.email')

    class Meta:
        model = StockMovement
        fields = '__all__'
