from rest_framework import serializers
from .models import Country, CommercialZone, Product, VoucherFormulePrice


class CountrySerializer(serializers.ModelSerializer):
    class Meta:
        model = Country
        fields = '__all__'


class CommercialZoneSerializer(serializers.ModelSerializer):
    pays_name = serializers.ReadOnlyField(source='pays.name')

    class Meta:
        model = CommercialZone
        fields = '__all__'


class ProductSerializer(serializers.ModelSerializer):
    pays_name = serializers.ReadOnlyField(source='pays.name')

    class Meta:
        model = Product
        fields = '__all__'


class VoucherFormulePriceSerializer(serializers.ModelSerializer):
    pays_code = serializers.ReadOnlyField(source='pays.code')

    class Meta:
        model = VoucherFormulePrice
        fields = '__all__'
