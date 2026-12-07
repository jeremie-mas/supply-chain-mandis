"""
Vues comptes. Les règles d'accès fines (reprises des policies RLS Supabase) arrivent à
l'étape A3 ; ici, les règles grossières existantes sont conservées.
"""
from django.contrib.auth import get_user_model
from rest_framework import generics, permissions, status, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import GLOBAL_ROLES, ModuleAccess, ViewSetting
from .permissions import IsAuthenticatedWithRole, IsGlobalRole, get_country_filtered_queryset
from .serializers import (
    ModuleAccessSerializer,
    UserRegisterSerializer,
    UserSerializer,
    ViewSettingSerializer,
)

User = get_user_model()


class RegisterView(generics.CreateAPIView):
    """Inscription publique — rôles administratifs bloqués par le serializer."""
    queryset = User.objects.all()
    serializer_class = UserRegisterSerializer
    permission_classes = [permissions.AllowAny]


class MeView(APIView):
    """Profil de l'utilisateur connecté."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        data = request.data.copy()
        # Un utilisateur ne change ni son rôle ni son statut lui-même
        if request.user.role not in GLOBAL_ROLES:
            data.pop('role', None)
            data.pop('is_active', None)
        serializer = UserSerializer(request.user, data=data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class UserViewSet(viewsets.ModelViewSet):
    """
    Gestion des utilisateurs.
    - Lecture : rôles globaux + rôles pays (voient leur pays)
    - Écriture : rôles globaux uniquement
    """
    serializer_class = UserSerializer

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAuthenticatedWithRole()]
        return [IsGlobalRole()]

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
