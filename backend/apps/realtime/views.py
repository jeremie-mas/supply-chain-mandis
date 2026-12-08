import random

from django.db.models import Max
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.postgrest import TABLES, Renderer

from . import changes
from .models import Change

BATCH = 500


class ChangesView(APIView):
    """GET /realtime/v1/changes?since=<id>&tables=orders,stock

    Sans `since` : renvoie seulement le curseur courant (on s'abonne à partir de maintenant).
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        names = [n for n in (request.query_params.get('tables') or '').split(',') if n in TABLES]
        since = request.query_params.get('since')
        if not since or not since.isdigit():
            cursor = Change.objects.aggregate(m=Max('id'))['m'] or 0
            return Response({'cursor': cursor, 'events': [], 'more': False})

        # borne lue d'abord : un changement écrit pendant la requête sera lu au tour suivant
        top = Change.objects.aggregate(m=Max('id'))['m'] or 0
        batch = list(Change.objects.filter(id__gt=int(since), id__lte=top, table__in=names)[:BATCH + 1])
        more = len(batch) > BATCH
        batch = batch[:BATCH]
        cursor = batch[-1].id if more else max(top, int(since))

        renderer = Renderer(request)
        visible = {}
        for name in {c.table for c in batch if c.event != 'DELETE'}:
            pks = [c.row_pk for c in batch if c.table == name and c.event != 'DELETE']
            visible[name] = {str(pk) for pk in renderer.scoped(TABLES[name]).filter(pk__in=pks)
                             .values_list('pk', flat=True)}

        events = [{
            'id': c.id,
            'table': c.table,
            'eventType': c.event,
            'commit_timestamp': c.created_at.isoformat(),
            'new': c.new,
            'old': c.old,
        } for c in batch if c.event == 'DELETE' or c.row_pk in visible.get(c.table, ())]

        if random.random() < 0.02:
            changes.purge()
        return Response({'cursor': cursor, 'events': events, 'more': more})
