import type { UserRole } from '@/types/auth';

/**
 * Règles de flux commande / paiement / livraison par rôle.
 *
 * - client_grossiste, point_de_vente : commande → paiement → validation livraison
 * - commercial_terrain, boutique     : commande → validation livraison → paiement
 */

export const PAY_BEFORE_DELIVERY_ROLES: UserRole[] = [
  'client_grossiste',
  'point_de_vente',
  'commercial_terrain',
  'boutique',
];

/** Rôles autorisés à différer le paiement (bouton "Plus tard" sur la pop-up). */
export const CAN_DEFER_PAYMENT_ROLES: UserRole[] = [
  'commercial_terrain',
  'boutique',
];

/**
 * Rôles dont la commande doit être PAYÉE avant l'expédition par la logistique.
 * = paiement-avant-livraison SANS possibilité de différer (PDV, grossiste).
 * Commercial terrain et boutique en sont exclus : ils peuvent être expédiés
 * avant paiement (paiement après livraison).
 */
export const MUST_PAY_BEFORE_EXPEDITION_ROLES: UserRole[] = PAY_BEFORE_DELIVERY_ROLES
  .filter(r => !CAN_DEFER_PAYMENT_ROLES.includes(r));

/** La commande de ce rôle doit-elle être payée avant d'être expédiée ? */
export const requiresPaymentBeforeExpedition = (role: UserRole | string | undefined | null): boolean =>
  !!role && MUST_PAY_BEFORE_EXPEDITION_ROLES.includes(role as UserRole);

/** @deprecated conservé pour compatibilité — flux unifié paiement-avant-livraison. */
export const DELIVER_BEFORE_PAY_ROLES: UserRole[] = [];

export const ORDER_CREATOR_ROLES: UserRole[] = [
  ...PAY_BEFORE_DELIVERY_ROLES,
];

export type FlowOrder = {
  payment_status?: string | null;
  status?: string | null;
};

/** Le rôle peut-il enregistrer un paiement sur cette commande ? */
export function canPayOrder(role: UserRole | undefined, order: FlowOrder): { allowed: boolean; reason?: string } {
  if (!role) return { allowed: false, reason: 'Non authentifié' };
  return { allowed: true };
}

/** Le rôle peut-il confirmer / valider la livraison sur cette commande ? */
export function canConfirmDelivery(role: UserRole | undefined, order: FlowOrder): { allowed: boolean; reason?: string } {
  if (!role) return { allowed: false, reason: 'Non authentifié' };
  if (PAY_BEFORE_DELIVERY_ROLES.includes(role) && !CAN_DEFER_PAYMENT_ROLES.includes(role)) {
    if (order.payment_status !== 'paye') {
      return { allowed: false, reason: 'La commande doit être payée avant la validation de la livraison.' };
    }
  }
  return { allowed: true };
}

/** Libellé décrivant le flux applicable au rôle. */
export function flowLabelForRole(role: UserRole | undefined): string | null {
  if (!role) return null;
  if (CAN_DEFER_PAYMENT_ROLES.includes(role)) return 'Paiement requis avant livraison (paiement différé possible)';
  if (PAY_BEFORE_DELIVERY_ROLES.includes(role)) return 'Paiement requis avant validation de la livraison';
  return null;
}