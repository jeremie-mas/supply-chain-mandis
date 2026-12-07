"""
Référentiels. Règles d'accès provisoires (grossières) ; elles seront remplacées à
l'étape A3 par la traduction des policies RLS Supabase.
"""
from rest_framework import viewsets

from apps.accounts.permissions import (
    GLOBAL_ROLES,
    IsAuthenticatedWithRole,
    IsCountryScopedOrAbove,
    IsGlobalRole,
)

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


class ReadAllWriteRestrictedMixin:
    """Lecture : tout utilisateur connecté. Écriture : `write_permission`."""
    write_permission = IsGlobalRole

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAuthenticatedWithRole()]
        return [self.write_permission()]


class PaysViewSet(ReadAllWriteRestrictedMixin, viewsets.ModelViewSet):
    serializer_class = PaysSerializer
    queryset = Pays.objects.all().order_by('nom')
    pagination_class = None


class ProductViewSet(ReadAllWriteRestrictedMixin, viewsets.ModelViewSet):
    serializer_class = ProductSerializer
    queryset = Product.objects.all().order_by('name')
    write_permission = IsCountryScopedOrAbove
    filterset_fields = ('category', 'is_active', 'pays_id')
    search_fields = ('name', 'reference')
    pagination_class = None


class VoucherFormulePriceViewSet(ReadAllWriteRestrictedMixin, viewsets.ModelViewSet):
    serializer_class = VoucherFormulePriceSerializer
    queryset = VoucherFormulePrice.objects.all()
    pagination_class = None


class DecoderRolePriceViewSet(ReadAllWriteRestrictedMixin, viewsets.ModelViewSet):
    serializer_class = DecoderRolePriceSerializer
    queryset = DecoderRolePrice.objects.all()
    pagination_class = None


class LocalityViewSet(ReadAllWriteRestrictedMixin, viewsets.ModelViewSet):
    serializer_class = LocalitySerializer
    queryset = Locality.objects.all().order_by('region', 'prefecture', 'commune', 'canton', 'localite')
    filterset_fields = ('pays_id', 'region', 'prefecture', 'commune', 'canton')
    search_fields = ('localite', 'canton', 'commune', 'prefecture', 'region')
    pagination_class = None


class CommercialZoneViewSet(ReadAllWriteRestrictedMixin, viewsets.ModelViewSet):
    serializer_class = CommercialZoneSerializer
    write_permission = IsCountryScopedOrAbove
    filterset_fields = ('user_id', 'pays_id', 'scope_level')
    pagination_class = None

    def get_queryset(self):
        user = self.request.user
        qs = CommercialZone.objects.all().order_by('region')
        if user.role in GLOBAL_ROLES:
            return qs
        if user.role in IsCountryScopedOrAbove.allowed_roles():
            return qs.filter(pays_id=user.pays_id) if user.pays_id else qs.none()
        return qs.filter(user=user)


class ClientProductAccessViewSet(ReadAllWriteRestrictedMixin, viewsets.ModelViewSet):
    serializer_class = ClientProductAccessSerializer
    write_permission = IsCountryScopedOrAbove
    filterset_fields = ('user_id', 'product_id')
    pagination_class = None

    def get_queryset(self):
        user = self.request.user
        qs = ClientProductAccess.objects.all()
        if user.role in IsCountryScopedOrAbove.allowed_roles():
            return qs
        return qs.filter(user=user)
