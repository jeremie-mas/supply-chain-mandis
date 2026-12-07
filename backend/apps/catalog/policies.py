"""
Policies RLS des référentiels (Supabase) : pays, products, voucher_formule_prices,
decoder_role_prices, localities, commercial_zones, client_product_access.
"""
from django.db.models import Q

from apps.common.policies import ALL, VOUCHER_MANAGERS, Policy, has_role, role_q


def _roles_only(user, roles):
    """Action réservée à des rôles : ALL pour eux, interdite sinon."""
    return ALL if has_role(user, *roles) else None


class PaysPolicy(Policy):
    """SELECT true · INSERT/UPDATE manager_general, directeur_operations · pas de DELETE."""
    WRITERS = ('manager_general', 'directeur_operations')

    def select(self, user):
        return ALL

    def insert(self, user):
        return _roles_only(user, self.WRITERS)

    update = insert


class ProductPolicy(Policy):
    """
    SELECT true
    INSERT/UPDATE manager_general, directeur_operations, administrateur,
                  responsable_operations_pays, responsable_ventes
    DELETE        manager_general, directeur_operations
    """
    WRITERS = ('manager_general', 'directeur_operations', 'administrateur',
               'responsable_operations_pays', 'responsable_ventes')

    def select(self, user):
        return ALL

    def insert(self, user):
        return _roles_only(user, self.WRITERS)

    update = insert

    def delete(self, user):
        return _roles_only(user, ('manager_general', 'directeur_operations'))


class VoucherFormulePricePolicy(Policy):
    """SELECT true · ALL is_voucher_manager."""

    def select(self, user):
        return ALL

    def insert(self, user):
        return _roles_only(user, VOUCHER_MANAGERS)

    update = delete = insert


class DecoderRolePricePolicy(Policy):
    """SELECT authentifié · aucune policy d'écriture dans les migrations Supabase."""

    def select(self, user):
        return ALL


class LocalityPolicy(Policy):
    """SELECT true · INSERT/UPDATE/DELETE manager_general, directeur_operations, administrateur."""
    WRITERS = ('manager_general', 'directeur_operations', 'administrateur')

    def select(self, user):
        return ALL

    def insert(self, user):
        return _roles_only(user, self.WRITERS)

    update = delete = insert


class CommercialZonePolicy(Policy):
    """
    SELECT user_id = auth.uid() ou manager_general, directeur_operations, administrateur,
           responsable_operations_pays, responsable_ventes
    INSERT/UPDATE/DELETE manager_general, directeur_operations, administrateur,
           responsable_operations_pays
    """
    READERS = ('manager_general', 'directeur_operations', 'administrateur',
               'responsable_operations_pays', 'responsable_ventes')
    WRITERS = ('manager_general', 'directeur_operations', 'administrateur', 'responsable_operations_pays')

    def select(self, user):
        return Q(user_id=user.pk) | role_q(user, *self.READERS)

    def insert(self, user):
        return _roles_only(user, self.WRITERS)

    update = delete = insert


class ClientProductAccessPolicy(Policy):
    """
    ALL    « Admins manage »  manager_general, administrateur, directeur_operations
    SELECT « Ops read »       manager_general, directeur_operations, responsable_operations_pays,
                              responsable_ventes
    SELECT « Users read own » user_id = auth.uid()
    """
    ADMINS = ('manager_general', 'administrateur', 'directeur_operations')
    READERS = ADMINS + ('responsable_operations_pays', 'responsable_ventes')

    def select(self, user):
        return Q(user_id=user.pk) | role_q(user, *self.READERS)

    def insert(self, user):
        return _roles_only(user, self.ADMINS)

    update = delete = insert
