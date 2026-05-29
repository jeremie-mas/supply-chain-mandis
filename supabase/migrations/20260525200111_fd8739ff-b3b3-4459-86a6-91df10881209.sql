
-- ============ ORDERS ============
DROP POLICY IF EXISTS "Auth read orders" ON public.orders;
DROP POLICY IF EXISTS "Auth create orders" ON public.orders;
DROP POLICY IF EXISTS "Auth update orders" ON public.orders;

CREATE POLICY "Orders read scoped" ON public.orders FOR SELECT TO authenticated
USING (
  created_by = auth.uid()
  OR has_role(auth.uid(), 'manager_general'::app_role)
  OR has_role(auth.uid(), 'directeur_operations'::app_role)
  OR has_role(auth.uid(), 'responsable_ventes'::app_role)
  OR has_role(auth.uid(), 'comptable'::app_role)
  OR has_role(auth.uid(), 'administrateur'::app_role)
  OR ((has_role(auth.uid(), 'responsable_operations_pays'::app_role)
       OR has_role(auth.uid(), 'responsable_logistique'::app_role))
      AND pays_id = (SELECT pays_id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1))
);

CREATE POLICY "Orders insert own" ON public.orders FOR INSERT TO authenticated
WITH CHECK (created_by = auth.uid());

CREATE POLICY "Orders update scoped" ON public.orders FOR UPDATE TO authenticated
USING (
  created_by = auth.uid()
  OR has_role(auth.uid(), 'manager_general'::app_role)
  OR has_role(auth.uid(), 'directeur_operations'::app_role)
  OR has_role(auth.uid(), 'responsable_ventes'::app_role)
  OR has_role(auth.uid(), 'comptable'::app_role)
  OR has_role(auth.uid(), 'administrateur'::app_role)
  OR ((has_role(auth.uid(), 'responsable_operations_pays'::app_role)
       OR has_role(auth.uid(), 'responsable_logistique'::app_role))
      AND pays_id = (SELECT pays_id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1))
);

-- ============ ORDER ITEMS ============
DROP POLICY IF EXISTS "Auth read order_items" ON public.order_items;
DROP POLICY IF EXISTS "Auth create order_items" ON public.order_items;
DROP POLICY IF EXISTS "Auth update order_items" ON public.order_items;

CREATE POLICY "Order items read via order" ON public.order_items FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id));

CREATE POLICY "Order items insert via order" ON public.order_items FOR INSERT TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.orders o
  WHERE o.id = order_id
    AND (o.created_by = auth.uid()
         OR has_role(auth.uid(), 'manager_general'::app_role)
         OR has_role(auth.uid(), 'directeur_operations'::app_role)
         OR has_role(auth.uid(), 'responsable_ventes'::app_role)
         OR has_role(auth.uid(), 'administrateur'::app_role)
         OR has_role(auth.uid(), 'responsable_operations_pays'::app_role))
));

CREATE POLICY "Order items update via order" ON public.order_items FOR UPDATE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.orders o
  WHERE o.id = order_id
    AND (o.created_by = auth.uid()
         OR has_role(auth.uid(), 'manager_general'::app_role)
         OR has_role(auth.uid(), 'directeur_operations'::app_role)
         OR has_role(auth.uid(), 'responsable_ventes'::app_role)
         OR has_role(auth.uid(), 'administrateur'::app_role)
         OR has_role(auth.uid(), 'responsable_operations_pays'::app_role))
));

-- ============ STOCK MOVEMENTS ============
DROP POLICY IF EXISTS "Auth create stock_movements" ON public.stock_movements;

CREATE POLICY "Ops insert stock_movements" ON public.stock_movements FOR INSERT TO authenticated
WITH CHECK (
  has_role(auth.uid(), 'manager_general'::app_role)
  OR has_role(auth.uid(), 'directeur_operations'::app_role)
  OR has_role(auth.uid(), 'responsable_logistique'::app_role)
  OR has_role(auth.uid(), 'responsable_operations_pays'::app_role)
);

-- ============ NOTIFICATIONS ============
DROP POLICY IF EXISTS "System insert notifications" ON public.notifications;
-- No INSERT policy = no client inserts. Triggers (SECURITY DEFINER) bypass RLS.

-- ============ ACTIVITY LOGS ============
DROP POLICY IF EXISTS "System insert activity" ON public.activity_logs;
-- No INSERT policy = no client inserts. log_activity() is SECURITY DEFINER.

-- ============ STORAGE BUCKETS: privatize ============
UPDATE storage.buckets SET public = false WHERE id IN ('documents','subscriptions');

DROP POLICY IF EXISTS "Public read documents" ON storage.objects;
DROP POLICY IF EXISTS "Public read sub photos" ON storage.objects;

CREATE POLICY "Auth read documents files" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'documents');

CREATE POLICY "Auth read subscription files" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'subscriptions');

-- ============ Restrict EXECUTE on internal trigger/audit functions ============
REVOKE EXECUTE ON FUNCTION public.log_activity(text,text,text,text,text,jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.audit_documents() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.audit_orders() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.audit_order_items() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.audit_products() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.audit_stock() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.audit_subscriptions() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.auto_advance_after_payment() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_delivery_completed() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_delivery_confirmed_by_client() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_document_uploaded() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_low_stock() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_order_created() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_order_validated() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_payment_received() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_payment_submitted() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_subscription_created() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_subscription_status() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.on_order_validated() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon, authenticated;
