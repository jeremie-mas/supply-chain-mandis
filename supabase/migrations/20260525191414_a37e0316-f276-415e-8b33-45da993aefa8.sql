
-- Subscriptions table
CREATE TABLE public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('pdv','boutique','showroom')),
  pays_id text NOT NULL,
  client_name text NOT NULL,
  decoder_number text,
  formula text,
  duration text,
  sub_type text,
  photo_url text,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'en_attente' CHECK (status IN ('en_attente','validee_do','validee_ventes','validee','refusee')),
  created_by uuid,
  created_by_name text,
  created_by_role text,
  validation_do_at timestamptz,
  validation_do_by uuid,
  validation_do_by_name text,
  validation_ventes_at timestamptz,
  validation_ventes_by uuid,
  validation_ventes_by_name text,
  refusal_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_sub_status ON public.subscriptions(status);
CREATE INDEX idx_sub_pays ON public.subscriptions(pays_id);
CREATE INDEX idx_sub_creator ON public.subscriptions(created_by);
CREATE INDEX idx_sub_kind ON public.subscriptions(kind);

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Creators read own subscriptions"
  ON public.subscriptions FOR SELECT TO authenticated
  USING (created_by = auth.uid());

CREATE POLICY "Validators read all subscriptions"
  ON public.subscriptions FOR SELECT TO authenticated
  USING (
    has_role(auth.uid(),'manager_general')
    OR has_role(auth.uid(),'directeur_operations')
    OR has_role(auth.uid(),'responsable_ventes')
    OR has_role(auth.uid(),'administrateur')
  );

CREATE POLICY "Country ops read own country subscriptions"
  ON public.subscriptions FOR SELECT TO authenticated
  USING (
    has_role(auth.uid(),'responsable_operations_pays')
    AND pays_id = (SELECT pays_id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1)
  );

CREATE POLICY "Field roles create subscriptions"
  ON public.subscriptions FOR INSERT TO authenticated
  WITH CHECK (
    created_by = auth.uid() AND (
      has_role(auth.uid(),'point_de_vente')
      OR has_role(auth.uid(),'boutique')
      OR has_role(auth.uid(),'commercial_terrain')
      OR has_role(auth.uid(),'vendeur')
    )
  );

CREATE POLICY "Validators update subscriptions"
  ON public.subscriptions FOR UPDATE TO authenticated
  USING (
    has_role(auth.uid(),'manager_general')
    OR has_role(auth.uid(),'directeur_operations')
    OR has_role(auth.uid(),'responsable_ventes')
    OR has_role(auth.uid(),'administrateur')
  );

-- updated_at trigger
CREATE TRIGGER trg_subscriptions_updated_at
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Notify creation
CREATE OR REPLACE FUNCTION public.notify_subscription_created()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.notifications (user_id, title, message, type, link)
  SELECT ur.user_id,
         'Nouvel abonnement à valider',
         'Abonnement ' || UPPER(NEW.kind) || ' — ' || NEW.client_name || ' (déc. ' || COALESCE(NEW.decoder_number,'?') || ')',
         'subscription', '/dashboard/subscriptions'
  FROM public.user_roles ur
  LEFT JOIN public.profiles p ON p.user_id = ur.user_id
  WHERE ur.role IN ('directeur_operations','manager_general','responsable_ventes')
     OR (ur.role = 'responsable_operations_pays' AND p.pays_id = NEW.pays_id);
  RETURN NEW;
END $$;

CREATE TRIGGER trg_notify_sub_created
  AFTER INSERT ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.notify_subscription_created();

-- Notify status change to creator
CREATE OR REPLACE FUNCTION public.notify_subscription_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.created_by IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, title, message, type, link)
    VALUES (NEW.created_by,
      CASE NEW.status
        WHEN 'validee_do' THEN 'Abonnement validé (DO)'
        WHEN 'validee_ventes' THEN 'Abonnement validé (Ventes)'
        WHEN 'validee' THEN 'Abonnement entièrement validé'
        WHEN 'refusee' THEN 'Abonnement refusé'
        ELSE 'Abonnement mis à jour' END,
      'Abonnement ' || UPPER(NEW.kind) || ' — ' || NEW.client_name
        || CASE WHEN NEW.refusal_reason IS NOT NULL THEN ' : ' || NEW.refusal_reason ELSE '' END,
      'subscription', '/dashboard/subscriptions');

    -- when DO validates, notify Resp. Ventes
    IF NEW.status = 'validee_do' THEN
      INSERT INTO public.notifications (user_id, title, message, type, link)
      SELECT ur.user_id, 'Abonnement à valider (Ventes)',
             'Abonnement ' || UPPER(NEW.kind) || ' — ' || NEW.client_name || ' validé par DO',
             'subscription','/dashboard/subscriptions'
      FROM public.user_roles ur WHERE ur.role = 'responsable_ventes';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_notify_sub_status
  AFTER UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.notify_subscription_status();

-- Audit
CREATE OR REPLACE FUNCTION public.audit_subscriptions()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.log_activity('create','subscriptions', NEW.id::text,
      'Abonnement ' || UPPER(NEW.kind) || ' — ' || NEW.client_name,
      NEW.pays_id, jsonb_build_object('after', to_jsonb(NEW)));
  ELSIF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
    PERFORM public.log_activity('status_change','subscriptions', NEW.id::text,
      'Abonnement ' || NEW.client_name || ' : ' || OLD.status || ' → ' || NEW.status,
      NEW.pays_id, jsonb_build_object('before', OLD.status, 'after', NEW.status));
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_audit_subscriptions
  AFTER INSERT OR UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.audit_subscriptions();

-- Storage bucket for subscription photos
INSERT INTO storage.buckets (id, name, public) VALUES ('subscriptions','subscriptions', true)
  ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read sub photos"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'subscriptions');

CREATE POLICY "Field roles upload sub photos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'subscriptions' AND (
      has_role(auth.uid(),'point_de_vente')
      OR has_role(auth.uid(),'boutique')
      OR has_role(auth.uid(),'commercial_terrain')
      OR has_role(auth.uid(),'vendeur')
      OR has_role(auth.uid(),'manager_general')
      OR has_role(auth.uid(),'administrateur')
    )
  );

-- Module access
INSERT INTO public.module_access (role, module_key, is_enabled) VALUES
  ('point_de_vente','subscriptions',true),
  ('boutique','subscriptions',true),
  ('commercial_terrain','subscriptions',true),
  ('vendeur','subscriptions',true),
  ('manager_general','subscriptions',true),
  ('directeur_operations','subscriptions',true),
  ('responsable_ventes','subscriptions',true),
  ('responsable_operations_pays','subscriptions',true),
  ('administrateur','subscriptions',true)
ON CONFLICT DO NOTHING;
