from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    ClientProductAccessViewSet,
    CommercialZoneViewSet,
    DecoderRolePriceViewSet,
    LocalityViewSet,
    PaysViewSet,
    ProductViewSet,
    VoucherFormulePriceViewSet,
)

router = DefaultRouter()
router.register(r'pays', PaysViewSet, basename='pays')
router.register(r'products', ProductViewSet, basename='product')
router.register(r'voucher-prices', VoucherFormulePriceViewSet, basename='voucher-price')
router.register(r'decoder-prices', DecoderRolePriceViewSet, basename='decoder-price')
router.register(r'localities', LocalityViewSet, basename='locality')
router.register(r'zones', CommercialZoneViewSet, basename='commercial-zone')
router.register(r'client-product-access', ClientProductAccessViewSet, basename='client-product-access')

urlpatterns = [path('', include(router.urls))]
