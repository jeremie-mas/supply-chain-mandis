/// Règles par rôle, reprises telles quelles du web
/// (src/lib/roles.ts, src/lib/orderFlow.ts, src/hooks/useModuleAccess.ts, src/pages/Orders.tsx).
/// Django reste juge des droits : ces règles servent à n'afficher que les actions possibles.
library;

const roleLabels = <String, String>{
  'administrateur': 'Administrateur',
  'manager_general': 'Manager Général',
  'directeur_operations': 'Directeur des Opérations',
  'responsable_operations_pays': 'Responsable Opérations Pays',
  'responsable_regional': 'Responsable Régional',
  'responsable_ventes': 'Responsable de Vente',
  'comptable': 'Comptable',
  'responsable_logistique': 'Responsable Logistique',
  'audit_controle': 'Audit et Contrôle',
  'vendeur': 'Vendeur / Boutique',
  'point_de_vente': 'Point de vente',
  'commercial_terrain': 'Commercial Terrain',
  'boutique': 'Boutique',
  'client_grossiste': 'Client Grossiste',
  'client_direct': 'Client Direct',
};

String roleLabel(String? role) => roleLabels[role] ?? 'Utilisateur';

const globalRoles = {'administrateur', 'manager_general', 'directeur_operations', 'audit_controle'};
const fieldPartnerRoles = {'point_de_vente', 'commercial_terrain', 'boutique', 'client_grossiste'};

// Flux commande / paiement / livraison
const payBeforeDeliveryRoles = {'client_grossiste', 'point_de_vente'};
const deliverBeforePayRoles = {'commercial_terrain', 'boutique'};
const orderCreatorRoles = {...payBeforeDeliveryRoles, ...deliverBeforePayRoles};

bool isGlobal(String? r) => globalRoles.contains(r);
bool isFieldPartner(String? r) => fieldPartnerRoles.contains(r);
bool isSelfOrderer(String? r) => orderCreatorRoles.contains(r);
bool isPayBeforeDelivery(String? r) => payBeforeDeliveryRoles.contains(r);
bool isDeliverBeforePay(String? r) => deliverBeforePayRoles.contains(r);

/// Identité visuelle New World (bleu) pour les partenaires terrain, Mandi's (orange) pour les autres.
bool hasNewWorldBranding(String? r) => fieldPartnerRoles.contains(r);

// Validations (mêmes groupes que les boutons de l'écran Commandes du web)
bool canValidateDO(String? r) =>
    {'directeur_operations', 'manager_general', 'administrateur', 'responsable_regional'}.contains(r);
bool canValidateVentes(String? r) =>
    {'responsable_ventes', 'manager_general', 'administrateur', 'responsable_regional'}.contains(r);
bool canValidatePayment(String? r) => r == 'comptable';
bool canShip(String? r) => {
      'responsable_logistique',
      'responsable_operations_pays',
      'manager_general',
      'directeur_operations',
      'administrateur'
    }.contains(r);
bool canManageOrders(String? r) => {
      'administrateur',
      'manager_general',
      'directeur_operations',
      'responsable_operations_pays',
      'responsable_ventes',
      'responsable_regional'
    }.contains(r);

/// Peut créer une commande : les partenaires terrain pour eux-mêmes, les gestionnaires pour un client.
bool canCreateOrder(String? r) => isSelfOrderer(r) || canManageOrders(r);

/// Modules par défaut quand aucun réglage n'existe en base (table module_access).
const defaultRoleModules = <String, List<String>>{
  'administrateur': ['dashboard', 'orders', 'inventory', 'products', 'deliveries', 'payments', 'documents', 'subscriptions', 'shops', 'users', 'countries', 'reports', 'assistant', 'activity', 'settings'],
  'manager_general': ['dashboard', 'orders', 'inventory', 'products', 'deliveries', 'payments', 'documents', 'subscriptions', 'shops', 'users', 'countries', 'reports', 'assistant', 'activity', 'settings'],
  'directeur_operations': ['dashboard', 'orders', 'inventory', 'products', 'deliveries', 'payments', 'documents', 'subscriptions', 'shops', 'users', 'countries', 'reports', 'assistant', 'activity', 'settings'],
  'responsable_regional': ['dashboard', 'orders', 'inventory', 'deliveries', 'payments', 'documents', 'subscriptions', 'shops', 'reports', 'assistant'],
  'responsable_operations_pays': ['dashboard', 'orders', 'inventory', 'deliveries', 'payments', 'documents', 'subscriptions', 'shops', 'reports', 'assistant', 'activity'],
  'responsable_ventes': ['dashboard', 'orders', 'deliveries', 'payments', 'subscriptions', 'shops', 'reports', 'assistant'],
  'comptable': ['dashboard', 'orders', 'payments', 'reports'],
  'responsable_logistique': ['dashboard', 'inventory', 'products', 'deliveries'],
  'audit_controle': ['dashboard', 'orders', 'inventory', 'products', 'deliveries', 'payments', 'documents', 'subscriptions', 'shops', 'reports', 'activity'],
  'commercial_terrain': ['dashboard', 'orders', 'subscriptions'],
  'point_de_vente': ['dashboard', 'orders', 'inventory', 'deliveries', 'payments', 'subscriptions'],
  'boutique': ['dashboard', 'orders', 'inventory', 'deliveries', 'payments', 'subscriptions'],
  'vendeur': ['dashboard', 'products', 'subscriptions'],
  'client_grossiste': ['dashboard', 'orders', 'inventory', 'deliveries', 'payments'],
  'client_direct': ['dashboard', 'orders'],
};

/// Même ordre de priorité que le web : administrateur > dérogation utilisateur > réglage du rôle
/// > MG/DO actifs par défaut > modules par défaut du rôle.
bool hasModuleAccess({
  required String? role,
  required String module,
  required List<Map<String, dynamic>> roleRows,
  required List<Map<String, dynamic>> userRows,
}) {
  if (role == null) return false;
  if (role == 'administrateur') return true;
  for (final o in userRows) {
    if (o['column_key'] == module) return o['is_visible'] == true;
  }
  for (final a in roleRows) {
    if (a['role'] == role && a['module_key'] == module) return a['is_enabled'] == true;
  }
  if (role == 'manager_general' || role == 'directeur_operations') return true;
  return defaultRoleModules[role]?.contains(module) ?? false;
}
