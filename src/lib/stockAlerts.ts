/**
 * Seuils d'alerte de stock — source unique.
 *
 * Cartons (décodeurs et produits comptés en cartons) :
 *   - Vigilance : <= 150 cartons
 *   - Alerte    : <= 100 cartons
 *   - Urgence   : <=  50 cartons
 * Vouchers :
 *   - Alerte    : <= 1000 unités
 * Quantité nulle = Rupture.
 */

export type StockAlertLevel = 'ok' | 'vigilance' | 'alerte' | 'urgence' | 'rupture';

export const CARTON_THRESHOLDS = { vigilance: 150, alerte: 100, urgence: 50 } as const;
export const VOUCHER_ALERT_THRESHOLD = 1000;

export interface StockAlertInfo {
  level: StockAlertLevel;
  label: string;
  /** Variante de Badge shadcn la plus proche. */
  variant: 'default' | 'secondary' | 'destructive' | 'outline';
  /** Classe utilitaire pour la couleur (badge, point, barre). */
  className: string;
  /** True dès que le niveau n'est pas « ok ». */
  isAlert: boolean;
}

/** Le produit est-il un voucher (par catégorie ou formule) ? */
export function isVoucherProduct(category?: string | null, voucherFormule?: string | null): boolean {
  if (voucherFormule) return true;
  return !!category && /voucher/i.test(category);
}

const INFO: Record<StockAlertLevel, Omit<StockAlertInfo, 'isAlert'>> = {
  ok:        { level: 'ok',        label: 'OK',        variant: 'default',     className: 'bg-emerald-500 text-white' },
  vigilance: { level: 'vigilance', label: 'Vigilance', variant: 'secondary',   className: 'bg-yellow-500 text-black' },
  alerte:    { level: 'alerte',    label: 'Alerte',    variant: 'secondary',   className: 'bg-orange-500 text-white' },
  urgence:   { level: 'urgence',   label: 'Urgence',   variant: 'destructive', className: 'bg-red-600 text-white' },
  rupture:   { level: 'rupture',   label: 'Rupture',   variant: 'destructive', className: 'bg-red-700 text-white' },
};

/**
 * Calcule le niveau d'alerte d'un produit en fonction de sa quantité et
 * soit de son seuil personnalisé (seuilMin), soit des seuils par défaut.
 */
export function getStockAlert(
  quantite: number,
  category?: string | null,
  voucherFormule?: string | null,
  seuilMin?: number | null,
): StockAlertInfo {
  let level: StockAlertLevel;

  if (quantite <= 0) {
    level = 'rupture';
  } else if (typeof seuilMin === 'number' && seuilMin > 0) {
    // Seuil personnalisé défini sur la ligne de stock
    if (quantite <= Math.max(1, Math.floor(seuilMin * 0.33))) {
      level = 'urgence';
    } else if (quantite <= seuilMin) {
      level = 'alerte';
    } else if (quantite <= Math.ceil(seuilMin * 1.25)) {
      level = 'vigilance';
    } else {
      level = 'ok';
    }
  } else if (isVoucherProduct(category, voucherFormule)) {
    level = quantite <= VOUCHER_ALERT_THRESHOLD ? 'alerte' : 'ok';
  } else if (quantite <= CARTON_THRESHOLDS.urgence) {
    level = 'urgence';
  } else if (quantite <= CARTON_THRESHOLDS.alerte) {
    level = 'alerte';
  } else if (quantite <= CARTON_THRESHOLDS.vigilance) {
    level = 'vigilance';
  } else {
    level = 'ok';
  }

  return { ...INFO[level], isAlert: level !== 'ok' };
}
