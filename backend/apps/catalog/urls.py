from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import CountryViewSet, CommercialZoneViewSet, ProductViewSet, VoucherFormulePriceViewSet

router = DefaultRouter()
router.register(r'countries', CountryViewSet, basename='country')
router.register(r'zones', CommercialZoneViewSet, basename='commercialzone')
router.register(r'products', ProductViewSet, basename='product')
router.register(r'voucher-prices', VoucherFormulePriceViewSet, basename='voucherformuleprice')

urlpatterns = [
    path('', include(router.urls)),
]
