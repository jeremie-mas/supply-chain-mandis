"""
Demandes d'abonnement terrain. Règles d'accès provisoires (A3) ; le circuit de double
validation et ses notifications arrivent à l'étape A4.
"""
from rest_framework import viewsets

from apps.accounts.permissions import COUNTRY_SCOPED_ROLES, GLOBAL_ROLES, IsAuthenticatedWithRole

from .models import Subscription
from .serializers import SubscriptionSerializer


class SubscriptionViewSet(viewsets.ModelViewSet):
    serializer_class = SubscriptionSerializer
    permission_classes = [IsAuthenticatedWithRole]
    filterset_fields = ('pays_id', 'status', 'kind', 'created_by')
    search_fields = ('client_name', 'decoder_number', 'voucher_number')

    def get_queryset(self):
        user = self.request.user
        qs = Subscription.objects.all()
        if user.role in GLOBAL_ROLES:
            return qs
        if user.role in COUNTRY_SCOPED_ROLES:
            return qs.filter(pays_id=user.pays_id) if user.pays_id else qs.none()
        return qs.filter(created_by=user.id)

    def perform_create(self, serializer):
        user = self.request.user
        serializer.save(created_by=user.id, created_by_name=user.full_name, created_by_role=user.role)
