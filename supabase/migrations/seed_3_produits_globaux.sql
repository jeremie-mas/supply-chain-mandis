-- =====================================================================
-- Catalogue : 3 produits globaux (communs à tous les pays, pays_id = NULL).
-- À exécuter APRÈS la migration 20260608150000_products_global.sql.
-- Idempotent : ON CONFLICT (reference) met à jour le produit en global.
-- =====================================================================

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
  SET name      = EXCLUDED.name,
      category  = EXCLUDED.category,
      sous_type = EXCLUDED.sous_type,
      unite     = EXCLUDED.unite,
      colisage  = EXCLUDED.colisage,
      pays_id   = NULL,                 -- bascule en produit global
      is_active = true,
      updated_at = now();
