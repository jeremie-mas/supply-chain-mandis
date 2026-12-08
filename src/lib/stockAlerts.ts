/**
 * Seuils d'alerte de stock — source unique.
 *
 * Priorité :
 *   1. Seuil personnalisé (seuilMin) défini sur la ligne de stock → utilisé en priorité
 *      pour TOUS les types de produits (Décodeur, Kit Parabole, Voucher, autres).
 *   2. Si aucun seuil personnalisé, seuils par défaut selon la catégorie :
 *      - Décodeur     : Vigilance ≤ 150 cartons / Alerte ≤ 100 / Urgence ≤ 50
 *      - Kit Parabole : Vigilance ≤  50 unités   / Alerte ≤  20 / Urgence ≤ 10
 *      - Voucher      : Alerte ≤ 1 000 unités (pas de vigilance/urgence distincte)
 *      - Autres       : Vigilance ≤  50 unités   / Alerte ≤  20 / Urgence ≤ 10
 *   Quantité nulle = Rupture (quel que soit le type).
 */

export type StockAlertLevel = 'ok' | 'vigilance' | 'alerte' | 'urgence' | 'rupture';

/** Seuils par défaut pour les décodeurs (unité = carton). */
export const DECODEUR_THRESHOLDS = { vigilance: 150, alerte: 100, urgence: 50 } as const;

/** Seuils par défaut pour les kits parabole (unité = kit). */
export const KIT_PARABOLE_THRESHOLDS = { vigilance: 50, alerte: 20, urgence: 10 } as const;

/** Seuils par défaut pour tout autre produit physique. */
export const DEFAULT_THRESHOLDS = { vigilance: 50, alerte: 20, urgence: 10 } as const;

/** Seuil d'alerte par défaut pour les vouchers. */
export const VOUCHER_ALERT_THRESHOLD = 1000;

/** @deprecated Alias conservé pour compatibilité — préférer DECODEUR_THRESHOLDS. */
export const CARTON_THRESHOLDS = DECODEUR_THRESHOLDS;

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

/** Le produit est-il un décodeur ? */
export function isDecodeurProduct(category?: string | null): boolean {
  return !!category && /d[eé]codeur/i.test(category);
}

/** Le produit est-il un kit parabole ? */
export function isKitParaboleProduct(category?: string | null): boolean {
  return !!category && /kit\s*parabole/i.test(category);
}

const INFO: Record<StockAlertLevel, Omit<StockAlertInfo, 'isAlert'>> = {
  ok:        { level: 'ok',        label: 'OK',        variant: 'default',     className: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-50 dark:bg-emerald-500/15 dark:text-emerald-400' },
  vigilance: { level: 'vigilance', label: 'Vigilance', variant: 'secondary',   className: 'bg-yellow-50 text-yellow-700 hover:bg-yellow-50 dark:bg-yellow-500/15 dark:text-yellow-400' },
  alerte:    { level: 'alerte',    label: 'Alerte',    variant: 'secondary',   className: 'bg-orange-50 text-orange-700 hover:bg-orange-50 dark:bg-orange-500/15 dark:text-orange-400' },
  urgence:   { level: 'urgence',   label: 'Urgence',   variant: 'destructive', className: 'bg-red-50 text-red-600 hover:bg-red-50 dark:bg-red-500/15 dark:text-red-400' },
  rupture:   { level: 'rupture',   label: 'Rupture',   variant: 'destructive', className: 'bg-red-100 text-red-700 hover:bg-red-100 dark:bg-red-500/25 dark:text-red-300' },
};

/**
 * Calcule le niveau d'alerte d'un produit en fonction de sa quantité.
 *
 * Ordre de priorité :
 *   1. Rupture si quantité ≤ 0
 *   2. Seuil personnalisé (seuilMin > 0) — valable pour TOUS les types de produits
 *   3. Seuil par défaut Voucher (≤ 1 000 → alerte)
 *   4. Seuils par défaut selon catégorie (Décodeur / Kit Parabole / autres)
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
    // ── Seuil personnalisé défini sur la ligne de stock (tous types de produits) ──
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
    // ── Vouchers : seuil par défaut global ──
    level = quantite <= VOUCHER_ALERT_THRESHOLD ? 'alerte' : 'ok';

  } else {
    // ── Produits physiques : seuils par défaut selon catégorie ──
    const thresholds = isDecodeurProduct(category)
      ? DECODEUR_THRESHOLDS
      : isKitParaboleProduct(category)
        ? KIT_PARABOLE_THRESHOLDS
        : DEFAULT_THRESHOLDS;

    if (quantite <= thresholds.urgence) {
      level = 'urgence';
    } else if (quantite <= thresholds.alerte) {
      level = 'alerte';
    } else if (quantite <= thresholds.vigilance) {
      level = 'vigilance';
    } else {
      level = 'ok';
    }
  }

  return { ...INFO[level], isAlert: level !== 'ok' };
}
