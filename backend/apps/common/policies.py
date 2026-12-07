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

Source : policies obtenues en rejouant toutes les migrations de supabase/migrations
(table → policies, commentées dans chaque policies.py).
"""
from django.db import transaction
from django.db.models import Q
from rest_framework import viewsets
from rest_framework.exceptions import PermissionDenied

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
