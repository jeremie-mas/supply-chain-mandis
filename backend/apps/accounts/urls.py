from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .views import MeView, ModuleAccessViewSet, RegisterView, UserViewSet, ViewSettingViewSet

router = DefaultRouter()
router.register(r'users', UserViewSet, basename='user')
router.register(r'module-access', ModuleAccessViewSet, basename='module-access')
router.register(r'view-settings', ViewSettingViewSet, basename='view-settings')

urlpatterns = [
    path('token/', TokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('register/', RegisterView.as_view(), name='register'),
    path('me/', MeView.as_view(), name='me'),
    path('', include(router.urls)),
]
