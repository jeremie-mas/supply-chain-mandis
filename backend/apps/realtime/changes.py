"""Journal des changements de lignes pour le temps réel (remplace Supabase Realtime).

Supabase diffuse chaque INSERT, UPDATE et DELETE des tables publiées (`postgres_changes`), en
filtrant par les règles RLS de l'abonné. Ici :
  - chaque sauvegarde ou suppression d'un modèle exposé par l'API PostgREST ajoute une ligne
    dans `realtime_changes`, après le commit (une transaction annulée ne publie rien) ;
  - `GET /realtime/v1/changes?since=<id>&tables=a,b` renvoie les changements suivants, limités
    aux lignes que l'utilisateur peut lire (DELETE : seule la clé, comme Supabase) ;
    La visibilité est vérifiée au moment de la lecture : un INSERT ou UPDATE d'une ligne déjà
    supprimée n'est plus transmis (seul son DELETE l'est), puisqu'on ne peut plus la contrôler ;
  - le client du front (`src/lib/backend.ts`) interroge ce point d'accès toutes les 3 secondes.

`QuerySet.update()` et `bulk_create()` ne déclenchent pas les signaux : les écritures en masse
qui doivent être diffusées appellent `publish()` elles-mêmes (notifications, mouvements de stock).
"""
from datetime import timedelta

from django.db import transaction
from django.db.models.signals import post_delete, post_save
from django.utils import timezone

RETENTION = timedelta(minutes=15)

_tables_by_model = None


def tables_for(model):
    """Tables PostgREST adossées à un modèle (users → profiles et user_roles)."""
    global _tables_by_model
    if _tables_by_model is None:
        from apps.common.postgrest import TABLES
        _tables_by_model = {}
        for table in TABLES.values():
            _tables_by_model.setdefault(table.model, []).append(table)
    return _tables_by_model.get(model, [])


def snapshot(table, instance):
    from apps.common.postgrest import Column, Renderer
    return Renderer(None).render(table, [instance], [Column('*', '*')])[0]


def key(table, instance):
    columns = table.column_map()
    pk_attr = table.model._meta.pk.attname
    for col, attr in columns.items():
        if attr == pk_attr and col != 'user_id':
            return {col: str(instance.pk)}
    return {'id': str(instance.pk)}


def publish(instances, event):
    """Ajoute les changements au journal, au commit de la transaction en cours."""
    from .models import Change

    rows = []
    for instance in instances:
        for table in tables_for(type(instance)):
            pk = key(table, instance)
            rows.append(Change(
                table=table.name, event=event, row_pk=str(instance.pk),
                new={} if event == 'DELETE' else snapshot(table, instance),
                old={} if event == 'INSERT' else pk,
            ))
    if rows:
        transaction.on_commit(lambda: Change.objects.bulk_create(rows))


def purge():
    from .models import Change
    Change.objects.filter(created_at__lt=timezone.now() - RETENTION).delete()


def _saved(sender, instance, created, raw=False, **kwargs):
    if not raw:
        publish([instance], 'INSERT' if created else 'UPDATE')


def _deleted(sender, instance, **kwargs):
    publish([instance], 'DELETE')


def connect():
    from apps.common.postgrest import TABLES
    for model in {t.model for t in TABLES.values()}:
        post_save.connect(_saved, sender=model, dispatch_uid=f'realtime-save-{model._meta.label}')
        post_delete.connect(_deleted, sender=model, dispatch_uid=f'realtime-delete-{model._meta.label}')
