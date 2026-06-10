-- =====================================================================
-- Produit Voucher unique : la formule (friendly/queen/king) est choisie
-- à la commande, et non plus portée par un produit dédié.
-- On ajoute donc la formule sur la ligne de commande, et l'attribution
-- automatique des vouchers à l'expédition l'utilise en priorité.
-- =====================================================================

ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS voucher_formule public.voucher_formule;

-- Réécriture du trigger d'attribution : la formule provient de la ligne de
-- commande (oi.voucher_formule) ou, à défaut, du produit (rétro-compat).
CREATE OR REPLACE FUNCTION public.allocate_vouchers_on_expedition()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  item RECORD;
  v_buyer uuid;
  allocated_count integer;
  total_allocated integer := 0;
BEGIN
  IF NEW.status = 'en_livraison' AND COALESCE(OLD.status, '') <> 'en_livraison' THEN
    v_buyer := NEW.created_by;

    FOR item IN
      SELECT COALESCE(oi.voucher_formule, p.voucher_formule) AS formule,
             SUM(oi.quantity)::int AS qty
      FROM public.order_items oi
      JOIN public.products p ON p.id = oi.product_id
      WHERE oi.order_id = NEW.id
        AND COALESCE(oi.voucher_formule, p.voucher_formule) IS NOT NULL
      GROUP BY COALESCE(oi.voucher_formule, p.voucher_formule)
    LOOP
      WITH picked AS (
        SELECT id
        FROM public.vouchers
        WHERE formule = item.formule
          AND status = 'disponible'
          AND expiration_date >= CURRENT_DATE
          AND (pays_id IS NULL OR pays_id = NEW.pays_id)
        ORDER BY expiration_date ASC, created_at ASC
        LIMIT item.qty
        FOR UPDATE SKIP LOCKED
      )
      UPDATE public.vouchers v
      SET status = 'attribue',
          assigned_to_user_id = v_buyer,
          assigned_order_id = NEW.id,
          assigned_at = now()
      FROM picked
      WHERE v.id = picked.id;

      GET DIAGNOSTICS allocated_count = ROW_COUNT;
      total_allocated := total_allocated + allocated_count;
    END LOOP;

    IF total_allocated > 0 AND v_buyer IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, title, message, link, type)
      VALUES (
        v_buyer,
        'Vouchers attribués',
        total_allocated || ' voucher(s) ont été attribués à votre commande ' || NEW.order_number || '.',
        '/dashboard/products',
        'voucher'
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
