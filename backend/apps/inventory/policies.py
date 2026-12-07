"""Policies RLS de stock, stock_movements et decoders (Supabase)."""
from apps.common.policies import ALL, VOUCHER_MANAGERS, Policy, has_role

STOCK_WRITERS = ('manager_general', 'directeur_operations', 'responsable_logistique', 'responsable_operations_pays')


class StockPolicy(Policy):
    """SELECT true · INSERT/UPDATE manager_general, directeur_operations, logistique, ROP · pas de DELETE."""

    def select(self, user):
        return ALL

    def insert(self, user):
        return ALL if has_role(user, *STOCK_WRITERS) else None

    update = insert


class StockMovementPolicy(Policy):
    """SELECT true · INSERT mêmes rôles que le stock · pas de UPDATE ni DELETE."""

    def select(self, user):
        return ALL

    def insert(self, user):
        return ALL if has_role(user, *STOCK_WRITERS) else None


class DecoderPolicy(Policy):
    """SELECT et ALL : is_voucher_manager ou responsable_logistique."""

    def select(self, user):
        return ALL if has_role(user, *VOUCHER_MANAGERS, 'responsable_logistique') else None

    insert = update = delete = select
