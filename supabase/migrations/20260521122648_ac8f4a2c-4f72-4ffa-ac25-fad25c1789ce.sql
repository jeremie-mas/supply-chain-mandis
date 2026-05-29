
-- 0. Élargir la CHECK constraint des statuts
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check
  CHECK (status = ANY (ARRAY['en_attente','validee','validee_do','validee_ventes','en_preparation','en_livraison','livree','annulee']));

-- 1. Colonnes de tracking
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS validation_do_at timestamptz,
  ADD COLUMN IF NOT EXISTS validation_do_by uuid,
  ADD COLUMN IF NOT EXISTS validation_do_by_name text,
  ADD COLUMN IF NOT EXISTS validation_ventes_at timestamptz,
  ADD COLUMN IF NOT EXISTS validation_ventes_by uuid,
  ADD COLUMN IF NOT EXISTS validation_ventes_by_name text;

-- 2. Backfill
UPDATE public.orders SET status = 'validee_ventes' WHERE status = 'validee';

-- 3. Stock décrément sur validee_ventes
CREATE OR REPLACE FUNCTION public.on_order_validated()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'validee_ventes' AND (OLD.status IS NULL OR OLD.status <> 'validee_ventes') THEN
    INSERT INTO public.stock_movements (product_id, type, quantite, unite, raison, user_name, pays_id)
    SELECT oi.product_id, 'sortie', oi.quantity, COALESCE(p.unite, 'unité'),
           'Commande validée ' || NEW.order_number, 'Système', NEW.pays_id
    FROM public.order_items oi JOIN public.products p ON p.id = oi.product_id
    WHERE oi.order_id = NEW.id;

    UPDATE public.stock s
    SET quantite = GREATEST(0, s.quantite - oi.quantity), updated_at = now()
    FROM public.order_items oi
    WHERE oi.order_id = NEW.id AND s.product_id = oi.product_id AND s.pays_id = NEW.pays_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_on_order_validated ON public.orders;
CREATE TRIGGER trg_on_order_validated
AFTER UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.on_order_validated();

-- 4. Auto-avancement après paiement
CREATE OR REPLACE FUNCTION public.auto_advance_after_payment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.payment_status = 'paye'
     AND (OLD.payment_status IS NULL OR OLD.payment_status <> 'paye')
     AND NEW.status IN ('en_attente','validee','validee_do','validee_ventes') THEN
    NEW.status := 'en_preparation';
    NEW.payment_validated_at := COALESCE(NEW.payment_validated_at, now());
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_advance_after_payment ON public.orders;
CREATE TRIGGER trg_auto_advance_after_payment
BEFORE UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.auto_advance_after_payment();

-- 5. Notifications de validation
CREATE OR REPLACE FUNCTION public.notify_order_validated()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'validee_do' AND (OLD.status IS NULL OR OLD.status <> 'validee_do') THEN
    INSERT INTO public.notifications (user_id, title, message, type, link)
    SELECT ur.user_id,
           'Commande à valider (Ventes)',
           'Commande ' || NEW.order_number || ' validée par le DO — en attente de votre validation',
           'order', '/dashboard/orders'
    FROM public.user_roles ur
    WHERE ur.role = 'responsable_ventes';
  END IF;

  IF NEW.status = 'validee_ventes' AND (OLD.status IS NULL OR OLD.status <> 'validee_ventes') THEN
    INSERT INTO public.notifications (user_id, title, message, type, link)
    SELECT ur.user_id,
           'Commande validée',
           'Commande ' || NEW.order_number || ' (' || NEW.total || ' F CFA) validée — en attente de paiement client',
           'order', '/dashboard/orders'
    FROM public.user_roles ur
    LEFT JOIN public.profiles p ON p.user_id = ur.user_id
    WHERE ur.role IN ('manager_general','directeur_operations','comptable')
       OR (ur.role = 'responsable_operations_pays' AND p.pays_id = NEW.pays_id);

    IF NEW.created_by IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, title, message, type, link)
      VALUES (NEW.created_by,
              'Votre commande est validée',
              'Commande ' || NEW.order_number || ' validée — vous pouvez procéder au paiement',
              'order', '/dashboard/orders');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_order_validated ON public.orders;
CREATE TRIGGER trg_notify_order_validated
AFTER UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.notify_order_validated();

-- 6. Notification création
CREATE OR REPLACE FUNCTION public.notify_order_created()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, title, message, type, link)
  SELECT ur.user_id,
         'Nouvelle commande à valider',
         'Commande ' || NEW.order_number || ' de ' || NEW.client || ' (' || NEW.total || ' F CFA) — validation DO requise',
         'order', '/dashboard/orders'
  FROM public.user_roles ur
  LEFT JOIN public.profiles p ON p.user_id = ur.user_id
  WHERE ur.role IN ('directeur_operations','manager_general','responsable_ventes')
     OR (ur.role = 'responsable_operations_pays' AND p.pays_id = NEW.pays_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_order_created ON public.orders;
CREATE TRIGGER trg_notify_order_created
AFTER INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.notify_order_created();

-- 7. Réenregistrer les autres triggers
DROP TRIGGER IF EXISTS trg_audit_orders ON public.orders;
CREATE TRIGGER trg_audit_orders
AFTER INSERT OR UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.audit_orders();

DROP TRIGGER IF EXISTS trg_notify_payment_received ON public.orders;
CREATE TRIGGER trg_notify_payment_received
AFTER UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.notify_payment_received();

DROP TRIGGER IF EXISTS trg_notify_payment_submitted ON public.orders;
CREATE TRIGGER trg_notify_payment_submitted
AFTER UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.notify_payment_submitted();

DROP TRIGGER IF EXISTS trg_notify_delivery_completed ON public.orders;
CREATE TRIGGER trg_notify_delivery_completed
AFTER UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.notify_delivery_completed();

DROP TRIGGER IF EXISTS trg_notify_delivery_confirmed_by_client ON public.orders;
CREATE TRIGGER trg_notify_delivery_confirmed_by_client
AFTER UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.notify_delivery_confirmed_by_client();

DROP TRIGGER IF EXISTS trg_update_orders_updated_at ON public.orders;
CREATE TRIGGER trg_update_orders_updated_at
BEFORE UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 8. Table client_product_access
CREATE TABLE IF NOT EXISTS public.client_product_access (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  product_id uuid not null,
  is_allowed boolean not null default true,
  monthly_quota integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, product_id)
);

ALTER TABLE public.client_product_access ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage client_product_access" ON public.client_product_access;
CREATE POLICY "Admins manage client_product_access"
ON public.client_product_access FOR ALL TO authenticated
USING (
  has_role(auth.uid(), 'manager_general'::app_role)
  OR has_role(auth.uid(), 'administrateur'::app_role)
  OR has_role(auth.uid(), 'directeur_operations'::app_role)
)
WITH CHECK (
  has_role(auth.uid(), 'manager_general'::app_role)
  OR has_role(auth.uid(), 'administrateur'::app_role)
  OR has_role(auth.uid(), 'directeur_operations'::app_role)
);

DROP POLICY IF EXISTS "Users read own client_product_access" ON public.client_product_access;
CREATE POLICY "Users read own client_product_access"
ON public.client_product_access FOR SELECT TO authenticated
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Ops read client_product_access" ON public.client_product_access;
CREATE POLICY "Ops read client_product_access"
ON public.client_product_access FOR SELECT TO authenticated
USING (
  has_role(auth.uid(), 'manager_general'::app_role)
  OR has_role(auth.uid(), 'directeur_operations'::app_role)
  OR has_role(auth.uid(), 'responsable_operations_pays'::app_role)
  OR has_role(auth.uid(), 'responsable_ventes'::app_role)
);

DROP TRIGGER IF EXISTS trg_update_cpa_updated_at ON public.client_product_access;
CREATE TRIGGER trg_update_cpa_updated_at
BEFORE UPDATE ON public.client_product_access
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX IF NOT EXISTS idx_cpa_user ON public.client_product_access(user_id);
CREATE INDEX IF NOT EXISTS idx_cpa_product ON public.client_product_access(product_id);

-- 9. RPC d'éligibilité
CREATE OR REPLACE FUNCTION public.check_client_order_allowed(_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _role text;
  _errors jsonb := '[]'::jsonb;
  _item record;
  _access record;
  _used int;
  _month_start timestamptz := date_trunc('month', now());
BEGIN
  IF _uid IS NULL THEN
    RETURN jsonb_build_object('allowed', false, 'errors', jsonb_build_array(jsonb_build_object('reason','not_authenticated')));
  END IF;

  SELECT role::text INTO _role FROM public.user_roles WHERE user_id = _uid LIMIT 1;

  IF _role NOT IN ('client_grossiste','point_de_vente','commercial_terrain','boutique','client_direct') THEN
    RETURN jsonb_build_object('allowed', true, 'errors', _errors);
  END IF;

  FOR _item IN
    SELECT (e->>'product_id')::uuid AS pid,
           COALESCE(e->>'product_name','') AS pname,
           COALESCE((e->>'quantity')::int, 0) AS qty
    FROM jsonb_array_elements(_items) e
  LOOP
    SELECT * INTO _access FROM public.client_product_access
      WHERE user_id = _uid AND product_id = _item.pid;

    IF NOT FOUND OR _access.is_allowed = false THEN
      _errors := _errors || jsonb_build_object(
        'product_id', _item.pid, 'product_name', _item.pname, 'reason', 'not_allowed'
      );
      CONTINUE;
    END IF;

    IF _access.monthly_quota IS NOT NULL THEN
      SELECT COALESCE(SUM(oi.quantity),0) INTO _used
      FROM public.order_items oi
      JOIN public.orders o ON o.id = oi.order_id
      WHERE o.created_by = _uid AND oi.product_id = _item.pid
        AND o.created_at >= _month_start AND o.status <> 'annulee';

      IF _used + _item.qty > _access.monthly_quota THEN
        _errors := _errors || jsonb_build_object(
          'product_id', _item.pid, 'product_name', _item.pname,
          'reason','quota_exceeded','quota',_access.monthly_quota,
          'used',_used,'requested',_item.qty
        );
      END IF;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('allowed', jsonb_array_length(_errors) = 0, 'errors', _errors);
END;
$$;
