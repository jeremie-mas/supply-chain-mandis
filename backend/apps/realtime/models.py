from django.db import models


class Change(models.Model):
    """Un changement de ligne, l'équivalent du flux `postgres_changes` de Supabase Realtime.

    Écrit après le commit de la transaction qui a modifié la ligne (comme le WAL que lit
    Supabase), lu par les navigateurs toutes les 3 secondes, puis purgé.
    """
    id = models.BigAutoField(primary_key=True)
    table = models.CharField(max_length=64)
    event = models.CharField(max_length=6)  # INSERT, UPDATE, DELETE
    row_pk = models.CharField(max_length=64)
    new = models.JSONField(default=dict)
    old = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = 'realtime_changes'
        ordering = ['id']
