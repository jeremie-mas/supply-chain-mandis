-- =====================================================================
-- Marquage automatique des décodeurs « vendu » lors d'une commande.
--
-- Le stock agrégé (en cartons) est déjà décrémenté sur le statut
-- 'validee_ventes' (fonction on_order_validated). On marque donc les
-- décodeurs unitaires « vendu » AU MÊME MOMENT, par cartons complets,
-- pour rester synchronisé : 1 carton commandé = 20 décodeurs vendus.
-- =====================================================================

-- 1. Lien décodeur → commande (traçabilité)
ALTER TABLE public.decoders
  ADD COLUMN IF NOT EXISTS assigned_order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_decoders_order ON public.decoders(assigned_order_id);

-- 2. Fonction : à la validation Ventes, vendre les décodeurs des cartons commandés
CREATE OR REPLACE FUNCTION public.sell_decoders_on_order_validated()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  item RECORD;
BEGIN
  IF NEW.status = 'validee_ventes' AND COALESCE(OLD.status, '') <> 'validee_ventes' THEN
    -- Pour chaque ligne de commande portant sur un décodeur
    FOR item IN
      SELECT oi.product_id, SUM(oi.quantity)::int AS cartons
      FROM public.order_items oi
      JOIN public.products p ON p.id = oi.product_id
      WHERE oi.order_id = NEW.id AND p.category = 'Décodeur'
      GROUP BY oi.product_id
    LOOP
      -- Choisir « cartons » cartons entièrement en stock (FIFO par numéro de carton)
      WITH chosen AS (
        SELECT carton_no
        FROM public.decoders
        WHERE product_id = item.product_id
          AND pays_id = NEW.pays_id
        GROUP BY carton_no
        HAVING bool_and(status = 'en_stock')
        ORDER BY carton_no
        LIMIT item.cartons
      )
      UPDATE public.decoders d
      SET status = 'vendu',
          assigned_order_id = NEW.id,
          assigned_at = now()
      WHERE d.product_id = item.product_id
        AND d.pays_id = NEW.pays_id
        AND d.carton_no IN (SELECT carton_no FROM chosen);
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sell_decoders_on_order_validated ON public.orders;
CREATE TRIGGER trg_sell_decoders_on_order_validated
  AFTER UPDATE OF status ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.sell_decoders_on_order_validated();

-- ---------------------------------------------------------------------
-- NOTE : pas de restauration automatique sur annulation, afin de rester
-- aligné sur le comportement du stock agrégé (qui ne se ré-incrémente pas
-- non plus). Pour ré-affecter un carton, repassez ses décodeurs en
-- 'en_stock' manuellement.
-- ---------------------------------------------------------------------
