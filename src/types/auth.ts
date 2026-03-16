export type UserRole = 
  | 'manager_general'
  | 'directeur_operations'
  | 'responsable_operations_pays'
  | 'responsable_ventes'
  | 'comptable'
  | 'responsable_logistique'
  | 'vendeur'
  | 'client_grossiste'
  | 'client_direct';

export interface Pays {
  id: string;
  nom: string;
  devise: string;
  code: string;
}

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
  paysId?: string;
}

export interface RoleConfig {
  label: string;
  description: string;
  color: string;
  permissions: string[];
}

export const PAYS_LIST: Pays[] = [
  { id: 'ci', nom: 'Côte d\'Ivoire', devise: 'F CFA', code: 'CI' },
  { id: 'sn', nom: 'Sénégal', devise: 'F CFA', code: 'SN' },
  { id: 'ml', nom: 'Mali', devise: 'F CFA', code: 'ML' },
  { id: 'bf', nom: 'Burkina Faso', devise: 'F CFA', code: 'BF' },
  { id: 'tg', nom: 'Togo', devise: 'F CFA', code: 'TG' },
  { id: 'bj', nom: 'Bénin', devise: 'F CFA', code: 'BJ' },
];

export const ROLES_CONFIG: Record<UserRole, RoleConfig> = {
  manager_general: {
    label: 'Manager Général',
    description: 'Supervision globale du système - tous pays',
    color: 'bg-purple-500',
    permissions: ['all']
  },
  directeur_operations: {
    label: 'Directeur des Opérations',
    description: 'Coordination des activités opérationnelles multi-pays',
    color: 'bg-blue-600',
    permissions: ['users', 'orders', 'stock', 'payments', 'reports']
  },
  responsable_operations_pays: {
    label: 'Responsable Opérations Pays',
    description: 'Gestion des opérations pour un pays spécifique',
    color: 'bg-teal-500',
    permissions: ['orders', 'stock', 'payments', 'users_country', 'reports_country']
  },
  responsable_ventes: {
    label: 'Responsable de Vente',
    description: 'Gestion des commandes et relation client',
    color: 'bg-emerald-500',
    permissions: ['orders', 'payments', 'clients', 'delivery']
  },
  comptable: {
    label: 'Comptable',
    description: 'Gestion financière des commandes',
    color: 'bg-amber-500',
    permissions: ['payments', 'reports_financial']
  },
  responsable_logistique: {
    label: 'Responsable Logistique',
    description: 'Gestion des stocks et livraisons',
    color: 'bg-cyan-500',
    permissions: ['stock', 'delivery', 'inventory']
  },
  vendeur: {
    label: 'Vendeur / Boutique',
    description: 'Vente directe et gestion boutique',
    color: 'bg-pink-500',
    permissions: ['sales', 'stock_local', 'orders_create']
  },
  client_grossiste: {
    label: 'Client Grossiste',
    description: 'Client professionnel',
    color: 'bg-indigo-500',
    permissions: ['orders_own', 'payments_own']
  },
  client_direct: {
    label: 'Client Direct',
    description: 'Client final',
    color: 'bg-gray-500',
    permissions: []
  }
};
