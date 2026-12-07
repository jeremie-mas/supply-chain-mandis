"""Policies RLS de subscriptions (Supabase)."""
from django.db.models import Q

from apps.common.policies import ALL, Policy, has_role, own_country_q, role_q

FIELD_ROLES = ('point_de_vente', 'boutique', 'commercial_terrain', 'vendeur')


class SubscriptionPolicy(Policy):
    """
    SELECT « Creators read own »        created_by = auth.uid()
    SELECT « Validators read all »      manager_general, directeur_operations, responsable_ventes,
                                        administrateur, responsable_regional
    SELECT « Country ops read country » responsable_operations_pays ET pays = son pays
    INSERT « Field roles create »       created_by = auth.uid() ET rôle terrain (PDV, boutique,
                                        commercial terrain, vendeur)
    UPDATE « Validators update »        manager_general, directeur_operations, responsable_ventes, administrateur
    Pas de DELETE.
    """
    VALIDATORS = ('manager_general', 'directeur_operations', 'responsable_ventes', 'administrateur')

    def select(self, user):
        q = Q(created_by=user.pk) | role_q(user, *self.VALIDATORS, 'responsable_regional')
        if has_role(user, 'responsable_operations_pays'):
            q |= own_country_q(user)
        return q

    def insert(self, user):
        return Q(created_by=user.pk) if has_role(user, *FIELD_ROLES) else None

    def update(self, user):
        return ALL if has_role(user, *self.VALIDATORS) else None
