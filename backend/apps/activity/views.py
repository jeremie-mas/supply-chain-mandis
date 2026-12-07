from rest_framework import viewsets, mixins, permissions
from rest_framework.viewsets import GenericViewSet
from .models import ActivityLog, Notification
from .serializers import ActivityLogSerializer, NotificationSerializer
from apps.accounts.permissions import IsAuthenticatedWithRole, IsGlobalRole


class ActivityLogViewSet(
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.ListModelMixin,
    GenericViewSet,
):
    """
    Logs d'activité : lecture + création uniquement.
    PUT, PATCH et DELETE sont intentionnellement désactivés
    pour préserver l'intégrité de l'audit.

    - Création : tout utilisateur authentifié peut créer un log.
    - Lecture complète (tous les logs) : rôles globaux uniquement.
    - Lecture filtrée (ses propres logs) : les autres rôles.
    """
    serializer_class = ActivityLogSerializer
    filterset_fields = ('module', 'action', 'pays_id', 'user_id', 'entity_id')
    permission_classes = [IsAuthenticatedWithRole]

    def get_queryset(self):
        user = self.request.user
        from apps.accounts.models import GLOBAL_ROLES
        qs = ActivityLog.objects.all().order_by('-created_at')
        if user.role in GLOBAL_ROLES:
            return qs
        # Les autres rôles ne voient que leurs propres logs
        return qs.filter(user_id=user.id)

    def perform_create(self, serializer):
        """Associer automatiquement l'utilisateur connecté au log créé."""
        user = self.request.user
        serializer.save(
            user_id=user.id,
            user_name=user.full_name,
            user_role=user.role,
            pays_id=serializer.validated_data.get('pays_id') or user.pays_id,
        )


class NotificationViewSet(viewsets.ModelViewSet):
    """
    Notifications utilisateur.
    Chaque utilisateur ne voit que ses propres notifications.
    """
    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticatedWithRole]

    def get_queryset(self):
        return Notification.objects.filter(
            user=self.request.user
        ).order_by('-created_at')
