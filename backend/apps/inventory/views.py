from rest_framework import viewsets
from .models import Inventory, Decoder, StockMovement
from .serializers import InventorySerializer, DecoderSerializer, StockMovementSerializer
from apps.accounts.permissions import (
    IsAuthenticatedWithRole,
    IsCountryScopedOrAbove,
    IsGlobalRole,
    get_country_filtered_queryset,
    GLOBAL_ROLES,
    CLIENT_SCOPED_ROLES,
)


class InventoryViewSet(viewsets.ModelViewSet):
    """
    Stocks par localisation.
    - Global : tout voir
    - Pays   : uniquement leur pays
    - Client : lecture seule, leur pays uniquement
    """
    serializer_class = InventorySerializer

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAuthenticatedWithRole()]
        return [IsCountryScopedOrAbove()]

    def get_queryset(self):
        user = self.request.user
        qs = Inventory.objects.all().order_by('-updated_at')
        return get_country_filtered_queryset(qs, user, pays_field='pays_id')


class DecoderViewSet(viewsets.ModelViewSet):
    """
    Décodeurs (numéros de série).
    - Global : tout
    - Pays   : leur pays
    - Client : uniquement les décodeurs qui leur sont assignés
    """
    serializer_class = DecoderSerializer

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAuthenticatedWithRole()]
        return [IsCountryScopedOrAbove()]

    def get_queryset(self):
        user = self.request.user
        qs = Decoder.objects.all().order_by('-created_at')
        if user.role in GLOBAL_ROLES:
            return qs
        if user.role in CLIENT_SCOPED_ROLES:
            # Un client voit uniquement les décodeurs qui lui sont assignés
            return qs.filter(assigned_user=user)
        # Rôle pays
        if user.pays_id:
            return qs.filter(pays_id=user.pays_id)
        return qs.none()


class StockMovementViewSet(viewsets.ModelViewSet):
    """
    Mouvements de stock.
    - Global : tout
    - Pays   : leur pays
    - Client : lecture seule, mouvements de leur pays (lecture)
    """
    serializer_class = StockMovementSerializer

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAuthenticatedWithRole()]
        return [IsCountryScopedOrAbove()]

    def get_queryset(self):
        user = self.request.user
        qs = StockMovement.objects.all().order_by('-created_at')
        return get_country_filtered_queryset(qs, user, pays_field='pays_id')

    def perform_create(self, serializer):
        """Associer automatiquement l'utilisateur connecté au mouvement."""
        serializer.save(user=self.request.user)
