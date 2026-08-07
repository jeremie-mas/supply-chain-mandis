from rest_framework import serializers
from .models import Expedition, Delivery


class DeliverySerializer(serializers.ModelSerializer):
    class Meta:
        model = Delivery
        fields = '__all__'


class ExpeditionSerializer(serializers.ModelSerializer):
    deliveries = DeliverySerializer(many=True, read_only=True)
    order_number = serializers.ReadOnlyField(source='order.order_number')

    class Meta:
        model = Expedition
        fields = '__all__'
