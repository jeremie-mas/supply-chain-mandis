"""
Policies RLS de profiles, user_roles, module_access et view_settings (Supabase).
"""
from django.db.models import Q

from apps.common.policies import ALL, Policy, has_role, role_q


class UserPolicy(Policy):
    """
    profiles (fusionnée avec user_roles dans users) :
      SELECT « Users read own profile »   auth.uid() = user_id
      SELECT « Admins read all profiles » manager_general, directeur_operations, administrateur
      UPDATE « Users update own profile » auth.uid() = user_id
      ALL    « Admins manage profiles »   manager_general, administrateur
    Création de comptes : endpoints /auth/register/ et /auth/admin/* (étape A2).
    """

    def select(self, user):
        return Q(pk=user.pk) | role_q(user, 'manager_general', 'directeur_operations', 'administrateur')

    def update(self, user):
        return Q(pk=user.pk) | role_q(user, 'manager_general', 'administrateur')

    def delete(self, user):
        return ALL if has_role(user, 'manager_general', 'administrateur') else None


class ModuleAccessPolicy(Policy):
    """
    SELECT « Auth read module_access »   true
    ALL    « Admins manage module_access » manager_general, administrateur
    """
    ADMINS = ('manager_general', 'administrateur')

    def select(self, user):
        return ALL

    def insert(self, user):
        return ALL if has_role(user, *self.ADMINS) else None

    update = delete = insert


class ViewSettingPolicy(Policy):
    """
    SELECT « Auth read view_settings »        true
    ALL    « Admins manage view_settings »    manager_general, administrateur
    ALL    « Users manage own view_settings » user_id = auth.uid()
    """
    ADMINS = ('manager_general', 'administrateur')

    def select(self, user):
        return ALL

    def insert(self, user):
        return Q(user_id=user.pk) | role_q(user, *self.ADMINS)

    update = delete = insert


class UserRolePolicy(Policy):
    """
    user_roles (le rôle est une colonne de users) :
      SELECT « Users read own role »  auth.uid() = user_id
      SELECT « Admins read all roles » manager_general, administrateur, directeur_operations,
                                       responsable_regional, responsable_operations_pays, responsable_ventes
      UPDATE « Admins update roles »   manager_general, administrateur
    (INSERT et DELETE : un rôle existe tant que le compte existe ; création par /auth/admin/*.)
    """
    READERS = ('manager_general', 'administrateur', 'directeur_operations', 'responsable_regional',
               'responsable_operations_pays', 'responsable_ventes')

    def select(self, user):
        return Q(pk=user.pk) | role_q(user, *self.READERS)

    def update(self, user):
        return ALL if has_role(user, 'manager_general', 'administrateur') else None
