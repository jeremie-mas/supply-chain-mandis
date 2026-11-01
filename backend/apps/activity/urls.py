from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import ActivityLogViewSet, NotificationViewSet

router = DefaultRouter()
router.register(r'logs', ActivityLogViewSet, basename='activitylog')
router.register(r'notifications', NotificationViewSet, basename='notification')

urlpatterns = [
    path('', include(router.urls)),
]
