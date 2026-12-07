from apps.common.serializers import SupabaseModelSerializer

from .models import (
    ClientProductAccess, CommercialZone, DecoderRolePrice, Locality, Pays, Product, VoucherFormulePrice,
)


class PaysSerializer(SupabaseModelSerializer):
    class Meta:
        model = Pays
        fields = '__all__'


class ProductSerializer(SupabaseModelSerializer):
    class Meta:
        model = Product
        fields = '__all__'


class VoucherFormulePriceSerializer(SupabaseModelSerializer):
    class Meta:
        model = VoucherFormulePrice
        fields = '__all__'


class DecoderRolePriceSerializer(SupabaseModelSerializer):
    class Meta:
        model = DecoderRolePrice
        fields = '__all__'


class LocalitySerializer(SupabaseModelSerializer):
    class Meta:
        model = Locality
        fields = '__all__'


class CommercialZoneSerializer(SupabaseModelSerializer):
    class Meta:
        model = CommercialZone
        fields = '__all__'


class ClientProductAccessSerializer(SupabaseModelSerializer):
    class Meta:
        model = ClientProductAccess
        fields = '__all__'
