"""
Demandes d'abonnement terrain. Règles d'accès : subscriptions/policies.py (RLS Supabase).
Le circuit de double validation et ses notifications arrivent à l'étape A4.
"""
from apps.common.policies import PolicyViewSet

from .models import Subscription
from .policies import SubscriptionPolicy
from .serializers import SubscriptionSerializer


class SubscriptionViewSet(PolicyViewSet):
    policy = SubscriptionPolicy()
    serializer_class = SubscriptionSerializer
    queryset = Subscription.objects.all()
    http_method_names = ['get', 'post', 'patch', 'put', 'head', 'options']  # pas de DELETE (RLS)
    filterset_fields = ('pays_id', 'status', 'kind', 'created_by')
    search_fields = ('client_name', 'decoder_number', 'voucher_number')

    def create_overrides(self):
        user = self.request.user
        return {'created_by': user.pk, 'created_by_name': user.full_name, 'created_by_role': user.role}
