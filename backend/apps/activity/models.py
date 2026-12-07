"""
Journal d'activité et notifications (public.activity_logs, notifications).
"""
import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone


class ActivityLog(models.Model):
    """
    public.activity_logs. user_id et pays_id sont de simples valeurs (pas de clé
    étrangère) : le journal reste intact si l'utilisateur est supprimé.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user_id = models.UUIDField(null=True, blank=True)
    user_name = models.TextField(null=True, blank=True)
    user_role = models.TextField(null=True, blank=True)
    action = models.TextField()   # create | update | delete | validate | cancel | status_change …
    module = models.TextField()   # orders | order_items | stock | products | payments | documents …
    entity_id = models.TextField(null=True, blank=True)
    entity_label = models.TextField(null=True, blank=True)
    pays_id = models.TextField(null=True, blank=True)
    details = models.JSONField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'activity_logs'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['-created_at'], name='idx_activity_logs_created_at'),
            models.Index(fields=['user_id'], name='idx_activity_logs_user_id'),
            models.Index(fields=['module'], name='idx_activity_logs_module'),
            models.Index(fields=['pays_id'], name='idx_activity_logs_pays_id'),
        ]

    def __str__(self):
        return f"[{self.module}] {self.action} par {self.user_name or 'Système'}"


class Notification(models.Model):
    """public.notifications."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='notifications')
    title = models.TextField()
    message = models.TextField()
    type = models.TextField(default='info')
    is_read = models.BooleanField(default=False)
    link = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'notifications'
        ordering = ['-created_at']

    def __str__(self):
        return f"Notification {self.user_id} : {self.title}"
