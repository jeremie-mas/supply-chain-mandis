"""
Journal d'activité et notifications. Règles d'accès : activity/policies.py (RLS Supabase).
"""
from rest_framework import mixins
from rest_framework.viewsets import GenericViewSet

from apps.common.policies import PolicyViewSet

from .models import ActivityLog, Notification
from .policies import ActivityLogPolicy, NotificationPolicy
from .serializers import ActivityLogSerializer, NotificationSerializer


class ActivityLogViewSet(PolicyViewSet):
    """
    Lecture selon RLS. La création remplace la fonction log_activity() : tout utilisateur
    connecté peut journaliser, et l'auteur (id, nom, rôle) est toujours l'utilisateur
    connecté. Le journal ne se modifie ni ne se supprime.
    """
    policy = ActivityLogPolicy()
    serializer_class = ActivityLogSerializer
    queryset = ActivityLog.objects.all().order_by('-created_at')
    http_method_names = ['get', 'post', 'head', 'options']
    filterset_fields = ('module', 'action', 'pays_id', 'user_id', 'entity_id')

    def create_overrides(self):
        user = self.request.user
        return {'user_id': user.pk, 'user_name': user.full_name, 'user_role': user.role}


class NotificationViewSet(PolicyViewSet):
    """Ses propres notifications : lecture et mise à jour (marquer comme lue)."""
    policy = NotificationPolicy()
    serializer_class = NotificationSerializer
    queryset = Notification.objects.all().order_by('-created_at')
    http_method_names = ['get', 'patch', 'head', 'options']
    filterset_fields = ('is_read', 'type')
