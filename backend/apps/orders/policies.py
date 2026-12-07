"""Policies RLS de orders, order_items et vouchers (Supabase)."""
from django.db.models import Q

from apps.common.policies import ALL, VOUCHER_MANAGERS, Policy, has_role, own_country_q, role_q

from .models import Order

# Statuts où les lignes d'une commande peuvent encore être supprimées
EDITABLE_STATUSES = ('en_attente', 'validee_do', 'validee_ventes', 'en_preparation')


class OrderPolicy(Policy):
    """
    SELECT « Orders read scoped »   created_by = auth.uid()
                                    ou administrateur, manager_general, directeur_operations,
                                       audit_controle, responsable_regional, responsable_ventes, comptable
                                    ou (responsable_operations_pays | responsable_logistique) ET pays = son pays
    INSERT « Orders insert own »    created_by = auth.uid()
    UPDATE « Orders update scoped » comme SELECT, sans audit_controle
    Pas de DELETE (annulation = changement de statut).
    """
    READ_ALL = ('administrateur', 'manager_general', 'directeur_operations', 'audit_controle',
                'responsable_regional', 'responsable_ventes', 'comptable')
    WRITE_ALL = ('manager_general', 'directeur_operations', 'responsable_ventes',
                 'responsable_regional', 'comptable', 'administrateur')
    COUNTRY = ('responsable_operations_pays', 'responsable_logistique')

    def _scoped(self, user, all_roles):
        q = Q(created_by=user.pk) | role_q(user, *all_roles)
        if has_role(user, *self.COUNTRY):
            q |= own_country_q(user)
        return q

    def select(self, user):
        return self._scoped(user, self.READ_ALL)

    def insert(self, user):
        return Q(created_by=user.pk)

    def update(self, user):
        return self._scoped(user, self.WRITE_ALL)


class OrderItemPolicy(Policy):
    """
    SELECT : la commande est visible (EXISTS sur orders, elle-même soumise à RLS)
    INSERT/UPDATE : commande créée par l'utilisateur, ou rôle manager_general, directeur_operations,
                    responsable_ventes, responsable_regional, administrateur, responsable_operations_pays
    DELETE : idem, et commande au statut en_attente, validee_do, validee_ventes ou en_preparation
    """
    MANAGERS = ('manager_general', 'directeur_operations', 'responsable_ventes',
                'responsable_regional', 'administrateur', 'responsable_operations_pays')

    def _orders(self, user, extra=Q()):
        visible = OrderPolicy().select(user)
        managed = Q(created_by=user.pk) | role_q(user, *self.MANAGERS)
        return Order.objects.filter(visible & managed & extra).values('pk')

    def select(self, user):
        return Q(order__in=Order.objects.filter(OrderPolicy().select(user)).values('pk'))

    def insert(self, user):
        return Q(order__in=self._orders(user))

    update = insert

    def delete(self, user):
        return Q(order__in=self._orders(user, Q(status__in=EDITABLE_STATUSES)))


class VoucherPolicy(Policy):
    """ALL « Voucher managers full access » is_voucher_manager · SELECT « Buyers read own » assigned_to_user_id = auth.uid()."""

    def select(self, user):
        return Q(assigned_to_user_id=user.pk) | role_q(user, *VOUCHER_MANAGERS)

    def insert(self, user):
        return ALL if has_role(user, *VOUCHER_MANAGERS) else None

    update = delete = insert
