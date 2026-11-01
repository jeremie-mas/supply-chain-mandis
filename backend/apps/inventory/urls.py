from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import InventoryViewSet, DecoderViewSet, StockMovementViewSet

router = DefaultRouter()
router.register(r'stocks', InventoryViewSet, basename='inventory')
router.register(r'decoders', DecoderViewSet, basename='decoder')
router.register(r'movements', StockMovementViewSet, basename='stockmovement')

urlpatterns = [
    path('', include(router.urls)),
]
