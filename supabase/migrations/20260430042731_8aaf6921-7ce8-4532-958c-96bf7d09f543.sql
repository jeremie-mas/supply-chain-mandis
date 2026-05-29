
-- 1. Table activity_logs
CREATE TABLE public.activity_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID,
  user_name TEXT,
  user_role TEXT,
  action TEXT NOT NULL, -- 'create' | 'update' | 'delete' | 'validate' | 'cancel' | 'status_change'
  module TEXT NOT NULL, -- 'orders' | 'order_items' | 'stock' | 'products' | 'payments' | 'documents' | 'deliveries'
  entity_id TEXT,
  entity_label TEXT, -- description lisible (ex: "Commande CMD-001 - Client Alpha")
  pays_id TEXT,
  details JSONB, -- {before: {...}, after: {...}} ou contexte libre
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_activity_logs_created_at ON public.activity_logs (created_at DESC);
CREATE INDEX idx_activity_logs_user_id ON public.activity_logs (user_id);
CREATE INDEX idx_activity_logs_module ON public.activity_logs (module);
CREATE INDEX idx_activity_logs_pays_id ON public.activity_logs (pays_id);

-- 2. RLS
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- Admins (manager_general + directeur_operations) voient tout
CREATE POLICY "Admins read all activity"
ON public.activity_logs FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'manager_general'::app_role)
  OR has_role(auth.uid(), 'directeur_operations'::app_role)
);

-- Responsable ops pays voit uniquement les activités de son pays
CREATE POLICY "Country ops read own country activity"
ON public.activity_logs FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'responsable_operations_pays'::app_role)
  AND pays_id IS NOT NULL
  AND pays_id = (SELECT pays_id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1)
);

-- Insertion uniquement via triggers (SECURITY DEFINER) ou par utilisateurs authentifiés
CREATE POLICY "System insert activity"
ON public.activity_logs FOR INSERT
TO authenticated
WITH CHECK (true);

-- Pas de UPDATE / DELETE = audit immuable

-- 3. Helper pour récupérer infos utilisateur courant
CREATE OR REPLACE FUNCTION public.log_activity(
  _action TEXT,
  _module TEXT,
  _entity_id TEXT,
  _entity_label TEXT,
  _pays_id TEXT,
  _details JSONB
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid UUID;
  _uname TEXT;
  _urole TEXT;
BEGIN
  _uid := auth.uid();
  IF _uid IS NOT NULL THEN
    SELECT COALESCE(NULLIF(TRIM(first_name || ' ' || last_name), ''), email)
      INTO _uname FROM public.profiles WHERE user_id = _uid LIMIT 1;
    SELECT role::text INTO _urole FROM public.user_roles WHERE user_id = _uid LIMIT 1;
  END IF;

  INSERT INTO public.activity_logs (user_id, user_name, user_role, action, module, entity_id, entity_label, pays_id, details)
  VALUES (_uid, COALESCE(_uname, 'Système'), _urole, _action, _module, _entity_id, _entity_label, _pays_id, _details);
END;
$$;

-- 4. Triggers métier

-- ORDERS
CREATE OR REPLACE FUNCTION public.audit_orders()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _action TEXT;
  _label TEXT;
  _details JSONB;
BEGIN
  IF TG_OP = 'INSERT' THEN
    _action := 'create';
    _label := 'Commande ' || NEW.order_number || ' - ' || NEW.client;
    _details := jsonb_build_object('after', to_jsonb(NEW));
    PERFORM public.log_activity(_action, 'orders', NEW.id::text, _label, NEW.pays_id, _details);
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.status IS DISTINCT FROM NEW.status THEN
      _action := CASE WHEN NEW.status = 'validee' THEN 'validate'
                      WHEN NEW.status = 'annulee' THEN 'cancel'
                      ELSE 'status_change' END;
      _label := 'Commande ' || NEW.order_number || ' : ' || COALESCE(OLD.status,'?') || ' → ' || NEW.status;
      _details := jsonb_build_object('before_status', OLD.status, 'after_status', NEW.status);
      PERFORM public.log_activity(_action, 'orders', NEW.id::text, _label, NEW.pays_id, _details);
    END IF;
    IF OLD.payment_status IS DISTINCT FROM NEW.payment_status THEN
      _label := 'Paiement commande ' || NEW.order_number || ' : ' || COALESCE(OLD.payment_status,'?') || ' → ' || NEW.payment_status;
      _details := jsonb_build_object('before', OLD.payment_status, 'after', NEW.payment_status, 'total', NEW.total);
      PERFORM public.log_activity('status_change', 'payments', NEW.id::text, _label, NEW.pays_id, _details);
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_audit_orders
AFTER INSERT OR UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.audit_orders();

-- ORDER_ITEMS
CREATE OR REPLACE FUNCTION public.audit_order_items()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _pays TEXT;
  _onum TEXT;
BEGIN
  SELECT pays_id, order_number INTO _pays, _onum FROM public.orders WHERE id = NEW.order_id;
  IF TG_OP = 'INSERT' THEN
    PERFORM public.log_activity('create', 'order_items', NEW.id::text,
      'Article "' || NEW.product_name || '" x' || NEW.quantity || ' (commande ' || COALESCE(_onum,'?') || ')',
      _pays, jsonb_build_object('after', to_jsonb(NEW)));
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_audit_order_items
AFTER INSERT ON public.order_items
FOR EACH ROW EXECUTE FUNCTION public.audit_order_items();

-- STOCK
CREATE OR REPLACE FUNCTION public.audit_stock()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _pname TEXT;
BEGIN
  SELECT name INTO _pname FROM public.products WHERE id = COALESCE(NEW.product_id, OLD.product_id);
  IF TG_OP = 'INSERT' THEN
    PERFORM public.log_activity('create', 'stock', NEW.id::text,
      'Stock initial "' || COALESCE(_pname,'?') || '" : ' || NEW.quantite,
      NEW.pays_id, jsonb_build_object('after', to_jsonb(NEW)));
  ELSIF TG_OP = 'UPDATE' AND OLD.quantite IS DISTINCT FROM NEW.quantite THEN
    PERFORM public.log_activity('update', 'stock', NEW.id::text,
      'Stock "' || COALESCE(_pname,'?') || '" : ' || OLD.quantite || ' → ' || NEW.quantite,
      NEW.pays_id, jsonb_build_object('before_qty', OLD.quantite, 'after_qty', NEW.quantite));
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_audit_stock
AFTER INSERT OR UPDATE ON public.stock
FOR EACH ROW EXECUTE FUNCTION public.audit_stock();

-- PRODUCTS
CREATE OR REPLACE FUNCTION public.audit_products()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.log_activity('create', 'products', NEW.id::text,
      'Produit "' || NEW.name || '" (' || NEW.reference || ')',
      NEW.pays_id, jsonb_build_object('after', to_jsonb(NEW)));
  ELSIF TG_OP = 'UPDATE' THEN
    PERFORM public.log_activity('update', 'products', NEW.id::text,
      'Produit "' || NEW.name || '" modifié',
      NEW.pays_id, jsonb_build_object('before', to_jsonb(OLD), 'after', to_jsonb(NEW)));
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.log_activity('delete', 'products', OLD.id::text,
      'Produit "' || OLD.name || '" supprimé',
      OLD.pays_id, jsonb_build_object('before', to_jsonb(OLD)));
    RETURN OLD;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_audit_products
AFTER INSERT OR UPDATE OR DELETE ON public.products
FOR EACH ROW EXECUTE FUNCTION public.audit_products();

-- DOCUMENTS
CREATE OR REPLACE FUNCTION public.audit_documents()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.log_activity('create', 'documents', NEW.id::text,
      'Document "' || NEW.name || '" ajouté',
      NEW.pays_id, jsonb_build_object('category', NEW.category, 'size', NEW.file_size));
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.log_activity('delete', 'documents', OLD.id::text,
      'Document "' || OLD.name || '" supprimé',
      OLD.pays_id, jsonb_build_object('before', to_jsonb(OLD)));
    RETURN OLD;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_audit_documents
AFTER INSERT OR DELETE ON public.documents
FOR EACH ROW EXECUTE FUNCTION public.audit_documents();

-- 5. Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.activity_logs;

-- 6. Module access par défaut pour les rôles autorisés
INSERT INTO public.module_access (role, module_key, is_enabled) VALUES
  ('manager_general', 'activity', true),
  ('directeur_operations', 'activity', true),
  ('responsable_operations_pays', 'activity', true)
ON CONFLICT DO NOTHING;
