-- =====================================================================
-- RESET DU CATALOGUE — repartir d'EXACTEMENT 3 produits globaux.
--   STB-B29H (Décodeur), KIT-PARABOLE (Kit Parabole), VOUCHER (Voucher).
-- Mêmes références pour tous les pays (produits globaux, pays_id = NULL).
--
-- ⚠️ DESTRUCTIF : supprime les lignes de commande (order_items) et les
--    accès produits rattachés aux ANCIENS produits. Réservé à une base de
--    test. À exécuter APRÈS « supabase migration up » (pays_id nullable).
-- =====================================================================

BEGIN;

-- 1) S'assurer que les 3 produits canoniques existent (en global)
INSERT INTO public.products
  (name, reference, category, sous_type, description, prix_achat, prix_vente, unite, colisage, pays_id, is_active)
VALUES
  ('Décodeur STB', 'STB-B29H', 'Décodeur', 'STB',
   'Décodeur New World TV (modèle B29H)', 0, 0, 'carton', '20 décodeurs / carton', NULL, true),
  ('Kit Parabole', 'KIT-PARABOLE', 'Kit Parabole', NULL,
   'Kit parabole complet', 0, 0, 'pièce', NULL, NULL, true),
  ('Voucher', 'VOUCHER', 'Voucher', NULL,
   'Voucher / code promotionnel', 0, 0, 'pièce', NULL, NULL, true)
ON CONFLICT (reference) DO UPDATE
  SET name = EXCLUDED.name, category = EXCLUDED.category, sous_type = EXCLUDED.sous_type,
      unite = EXCLUDED.unite, colisage = EXCLUDED.colisage,
      pays_id = NULL, is_active = true, updated_at = now();

-- 2) Détacher / supprimer les données rattachées aux ANCIENS produits
--    (tout ce qui n'est pas l'un des 3 produits conservés)
DELETE FROM public.order_items
 WHERE product_id NOT IN (
   SELECT id FROM public.products WHERE reference IN ('STB-B29H','KIT-PARABOLE','VOUCHER')
 );

DELETE FROM public.client_product_access
 WHERE product_id NOT IN (
   SELECT id FROM public.products WHERE reference IN ('STB-B29H','KIT-PARABOLE','VOUCHER')
 );

-- 3) Supprimer les anciens produits
--    (le stock est supprimé en cascade ; les décodeurs voient leur product_id mis à NULL)
DELETE FROM public.products
 WHERE reference NOT IN ('STB-B29H','KIT-PARABOLE','VOUCHER');

-- 4) Le produit Voucher est générique (la formule est choisie à la commande)
UPDATE public.products SET voucher_formule = NULL, updated_at = now()
 WHERE reference = 'VOUCHER';

COMMIT;

-- Vérification : doit renvoyer 3 lignes
-- SELECT reference, name, is_active FROM public.products ORDER BY reference;
