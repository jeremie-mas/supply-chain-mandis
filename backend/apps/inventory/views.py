"""
Stock, mouvements et décodeurs. Règles d'accès provisoires (étape A3 à venir).
"""
from rest_framework import viewsets

from apps.accounts.permissions import (
    IsAuthenticatedWithRole,
    IsCountryScopedOrAbove,
    get_country_filtered_queryset,
)

from .models import Decoder, Stock, StockMovement
from .serializers import DecoderSerializer, StockMovementSerializer, StockSerializer


class CountryScopedViewSet(viewsets.ModelViewSet):
    """Lecture : tout utilisateur connecté (filtré par pays). Écriture : rôles pays et globaux."""
    model = None

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAuthenticatedWithRole()]
        return [IsCountryScopedOrAbove()]

    def get_queryset(self):
        return get_country_filtered_queryset(self.model.objects.all(), self.request.user)


class StockViewSet(CountryScopedViewSet):
    model = Stock
    serializer_class = StockSerializer
    filterset_fields = ('pays_id', 'product_id')
    pagination_class = None


class StockMovementViewSet(CountryScopedViewSet):
    model = StockMovement
    serializer_class = StockMovementSerializer
    filterset_fields = ('pays_id', 'product_id', 'type')

    def perform_create(self, serializer):
        user = self.request.user
        serializer.save(user_name=serializer.validated_data.get('user_name') or user.full_name)


class DecoderViewSet(CountryScopedViewSet):
    model = Decoder
    serializer_class = DecoderSerializer
    filterset_fields = ('pays_id', 'product_id', 'status', 'carton_no', 'assigned_order_id')
    search_fields = ('serial_number', 'carton_no')
