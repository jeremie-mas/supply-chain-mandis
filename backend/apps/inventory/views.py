"""
Stock, mouvements et décodeurs. Règles d'accès : inventory/policies.py (RLS Supabase).
"""
from apps.common.policies import PolicyViewSet

from .models import Decoder, Stock, StockMovement
from .policies import DecoderPolicy, StockMovementPolicy, StockPolicy
from .serializers import DecoderSerializer, StockMovementSerializer, StockSerializer


class StockViewSet(PolicyViewSet):
    policy = StockPolicy()
    serializer_class = StockSerializer
    queryset = Stock.objects.all()
    filterset_fields = ('pays_id', 'product_id')
    pagination_class = None


class StockMovementViewSet(PolicyViewSet):
    policy = StockMovementPolicy()
    serializer_class = StockMovementSerializer
    queryset = StockMovement.objects.all()
    filterset_fields = ('pays_id', 'product_id', 'type')

    def perform_create(self, serializer):
        if not serializer.validated_data.get('user_name'):
            serializer.validated_data['user_name'] = self.request.user.full_name
        super().perform_create(serializer)


class DecoderViewSet(PolicyViewSet):
    policy = DecoderPolicy()
    upsert_conflict_fields = ('serial_number',)
    serializer_class = DecoderSerializer
    queryset = Decoder.objects.all().order_by('-created_at')
    filterset_fields = ('pays_id', 'product_id', 'status', 'carton_no', 'assigned_order_id')
    search_fields = ('serial_number', 'carton_no')
