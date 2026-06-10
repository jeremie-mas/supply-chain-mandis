-- =====================================================================
-- Produits communs à tous les pays.
-- Les produits ne sont plus rattachés à un pays : pays_id devient nullable
-- et NULL signifie « produit global, disponible pour tous les pays ».
-- Le STOCK reste par pays (table stock.pays_id) : chaque pays conserve ses
-- propres quantités des mêmes produits.
-- =====================================================================

ALTER TABLE public.products ALTER COLUMN pays_id DROP NOT NULL;

-- (Optionnel) rendre globaux d'éventuels produits existants :
-- UPDATE public.products SET pays_id = NULL;
