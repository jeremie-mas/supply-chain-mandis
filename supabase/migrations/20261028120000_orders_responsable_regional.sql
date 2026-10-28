-- Droits du responsable régional sur les commandes
--
-- Le front lui donne la validation et la modification des commandes
-- (isDO, isRespVentes, canManageOrders dans Orders.tsx), mais il manquait aux
-- policies d'écriture de orders et order_items : ses actions échouaient.
--
-- "Orders read scoped" est aussi repris tel qu'il existe en base : il avait été
-- modifié à la main (ajout de audit_controle et responsable_regional) sans
-- migration correspondante.
--
-- Les définitions reprennent l'état réel de la base au 2026-10-28, avec
-- responsable_regional en plus dans les policies d'écriture.

-- ============ ORDERS ============
DROP POLICY IF EXISTS "Orders read scoped" ON public.orders;
CREATE POLICY "Orders read scoped" ON public.orders FOR SELECT TO authenticated
USING (
  created_by = auth.uid()
  OR has_role(auth.uid(), 'administrateur'::app_role)
  OR has_role(auth.uid(), 'manager_general'::app_role)
  OR has_role(auth.uid(), 'directeur_operations'::app_role)
  OR has_role(auth.uid(), 'audit_controle'::app_role)
  OR has_role(auth.uid(), 'responsable_regional'::app_role)
  OR has_role(auth.uid(), 'responsable_ventes'::app_role)
  OR has_role(auth.uid(), 'comptable'::app_role)
  OR ((has_role(auth.uid(), 'responsable_operations_pays'::app_role)
       OR has_role(auth.uid(), 'responsable_logistique'::app_role))
      AND pays_id = (SELECT pays_id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1))
);

DROP POLICY IF EXISTS "Orders update scoped" ON public.orders;
CREATE POLICY "Orders update scoped" ON public.orders FOR UPDATE TO authenticated
USING (
  created_by = auth.uid()
  OR has_role(auth.uid(), 'manager_general'::app_role)
  OR has_role(auth.uid(), 'directeur_operations'::app_role)
  OR has_role(auth.uid(), 'responsable_ventes'::app_role)
  OR has_role(auth.uid(), 'responsable_regional'::app_role)
  OR has_role(auth.uid(), 'comptable'::app_role)
  OR has_role(auth.uid(), 'administrateur'::app_role)
  OR ((has_role(auth.uid(), 'responsable_operations_pays'::app_role)
       OR has_role(auth.uid(), 'responsable_logistique'::app_role))
      AND pays_id = (SELECT pays_id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1))
);

-- ============ ORDER ITEMS ============
DROP POLICY IF EXISTS "Order items insert via order" ON public.order_items;
CREATE POLICY "Order items insert via order" ON public.order_items FOR INSERT TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.orders o
  WHERE o.id = order_id
    AND (o.created_by = auth.uid()
         OR has_role(auth.uid(), 'manager_general'::app_role)
         OR has_role(auth.uid(), 'directeur_operations'::app_role)
         OR has_role(auth.uid(), 'responsable_ventes'::app_role)
         OR has_role(auth.uid(), 'responsable_regional'::app_role)
         OR has_role(auth.uid(), 'administrateur'::app_role)
         OR has_role(auth.uid(), 'responsable_operations_pays'::app_role))
));

DROP POLICY IF EXISTS "Order items update via order" ON public.order_items;
CREATE POLICY "Order items update via order" ON public.order_items FOR UPDATE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.orders o
  WHERE o.id = order_id
    AND (o.created_by = auth.uid()
         OR has_role(auth.uid(), 'manager_general'::app_role)
         OR has_role(auth.uid(), 'directeur_operations'::app_role)
         OR has_role(auth.uid(), 'responsable_ventes'::app_role)
         OR has_role(auth.uid(), 'responsable_regional'::app_role)
         OR has_role(auth.uid(), 'administrateur'::app_role)
         OR has_role(auth.uid(), 'responsable_operations_pays'::app_role))
));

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
         OR has_role(auth.uid(), 'responsable_regional'::app_role)
         OR has_role(auth.uid(), 'administrateur'::app_role)
         OR has_role(auth.uid(), 'responsable_operations_pays'::app_role))
));
