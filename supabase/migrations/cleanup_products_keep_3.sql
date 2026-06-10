-- =====================================================================
-- Ne conserver que les 3 produits du catalogue :
--   STB-B29H (Décodeur), KIT-PARABOLE (Kit Parabole), VOUCHER (Voucher).
-- À exécuter APRÈS seed_3_produits_globaux.sql.
--
-- Les produits déjà référencés par une commande ne peuvent pas être
-- supprimés (clé étrangère order_items) : on les désactive à la place.
-- Les autres sont supprimés définitivement.
-- =====================================================================

-- 1) Désactiver les produits hors-catalogue déjà liés à une commande
UPDATE public.products
   SET is_active = false, updated_at = now()
 WHERE reference NOT IN ('STB-B29H','KIT-PARABOLE','VOUCHER')
   AND id IN (SELECT DISTINCT product_id FROM public.order_items);

-- 2) Supprimer les produits hors-catalogue non référencés
DELETE FROM public.products
 WHERE reference NOT IN ('STB-B29H','KIT-PARABOLE','VOUCHER')
   AND id NOT IN (SELECT DISTINCT product_id FROM public.order_items);

-- 3) S'assurer que le produit Voucher est générique (formule choisie à la commande)
UPDATE public.products
   SET voucher_formule = NULL, updated_at = now()
 WHERE reference = 'VOUCHER';
