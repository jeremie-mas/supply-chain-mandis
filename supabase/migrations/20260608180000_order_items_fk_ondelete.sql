-- =====================================================================
-- Permettre la suppression d'un produit sans bloquer sur order_items.
-- order_items.product_name conserve le libellé du produit (dénormalisé),
-- donc on peut supprimer le produit et garder l'historique de commande :
-- product_id passe simplement à NULL (ON DELETE SET NULL).
-- =====================================================================

-- product_id doit être nullable pour accepter SET NULL
ALTER TABLE public.order_items ALTER COLUMN product_id DROP NOT NULL;

-- Remplacer la contrainte de clé étrangère par un ON DELETE SET NULL
ALTER TABLE public.order_items DROP CONSTRAINT IF EXISTS order_items_product_id_fkey;
ALTER TABLE public.order_items
  ADD CONSTRAINT order_items_product_id_fkey
  FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE SET NULL;
