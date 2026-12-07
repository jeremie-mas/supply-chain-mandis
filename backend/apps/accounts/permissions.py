"""
Permissions personnalisées Django REST Framework pour Supply Chain Mandis.

Hiérarchie des rôles :
  GLOBAL  : administrateur, manager_general, directeur_operations, audit_controle
            → accès complet, tous les pays
  PAYS    : responsable_operations_pays, responsable_regional,
            responsable_ventes, comptable, responsable_logistique, vendeur
            → accès limité à leur pays (pays_id)
  CLIENT  : commercial_terrain, boutique, point_de_vente,
            client_grossiste, client_direct
            → accès à leurs propres données uniquement
"""
from rest_framework import permissions
from .models import GLOBAL_ROLES

# Rôles qui voient toutes les données de leur pays (pas d'autres pays)
COUNTRY_SCOPED_ROLES = {
    'responsable_operations_pays',
    'responsable_regional',
    'responsable_ventes',
    'comptable',
    'responsable_logistique',
    'vendeur',
}

# Rôles qui ne voient que leurs propres données
CLIENT_SCOPED_ROLES = {
    'commercial_terrain',
    'boutique',
    'point_de_vente',
    'client_grossiste',
    'client_direct',
}


class IsGlobalRole(permissions.BasePermission):
    """Autorise uniquement les rôles à portée globale (multi-pays)."""
    message = "Accès réservé aux rôles de supervision globale."

    def has_permission(self, request, view):
        return bool(
            request.user and
            request.user.is_authenticated and
            request.user.role in GLOBAL_ROLES
        )


class IsCountryScopedOrAbove(permissions.BasePermission):
    """Autorise les rôles pays + rôles globaux. Bloque les clients purs."""
    message = "Accès réservé aux gestionnaires pays ou aux superviseurs globaux."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return request.user.role in self.allowed_roles()

    @staticmethod
    def allowed_roles():
        return GLOBAL_ROLES | COUNTRY_SCOPED_ROLES


class IsAuthenticatedWithRole(permissions.BasePermission):
    """Tout utilisateur authentifié peut accéder, mais le queryset sera filtré par rôle."""
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated)


class IsOwnerOrAdmin(permissions.BasePermission):
    """Sur les objets : seul le propriétaire ou un rôle global peut modifier."""
    message = "Vous ne pouvez modifier que vos propres données."

    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            return True
        if request.user.role in GLOBAL_ROLES:
            return True
        # Vérifier si l'objet a un champ user/created_by
        owner_id = getattr(obj, 'user_id', None) or getattr(obj, 'created_by', None)
        return owner_id == request.user.id


def get_country_filtered_queryset(queryset, user, pays_field='pays_id'):
    """
    Filtre un queryset selon le rôle de l'utilisateur :
      - Global    → pas de filtre
      - Pays      → filtre sur pays_id == user.pays_id
      - Client    → filtre sur user == request.user (géré dans les vues)
    """
    if user.role in GLOBAL_ROLES:
        return queryset
    if user.role in COUNTRY_SCOPED_ROLES:
        if user.pays_id:
            return queryset.filter(**{pays_field: user.pays_id})
        return queryset.none()
    # Client scoped : le queryset user-filtré est géré dans chaque ViewSet
    return queryset
