"""
Référentiels. Règles d'accès : catalog/policies.py (traduction des policies RLS Supabase).
"""
from apps.common.policies import PolicyViewSet

from . import policies
from .models import (
    ClientProductAccess, CommercialZone, DecoderRolePrice, Locality, Pays, Product, VoucherFormulePrice,
)
from .serializers import (
    ClientProductAccessSerializer,
    CommercialZoneSerializer,
    DecoderRolePriceSerializer,
    LocalitySerializer,
    PaysSerializer,
    ProductSerializer,
    VoucherFormulePriceSerializer,
)


class PaysViewSet(PolicyViewSet):
    policy = policies.PaysPolicy()
    serializer_class = PaysSerializer
    queryset = Pays.objects.all().order_by('nom')
    pagination_class = None


class ProductViewSet(PolicyViewSet):
    policy = policies.ProductPolicy()
    upsert_conflict_fields = ('reference',)
    serializer_class = ProductSerializer
    queryset = Product.objects.all().order_by('name')
    filterset_fields = ('category', 'is_active', 'pays_id')
    search_fields = ('name', 'reference')
    pagination_class = None


class VoucherFormulePriceViewSet(PolicyViewSet):
    policy = policies.VoucherFormulePricePolicy()
    serializer_class = VoucherFormulePriceSerializer
    queryset = VoucherFormulePrice.objects.all()
    pagination_class = None


class DecoderRolePriceViewSet(PolicyViewSet):
    policy = policies.DecoderRolePricePolicy()
    serializer_class = DecoderRolePriceSerializer
    queryset = DecoderRolePrice.objects.all()
    pagination_class = None


class LocalityViewSet(PolicyViewSet):
    policy = policies.LocalityPolicy()
    serializer_class = LocalitySerializer
    queryset = Locality.objects.all().order_by('region', 'prefecture', 'commune', 'canton', 'localite')
    filterset_fields = ('pays_id', 'region', 'prefecture', 'commune', 'canton')
    search_fields = ('localite', 'canton', 'commune', 'prefecture', 'region')
    pagination_class = None


class CommercialZoneViewSet(PolicyViewSet):
    policy = policies.CommercialZonePolicy()
    serializer_class = CommercialZoneSerializer
    queryset = CommercialZone.objects.all().order_by('region')
    filterset_fields = ('user_id', 'pays_id', 'scope_level')
    pagination_class = None

    def create_overrides(self):
        return {'created_by': self.request.user.pk}


class ClientProductAccessViewSet(PolicyViewSet):
    policy = policies.ClientProductAccessPolicy()
    upsert_conflict_fields = ('user_id', 'product_id')
    serializer_class = ClientProductAccessSerializer
    queryset = ClientProductAccess.objects.all()
    filterset_fields = ('user_id', 'product_id')
    pagination_class = None
