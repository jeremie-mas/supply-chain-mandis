-- =====================================================================
-- Validations DO et Responsable Ventes rendues OPTIONNELLES.
-- Le responsable logistique peut expédier directement une commande :
--   - PDV / Grossiste : seulement APRÈS paiement
--   - Commercial / Boutique : AVANT paiement (paiement après livraison)
--
-- Conséquence : les effets de bord qui se déclenchaient à la validation
-- Ventes (décrément du stock, vente des décodeurs) sont recalés sur
-- l'EXPÉDITION (status = 'en_livraison'), comme l'attribution des vouchers,
-- afin de rester corrects même sans validation préalable.
-- =====================================================================

-- 1) Rôle du créateur de la commande (pour appliquer la règle de paiement)
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS created_by_role text;

UPDATE public.orders o
   SET created_by_role = ur.role::text
  FROM public.user_roles ur
 WHERE ur.user_id = o.created_by
   AND o.created_by_role IS NULL;

-- 2) Décrément du stock à l'EXPÉDITION (au lieu de la validation Ventes)
CREATE OR REPLACE FUNCTION public.on_order_expedited()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'en_livraison' AND COALESCE(OLD.status, '') <> 'en_livraison' THEN
    INSERT INTO public.stock_movements (product_id, type, quantite, unite, raison, user_name, pays_id)
    SELECT oi.product_id, 'sortie', oi.quantity, COALESCE(p.unite, 'unité'),
           'Commande expédiée ' || NEW.order_number, 'Système', NEW.pays_id
    FROM public.order_items oi JOIN public.products p ON p.id = oi.product_id
    WHERE oi.order_id = NEW.id AND oi.product_id IS NOT NULL;

    UPDATE public.stock s
    SET quantite = GREATEST(0, s.quantite - oi.quantity), updated_at = now()
    FROM public.order_items oi
    WHERE oi.order_id = NEW.id AND s.product_id = oi.product_id AND s.pays_id = NEW.pays_id;
  END IF;
  RETURN NEW;
END;
$$;

-- L'ancien trigger décrémentait sur 'validee_ventes' : on le retire au profit de l'expédition
DROP TRIGGER IF EXISTS trg_on_order_validated ON public.orders;
DROP TRIGGER IF EXISTS trg_on_order_expedited ON public.orders;
CREATE TRIGGER trg_on_order_expedited
  AFTER UPDATE OF status ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.on_order_expedited();

-- 3) Vente des décodeurs à l'EXPÉDITION (au lieu de la validation Ventes)
CREATE OR REPLACE FUNCTION public.sell_decoders_on_order_validated()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  item RECORD;
BEGIN
  IF NEW.status = 'en_livraison' AND COALESCE(OLD.status, '') <> 'en_livraison' THEN
    FOR item IN
      SELECT oi.product_id, SUM(oi.quantity)::int AS cartons
      FROM public.order_items oi
      JOIN public.products p ON p.id = oi.product_id
      WHERE oi.order_id = NEW.id AND p.category = 'Décodeur'
      GROUP BY oi.product_id
    LOOP
      WITH chosen AS (
        SELECT carton_no
        FROM public.decoders
        WHERE product_id = item.product_id AND pays_id = NEW.pays_id
        GROUP BY carton_no
        HAVING bool_and(status = 'en_stock')
        ORDER BY carton_no
        LIMIT item.cartons
      )
      UPDATE public.decoders d
      SET status = 'vendu', assigned_order_id = NEW.id, assigned_at = now()
      WHERE d.product_id = item.product_id
        AND d.pays_id = NEW.pays_id
        AND d.carton_no IN (SELECT carton_no FROM chosen);
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;
-- (le trigger trg_sell_decoders_on_order_validated existant reste valable :
--  il appelle cette fonction AFTER UPDATE OF status)
