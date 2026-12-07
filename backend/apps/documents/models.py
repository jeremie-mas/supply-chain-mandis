"""
Documents partagés (public.documents). Le fichier lui-même est référencé par `file_path`
(chemin dans le stockage) ; l'upload et le téléchargement seront traités à l'étape A6.
"""
import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone


class Document(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.TextField()
    file_path = models.TextField()
    file_size = models.IntegerField(default=0)
    mime_type = models.TextField(null=True, blank=True)
    category = models.TextField(default='general')
    pays_id = models.TextField(null=True, blank=True)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='documents',
        db_column='uploaded_by',
    )
    uploaded_by_name = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'documents'
        ordering = ['-created_at']

    def __str__(self):
        return self.name
