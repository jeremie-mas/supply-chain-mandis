from rest_framework import viewsets
from .models import Country, CommercialZone, Product, VoucherFormulePrice
from .serializers import CountrySerializer, CommercialZoneSerializer, ProductSerializer, VoucherFormulePriceSerializer
from apps.accounts.permissions import (
    IsAuthenticatedWithRole,
    IsCountryScopedOrAbove,
    IsGlobalRole,
    get_country_filtered_queryset,
    GLOBAL_ROLES,
    COUNTRY_SCOPED_ROLES,
)


class CountryViewSet(viewsets.ModelViewSet):
    """
    Pays : lecture pour tous les rôles authentifiés.
    Écriture (create/update/delete) : rôles globaux uniquement.
    """
    serializer_class = CountrySerializer

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAuthenticatedWithRole()]
        return [IsGlobalRole()]

    def get_queryset(self):
        return Country.objects.filter(is_active=True).order_by('name')


class CommercialZoneViewSet(viewsets.ModelViewSet):
    """
    Zones commerciales : filtrées par pays selon le rôle.
    """
    serializer_class = CommercialZoneSerializer

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAuthenticatedWithRole()]
        return [IsCountryScopedOrAbove()]

    def get_queryset(self):
        user = self.request.user
        qs = CommercialZone.objects.all().order_by('region')
        if user.role in GLOBAL_ROLES:
            return qs
        if user.pays_id:
            return qs.filter(pays_id=user.pays_id)
        return qs.none()


class ProductViewSet(viewsets.ModelViewSet):
    """
    Produits : lecture pour tous, écriture pour rôles pays ou supérieurs.
    """
    serializer_class = ProductSerializer

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAuthenticatedWithRole()]
        return [IsCountryScopedOrAbove()]

    def get_queryset(self):
        return Product.objects.filter(is_active=True).order_by('reference')


class VoucherFormulePriceViewSet(viewsets.ModelViewSet):
    """
    Grilles tarifaires vouchers : lecture pour tous, écriture globaux uniquement.
    """
    serializer_class = VoucherFormulePriceSerializer

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAuthenticatedWithRole()]
        return [IsGlobalRole()]

    def get_queryset(self):
        user = self.request.user
        qs = VoucherFormulePrice.objects.all()
        if user.role in GLOBAL_ROLES:
            return qs
        if user.pays_id:
            return qs.filter(pays_id=user.pays_id)
        return qs
