"""Policies RLS de documents (Supabase). Les fichiers (storage.objects) sont traités à l'étape A6."""
from apps.common.policies import ALL, Policy, has_role


class DocumentPolicy(Policy):
    """
    SELECT true
    INSERT manager_general, directeur_operations, responsable_operations_pays,
           responsable_logistique, responsable_ventes, comptable
    DELETE manager_general, directeur_operations
    Pas de UPDATE.
    """
    UPLOADERS = ('manager_general', 'directeur_operations', 'responsable_operations_pays',
                 'responsable_logistique', 'responsable_ventes', 'comptable')

    def select(self, user):
        return ALL

    def insert(self, user):
        return ALL if has_role(user, *self.UPLOADERS) else None

    def delete(self, user):
        return ALL if has_role(user, 'manager_general', 'directeur_operations') else None
