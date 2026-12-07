"""
Vues comptes. Les règles d'accès fines (reprises des policies RLS Supabase) arrivent à
l'étape A3 ; ici, les règles grossières existantes sont conservées.
"""
from django.contrib.auth import get_user_model
from rest_framework import permissions, status, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from .auth_views import USER_ADMIN_ROLES, IsUserAdmin
from .models import ModuleAccess, ViewSetting
from .permissions import IsAuthenticatedWithRole, IsGlobalRole, get_country_filtered_queryset
from .serializers import ModuleAccessSerializer, UserSerializer, ViewSettingSerializer

User = get_user_model()


class MeView(APIView):
    """Profil de l'utilisateur connecté."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        data = request.data.copy()
        # Un utilisateur ne change lui-même ni son rôle, ni son statut, ni son pays (qui
        # détermine les données qu'il voit), ni son email (identifiant de connexion).
        if request.user.role not in USER_ADMIN_ROLES:
            for field in ('role', 'is_active', 'pays_id', 'email'):
                data.pop(field, None)
        serializer = UserSerializer(request.user, data=data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class UserViewSet(viewsets.ModelViewSet):
    """
    Gestion des utilisateurs.
    - Lecture : rôles globaux + rôles pays (voient leur pays)
    - Écriture : administrateur, manager général, directeur des opérations
    """
    serializer_class = UserSerializer

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAuthenticatedWithRole()]
        return [IsUserAdmin()]

    def get_queryset(self):
        qs = User.objects.all().order_by('-created_at')
        return get_country_filtered_queryset(qs, self.request.user, pays_field='pays_id')

    def perform_destroy(self, instance):
        """Soft-delete : désactiver plutôt que supprimer."""
        instance.is_active = False
        instance.save(update_fields=['is_active', 'updated_at'])


class ModuleAccessViewSet(viewsets.ModelViewSet):
    """module_access : lecture pour tous, écriture rôles globaux."""
    serializer_class = ModuleAccessSerializer
    queryset = ModuleAccess.objects.all().order_by('role', 'module_key')
    filterset_fields = ('role', 'module_key')
    pagination_class = None

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAuthenticatedWithRole()]
        return [IsGlobalRole()]


class ViewSettingViewSet(viewsets.ModelViewSet):
    """view_settings : lecture pour tous, écriture rôles globaux."""
    serializer_class = ViewSettingSerializer
    queryset = ViewSetting.objects.all().order_by('role', 'module_key', 'column_key')
    filterset_fields = ('role', 'module_key', 'user_id')
    pagination_class = None

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAuthenticatedWithRole()]
        return [IsGlobalRole()]
