from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView

from .auth_views import (
    AdminCreateUserView,
    AdminInviteUserView,
    AdminUpdateUserView,
    ChangePasswordView,
    LoginView,
    LogoutView,
    PasswordResetConfirmView,
    PasswordResetRequestView,
    RegisterView,
)
from .views import MeView, ModuleAccessViewSet, UserViewSet, ViewSettingViewSet

router = DefaultRouter()
router.register(r'users', UserViewSet, basename='user')
router.register(r'module-access', ModuleAccessViewSet, basename='module-access')
router.register(r'view-settings', ViewSettingViewSet, basename='view-settings')

urlpatterns = [
    # Session
    path('token/', LoginView.as_view(), name='token_obtain_pair'),
    path('token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('logout/', LogoutView.as_view(), name='logout'),
    path('register/', RegisterView.as_view(), name='register'),
    # Profil et mot de passe
    path('me/', MeView.as_view(), name='me'),
    path('me/password/', ChangePasswordView.as_view(), name='change_password'),
    path('password/reset/', PasswordResetRequestView.as_view(), name='password_reset'),
    path('password/reset/confirm/', PasswordResetConfirmView.as_view(), name='password_reset_confirm'),
    # Administration des comptes (équivalents des edge functions admin-*)
    path('admin/create-user/', AdminCreateUserView.as_view(), name='admin_create_user'),
    path('admin/invite-user/', AdminInviteUserView.as_view(), name='admin_invite_user'),
    path('admin/update-user/', AdminUpdateUserView.as_view(), name='admin_update_user'),
    path('', include(router.urls)),
]
