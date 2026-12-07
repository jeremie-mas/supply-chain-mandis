"""Policies RLS de activity_logs et notifications (Supabase)."""
from django.db.models import Q

from apps.common.policies import ALL, NONE, Policy, has_role


class ActivityLogPolicy(Policy):
    """
    SELECT « Admins read all activity »            manager_general, directeur_operations
    SELECT « Country ops read own country activity » responsable_operations_pays ET pays_id = son pays
    Écriture uniquement via la fonction log_activity (SECURITY DEFINER), ouverte à tout
    utilisateur connecté : voir ActivityLogViewSet.perform_create.
    """

    def select(self, user):
        if has_role(user, 'manager_general', 'directeur_operations'):
            return ALL
        if has_role(user, 'responsable_operations_pays') and user.pays_id:
            return Q(pays_id=user.pays_id)
        return NONE

    def insert(self, user):
        return ALL  # log_activity()


class NotificationPolicy(Policy):
    """SELECT/UPDATE : ses propres notifications. Créées uniquement par le système (triggers)."""

    def select(self, user):
        return Q(user_id=user.pk)

    update = select
