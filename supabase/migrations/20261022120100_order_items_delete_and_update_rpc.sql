-- Modification de commande sûre
--
-- 1. order_items n'avait aucune policy DELETE : sous RLS, la suppression des
--    anciennes lignes renvoyait 0 ligne sans erreur, puis l'insertion
--    dupliquait les articles.
-- 2. La modification (en-tête + remplacement des lignes) se faisait en
--    plusieurs requêtes : un échec entre DELETE et INSERT laissait la commande
--    vide. La RPC update_order_with_items fait tout dans une seule transaction.

-- ============ POLICY DELETE ============
-- Mêmes rôles que l'insertion / mise à jour, et uniquement tant que la
-- commande est encore modifiable (avant expédition).
DROP POLICY IF EXISTS "Order items delete via order" ON public.order_items;
CREATE POLICY "Order items delete via order" ON public.order_items FOR DELETE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.orders o
  WHERE o.id = order_id
    AND o.status IN ('en_attente', 'validee_do', 'validee_ventes', 'en_preparation')
    AND (o.created_by = auth.uid()
         OR has_role(auth.uid(), 'manager_general'::app_role)
         OR has_role(auth.uid(), 'directeur_operations'::app_role)
         OR has_role(auth.uid(), 'responsable_ventes'::app_role)
         OR has_role(auth.uid(), 'administrateur'::app_role)
         OR has_role(auth.uid(), 'responsable_operations_pays'::app_role))
));

-- ============ RPC ATOMIQUE ============
-- SECURITY INVOKER : les policies RLS de l'appelant s'appliquent à chaque
-- opération. Toute erreur annule l'ensemble (transaction unique).
--
-- _order : { client, client_type, notes, locality_region, locality_prefecture,
--            locality_commune, locality_canton, locality_name }
--          Les clés locality_* absentes conservent la valeur actuelle.
-- _items : [{ product_id, product_name, quantity, unit_price, voucher_formule }]
CREATE OR REPLACE FUNCTION public.update_order_with_items(
  _order_id uuid,
  _order jsonb,
  _items jsonb
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  _status text;
  _existing int;
  _deleted int;
  _updated int;
  _total numeric;
BEGIN
  IF _items IS NULL OR jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) = 0 THEN
    RAISE EXCEPTION 'La commande doit contenir au moins un article.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(_items) i
    WHERE COALESCE((i->>'quantity')::int, 0) <= 0
       OR COALESCE((i->>'unit_price')::numeric, -1) < 0
  ) THEN
    RAISE EXCEPTION 'Quantité ou prix unitaire invalide.';
  END IF;

  -- Verrouille la commande pour éviter deux modifications concurrentes.
  SELECT status INTO _status FROM public.orders WHERE id = _order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Commande introuvable ou non autorisée.';
  END IF;
  IF _status NOT IN ('en_attente', 'validee_do', 'validee_ventes', 'en_preparation') THEN
    RAISE EXCEPTION 'Cette commande ne peut plus être modifiée (statut : %).', _status;
  END IF;

  SELECT COALESCE(SUM((i->>'quantity')::int * (i->>'unit_price')::numeric), 0)
    INTO _total
  FROM jsonb_array_elements(_items) i;

  UPDATE public.orders SET
    client              = COALESCE(_order->>'client', client),
    client_type         = COALESCE(_order->>'client_type', client_type),
    notes               = NULLIF(btrim(_order->>'notes'), ''),
    locality_region     = CASE WHEN _order ? 'locality_region'     THEN NULLIF(_order->>'locality_region', '')     ELSE locality_region END,
    locality_prefecture = CASE WHEN _order ? 'locality_prefecture' THEN NULLIF(_order->>'locality_prefecture', '') ELSE locality_prefecture END,
    locality_commune    = CASE WHEN _order ? 'locality_commune'    THEN NULLIF(_order->>'locality_commune', '')    ELSE locality_commune END,
    locality_canton     = CASE WHEN _order ? 'locality_canton'     THEN NULLIF(_order->>'locality_canton', '')     ELSE locality_canton END,
    locality_name       = CASE WHEN _order ? 'locality_name'       THEN NULLIF(_order->>'locality_name', '')       ELSE locality_name END,
    total               = _total,
    updated_at          = now()
  WHERE id = _order_id;
  GET DIAGNOSTICS _updated = ROW_COUNT;
  IF _updated = 0 THEN
    RAISE EXCEPTION 'Vous n''êtes pas autorisé à modifier cette commande.';
  END IF;

  -- RLS filtre silencieusement : on vérifie que toutes les lignes ont bien
  -- été supprimées, sinon on annule tout plutôt que de dupliquer.
  SELECT count(*) INTO _existing FROM public.order_items WHERE order_id = _order_id;
  DELETE FROM public.order_items WHERE order_id = _order_id;
  GET DIAGNOSTICS _deleted = ROW_COUNT;
  IF _deleted <> _existing THEN
    RAISE EXCEPTION 'Vous n''êtes pas autorisé à modifier les articles de cette commande.';
  END IF;

  INSERT INTO public.order_items (order_id, product_id, product_name, quantity, unit_price, voucher_formule)
  SELECT
    _order_id,
    NULLIF(i->>'product_id', '')::uuid,
    i->>'product_name',
    (i->>'quantity')::int,
    (i->>'unit_price')::numeric,
    NULLIF(i->>'voucher_formule', '')::public.voucher_formule
  FROM jsonb_array_elements(_items) i;

  RETURN _total;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.update_order_with_items(uuid, jsonb, jsonb) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_order_with_items(uuid, jsonb, jsonb) TO authenticated;
