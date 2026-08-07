from rest_framework import generics, status, viewsets, mixins
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework import permissions
from rest_framework_simplejwt.views import TokenObtainPairView
from django.contrib.auth import get_user_model

from .serializers import UserSerializer, UserRegisterSerializer
from .permissions import (
    IsGlobalRole,
    IsAuthenticatedWithRole,
    get_country_filtered_queryset,
    GLOBAL_ROLES,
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
        serializer = UserSerializer(request.user)
        return Response(serializer.data)

    def patch(self, request):
        # Les utilisateurs ne peuvent pas changer leur rôle eux-mêmes
        data = request.data.copy()
        if 'role' in data and request.user.role not in GLOBAL_ROLES:
            data.pop('role')
        serializer = UserSerializer(request.user, data=data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class UserViewSet(viewsets.ModelViewSet):
    """
    Gestion des utilisateurs.
    - Lecture : rôles globaux + rôles pays (voient leur pays)
    - Écriture (create/update/delete) : rôles globaux uniquement
    """
    serializer_class = UserSerializer

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAuthenticatedWithRole()]
        return [IsGlobalRole()]

    def get_queryset(self):
        user = self.request.user
        qs = User.objects.all().order_by('-date_joined')
        return get_country_filtered_queryset(qs, user, pays_field='pays_id')

    def perform_destroy(self, instance):
        """Soft-delete : désactiver plutôt que supprimer."""
        instance.is_active = False
        instance.save(update_fields=['is_active'])
