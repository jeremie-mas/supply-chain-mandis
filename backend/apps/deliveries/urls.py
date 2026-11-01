from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import ExpeditionViewSet, DeliveryViewSet, DeliveryIssueViewSet

router = DefaultRouter()
router.register(r'expeditions', ExpeditionViewSet, basename='expedition')
router.register(r'deliveries', DeliveryViewSet, basename='delivery')
router.register(r'issues', DeliveryIssueViewSet, basename='delivery-issue')

urlpatterns = [
    path('', include(router.urls)),
]
