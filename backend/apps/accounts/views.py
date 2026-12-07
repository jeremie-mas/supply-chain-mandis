"""
Comptes : profil de l'utilisateur connecté, utilisateurs, module_access, view_settings.
Règles d'accès : accounts/policies.py (traduction des policies RLS Supabase).
"""
from django.contrib.auth import get_user_model
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.policies import PolicyViewSet

from .auth_views import USER_ADMIN_ROLES
from .models import ModuleAccess, ViewSetting
from .policies import ModuleAccessPolicy, UserPolicy, UserRolePolicy, ViewSettingPolicy
from .serializers import ModuleAccessSerializer, UserRoleSerializer, UserSerializer, ViewSettingSerializer

User = get_user_model()

# Champs qu'un utilisateur ne modifie pas lui-même : rôle, statut, pays (qui détermine les
# données qu'il voit) et email (identifiant de connexion). Supabase l'autorisait sur
# profiles ; c'est fermé ici volontairement.
SELF_PROTECTED_FIELDS = ('role', 'is_active', 'pays_id', 'email')


class MeView(APIView):
    """Profil de l'utilisateur connecté (get_user_profile + get_user_role)."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        data = request.data.copy()
        if request.user.role not in USER_ADMIN_ROLES:
            for field in SELF_PROTECTED_FIELDS:
                data.pop(field, None)
        serializer = UserSerializer(request.user, data=data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class UserViewSet(PolicyViewSet):
    """
    Utilisateurs (profiles). Création par /auth/register/ ou /auth/admin/* uniquement.
    La suppression désactive le compte.
    """
    policy = UserPolicy()
    serializer_class = UserSerializer
    queryset = User.objects.all().order_by('-created_at')
    http_method_names = ['get', 'patch', 'put', 'delete', 'head', 'options']
    filterset_fields = ('role', 'pays_id', 'is_active')
    search_fields = ('email', 'first_name', 'last_name', 'phone')

    def perform_update(self, serializer):
        # Un utilisateur qui modifie sa propre fiche ne touche pas aux champs protégés
        if serializer.instance.pk == self.request.user.pk and self.request.user.role not in USER_ADMIN_ROLES:
            for field in ('role', 'is_active', 'pays', 'email'):
                serializer.validated_data.pop(field, None)
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        if not self.policy.row_matches(self.request.user, 'delete', instance):
            return super().perform_destroy(instance)  # lève PermissionDenied
        instance.is_active = False
        instance.save(update_fields=['is_active', 'updated_at'])


class ModuleAccessViewSet(PolicyViewSet):
    policy = ModuleAccessPolicy()
    serializer_class = ModuleAccessSerializer
    queryset = ModuleAccess.objects.all().order_by('role', 'module_key')
    filterset_fields = ('role', 'module_key')
    pagination_class = None


class ViewSettingViewSet(PolicyViewSet):
    policy = ViewSettingPolicy()
    serializer_class = ViewSettingSerializer
    queryset = ViewSetting.objects.all().order_by('role', 'module_key', 'column_key')
    filterset_fields = ('role', 'module_key', 'user_id')
    pagination_class = None


class UserRoleViewSet(PolicyViewSet):
    """user_roles de Supabase (lecture et changement de rôle) ; utilisé par l'API /rest/v1."""
    policy = UserRolePolicy()
    serializer_class = UserRoleSerializer
    queryset = User.objects.all()
    http_method_names = ['get', 'patch', 'head', 'options']
