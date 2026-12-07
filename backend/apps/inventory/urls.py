from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import DecoderViewSet, StockMovementViewSet, StockViewSet

router = DefaultRouter()
router.register(r'stock', StockViewSet, basename='stock')
router.register(r'movements', StockMovementViewSet, basename='stock-movement')
router.register(r'decoders', DecoderViewSet, basename='decoder')

urlpatterns = [path('', include(router.urls))]
