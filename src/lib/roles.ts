import type { UserRole } from '@/types/auth';

/**
 * Source unique des groupes de rôles métier.
 *
 * Ces groupes étaient auparavant redéfinis (sous des noms variés : NW_ROLES,
 * FIELD_ROLES, SELF_ORDERER_ROLES, GLOBAL_ROLES, CLIENT_ROLES) et en tableaux
 * inline dans une douzaine de fichiers, parfois avec des valeurs divergentes.
 * Tout doit désormais importer depuis ici.
 *
 * NB : les groupes liés au flux paiement / livraison (PAY_BEFORE_DELIVERY_ROLES,
 * CAN_DEFER_PAYMENT_ROLES, ...) restent définis dans `@/lib/orderFlow` car ils
 * relèvent d'une logique métier distincte.
 */

/**
 * Rôles à portée globale : supervision multi-pays, accès total aux modules,
 * pas de pays obligatoire. (Anciennement GLOBAL_ROLES dans UsersAdmin et les
 * tableaux inline d'AuthContext / useModuleAccess / AppSidebar / Documents.)
 */
export const GLOBAL_ROLES: UserRole[] = [
  'administrateur',
  'manager_general',
  'directeur_operations',
];

/**
 * Rôles « partenaires terrain » (ex-« New World ») qui passent eux-mêmes leurs
 * commandes. Équivaut aux anciens NW_ROLES / FIELD_ROLES et aux tableaux inline
 * `isSelfOrderer` de Dashboard / Deliveries / Payments. N'inclut PAS client_direct.
 */
export const FIELD_PARTNER_ROLES: UserRole[] = [
  'point_de_vente',
  'commercial_terrain',
  'boutique',
  'client_grossiste',
];

/**
 * Rôles « client » : les partenaires terrain + le client final direct.
 * (Anciennement CLIENT_ROLES dans UsersAdmin et SELF_ORDERER_ROLES dans Inventory.)
 */
export const CLIENT_ROLES: UserRole[] = [
  ...FIELD_PARTNER_ROLES,
  'client_direct',
];

/** Le rôle a-t-il une portée globale (supervision / accès total) ? */
export const isGlobalRole = (role: UserRole | undefined | null): boolean =>
  !!role && GLOBAL_ROLES.includes(role);

/** Le rôle est-il un partenaire terrain passant ses propres commandes ? */
export const isFieldPartnerRole = (role: UserRole | undefined | null): boolean =>
  !!role && FIELD_PARTNER_ROLES.includes(role);

/** Le rôle est-il un rôle client (partenaire terrain ou client final) ? */
export const isClientRole = (role: UserRole | undefined | null): boolean =>
  !!role && CLIENT_ROLES.includes(role);

/**
 * Rôles « gestionnaires de vouchers » : le responsable des ventes est le seul
 * gestionnaire opérationnel des vouchers (création, import, attribution).
 * Les rôles globaux (administrateur, manager_general, directeur_operations)
 * y ont accès via leur bypass global `isGlobalRole`.
 * Doit refléter la fonction SQL `is_voucher_manager`.
 */
export const VOUCHER_MANAGER_ROLES: UserRole[] = [
  'responsable_ventes',
];

/** Le rôle peut-il gérer (lister/enregistrer) les vouchers en base ? */
export const isVoucherManager = (role: UserRole | undefined | null): boolean =>
  !!role && (VOUCHER_MANAGER_ROLES.includes(role) || GLOBAL_ROLES.includes(role));

/**
 * Rôles qui affichent l'identité visuelle « New World » (logo bleu, barre,
 * carte partenaire). C'est purement cosmétique : on N'inclut PAS ces rôles dans
 * la logique métier des partenaires terrain (commandes, stock, flux paiement).
 * = partenaires terrain + responsable régional.
 */
export const NEW_WORLD_BRAND_ROLES: UserRole[] = [
  ...FIELD_PARTNER_ROLES,
  'responsable_regional',
];

/** Le rôle doit-il afficher l'identité visuelle New World ? */
export const hasNewWorldBranding = (role: UserRole | undefined | null): boolean =>
  !!role && NEW_WORLD_BRAND_ROLES.includes(role);
