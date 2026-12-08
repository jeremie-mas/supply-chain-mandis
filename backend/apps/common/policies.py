"""
Équivalent Django des policies RLS de Supabase.

Chaque table a une `Policy` qui donne, pour un utilisateur, un filtre `Q` par action :
  select  → lignes visibles                          (RLS « FOR SELECT … USING »)
  insert  → lignes que l'utilisateur peut créer       (« FOR INSERT … WITH CHECK »)
  update  → lignes modifiables, avant ET après        (« FOR UPDATE … USING », qui sert aussi de
            modification, comme PostgreSQL quand        WITH CHECK quand celui-ci est absent)
            la policy n'a pas de WITH CHECK
  delete  → lignes supprimables                      (« FOR DELETE … USING »)
Une action renvoyant `None` est interdite (aucune policy Supabase ne l'autorise).

`PolicyViewSet` applique ces règles comme PostgreSQL : les lignes non visibles n'existent
pas (404), et une écriture dont le résultat sort du périmètre autorisé est annulée (403).

Source : policies obtenues en rejouant toutes les migrations Supabase (dossier supabase/migrations,
retiré du dépôt le 2026-12-08, consultable dans l'historique git), commentées dans chaque policies.py.
"""
from django.db import transaction
from django.db.models import Q
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import MethodNotAllowed, PermissionDenied, ValidationError
from rest_framework.response import Response

# USING (true). Pas Q() : un Q vide combiné par OU est ignoré par Django (Q(a) | Q() == Q(a)).
ALL = Q(pk__isnull=False)
NONE = Q(pk__in=[])       # aucune ligne

# Groupe de la fonction SQL is_voucher_manager()
VOUCHER_MANAGERS = {
    'administrateur', 'manager_general', 'directeur_operations',
    'responsable_operations_pays', 'responsable_ventes',
}


def has_role(user, *roles):
    """has_role(auth.uid(), …) — un seul rôle par utilisateur côté Django."""
    return bool(user and user.is_authenticated and user.role in roles)


def role_q(user, *roles):
    """Condition ne dépendant que du rôle : toutes les lignes ou aucune."""
    return ALL if has_role(user, *roles) else NONE


def own_country_q(user, field='pays_id'):
    """pays_id = (SELECT pays_id FROM profiles WHERE user_id = auth.uid())."""
    return Q(**{field: user.pays_id}) if user.pays_id else NONE


class Policy:
    """Policies RLS d'une table. Surcharger les méthodes nécessaires."""

    def select(self, user):
        return None

    def insert(self, user):
        return None

    def update(self, user):
        return None

    def update_check(self, user):
        """WITH CHECK d'une policy UPDATE ; par défaut identique à USING."""
        return self.update(user)

    def delete(self, user):
        return None

    # -- évaluation

    def scope(self, user, action, queryset):
        condition = getattr(self, action)(user)
        if condition is None:
            return queryset.none()
        return queryset.filter(condition)

    def allows(self, user, action):
        return getattr(self, action)(user) is not None

    def row_matches(self, user, action, instance):
        condition = getattr(self, action)(user)
        if condition is None:
            return False
        return type(instance).objects.filter(pk=instance.pk).filter(condition).exists()


class PolicyViewSet(viewsets.ModelViewSet):
    """ModelViewSet soumis à une `Policy`, avec la sémantique de RLS."""
    policy: Policy = None
    rls_denied_message = 'Action non autorisée par les règles d\'accès (RLS).'

    def base_queryset(self):
        return self.queryset.all()

    def get_queryset(self):
        return self.policy.scope(self.request.user, 'select', self.base_queryset())

    def create_overrides(self):
        """Valeurs imposées à la création (ex. created_by = utilisateur connecté)."""
        return {}

    def perform_create(self, serializer):
        user = self.request.user
        if not self.policy.allows(user, 'insert'):
            raise PermissionDenied(self.rls_denied_message)
        with transaction.atomic():
            instance = serializer.save(**self.create_overrides())
            if not self.policy.row_matches(user, 'insert', instance):
                raise PermissionDenied(self.rls_denied_message)

    def perform_update(self, serializer):
        user = self.request.user
        if not self.policy.row_matches(user, 'update', serializer.instance):
            raise PermissionDenied(self.rls_denied_message)
        with transaction.atomic():
            instance = serializer.save()
            if not self.policy.row_matches(user, 'update_check', instance):
                raise PermissionDenied(self.rls_denied_message)

    def perform_destroy(self, instance):
        if not self.policy.row_matches(self.request.user, 'delete', instance):
            raise PermissionDenied(self.rls_denied_message)
        instance.delete()

    # -- Opérations groupées, comme PostgREST (toutes ou aucune, dans une transaction)

    # Colonnes de `upsert(rows, { onConflict })` ; vide = pas d'upsert pour cette table
    upsert_conflict_fields: tuple = ()

    def _rows(self, data):
        rows = data if isinstance(data, list) else data.get('rows') if isinstance(data, dict) else None
        if not isinstance(rows, list) or not all(isinstance(r, dict) for r in rows):
            raise ValidationError({'rows': 'Une liste de lignes est attendue.'})
        return rows

    def create(self, request, *args, **kwargs):
        """POST d'une ligne, ou d'une liste de lignes : `insert([...])`."""
        if not isinstance(request.data, list):
            return super().create(request, *args, **kwargs)
        with transaction.atomic():
            created = []
            for row in self._rows(request.data):
                serializer = self.get_serializer(data=row)
                serializer.is_valid(raise_exception=True)
                self.perform_create(serializer)
                created.append(serializer.data)
        return Response(created, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['post'])
    def upsert(self, request):
        """`upsert(rows, { onConflict })` : met à jour la ligne existante (mêmes colonnes de conflit)
        avec les colonnes envoyées, sinon la crée."""
        if not self.upsert_conflict_fields:
            raise MethodNotAllowed('POST')
        model = self.queryset.model
        results = []
        with transaction.atomic():
            for row in self._rows(request.data):
                lookup = {}
                for field in self.upsert_conflict_fields:
                    if field not in row:
                        raise ValidationError({field: 'Colonne de conflit manquante.'})
                    lookup[field] = row[field]
                existing = model.objects.filter(**lookup).first()
                if existing is None:
                    serializer = self.get_serializer(data=row)
                    serializer.is_valid(raise_exception=True)
                    self.perform_create(serializer)
                else:
                    # ON CONFLICT DO UPDATE : la ligne existante doit être modifiable
                    serializer = self.get_serializer(existing, data=row, partial=True)
                    serializer.is_valid(raise_exception=True)
                    self.perform_update(serializer)
                results.append(serializer.data)
        return Response(results)

    def _ids(self, request):
        ids = request.data.get('ids') if isinstance(request.data, dict) else None
        if ids is None and request.query_params.get('ids'):
            ids = request.query_params['ids'].split(',')
        if not isinstance(ids, list):
            raise ValidationError({'ids': "Une liste d'identifiants est attendue."})
        return ids

    @action(detail=False, methods=['patch'], url_path='bulk')
    def bulk_update(self, request):
        """PATCH {ids, values} = `update(values).in('id', ids)` : lignes non modifiables ignorées (RLS)."""
        values = request.data.get('values')
        if not isinstance(values, dict) or not values:
            raise ValidationError({'values': 'Des valeurs à modifier sont attendues.'})
        user = self.request.user
        updated = []
        with transaction.atomic():
            rows = self.policy.scope(user, 'update', self.get_queryset().filter(pk__in=self._ids(request)))
            for instance in rows:
                serializer = self.get_serializer(instance, data=values, partial=True)
                serializer.is_valid(raise_exception=True)
                self.perform_update(serializer)
                updated.append(serializer.data)
        return Response(updated)

    @bulk_update.mapping.delete
    def bulk_delete(self, request):
        """DELETE ?ids=a,b = `delete().in('id', ids)` : lignes non supprimables ignorées (RLS)."""
        with transaction.atomic():
            rows = self.policy.scope(
                self.request.user, 'delete', self.get_queryset().filter(pk__in=self._ids(request)),
            )
            count = len(rows)
            for instance in rows:
                self.perform_destroy(instance)
        return Response({'deleted': count})
