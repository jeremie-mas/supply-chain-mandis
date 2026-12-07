from apps.common.serializers import SupabaseModelSerializer

from .models import Decoder, Stock, StockMovement


class StockSerializer(SupabaseModelSerializer):
    class Meta:
        model = Stock
        fields = '__all__'


class StockMovementSerializer(SupabaseModelSerializer):
    class Meta:
        model = StockMovement
        fields = '__all__'


class DecoderSerializer(SupabaseModelSerializer):
    class Meta:
        model = Decoder
        fields = '__all__'
