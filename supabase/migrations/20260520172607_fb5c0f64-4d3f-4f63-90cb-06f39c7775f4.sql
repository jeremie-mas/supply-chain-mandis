-- Colonnes pour le flux paiement Mobile Money + confirmation de livraison
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS payment_operator text,
  ADD COLUMN IF NOT EXISTS payment_phone text,
  ADD COLUMN IF NOT EXISTS payment_reference text,
  ADD COLUMN IF NOT EXISTS payment_submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_validated_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_validated_by text,
  ADD COLUMN IF NOT EXISTS delivery_confirmation_status text,
  ADD COLUMN IF NOT EXISTS delivery_confirmation_note text,
  ADD COLUMN IF NOT EXISTS delivery_photo_url text,
  ADD COLUMN IF NOT EXISTS delivery_confirmed_at timestamptz;

-- Quand le comptable valide un paiement (payment_status -> 'paye'),
-- la commande passe automatiquement en préparation pour les flux paiement-avant-livraison.
CREATE OR REPLACE FUNCTION public.auto_advance_after_payment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.payment_status = 'paye'
     AND (OLD.payment_status IS NULL OR OLD.payment_status <> 'paye')
     AND NEW.status IN ('en_attente', 'validee') THEN
    NEW.status := 'en_preparation';
    NEW.payment_validated_at := COALESCE(NEW.payment_validated_at, now());
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_advance_after_payment ON public.orders;
CREATE TRIGGER trg_auto_advance_after_payment
BEFORE UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.auto_advance_after_payment();

-- Notifier le comptable lorsqu'une commande client est créée + paiement soumis (en_attente_validation)
CREATE OR REPLACE FUNCTION public.notify_payment_submitted()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.payment_status = 'en_attente_validation'
     AND (OLD.payment_status IS NULL OR OLD.payment_status <> 'en_attente_validation') THEN
    INSERT INTO public.notifications (user_id, title, message, type, link)
    SELECT ur.user_id,
           'Paiement à valider',
           'Paiement Mobile Money soumis pour la commande ' || NEW.order_number
             || ' (' || NEW.total || ' F CFA) — réf. ' || COALESCE(NEW.payment_reference, 'n/a'),
           'payment',
           '/dashboard/orders'
    FROM public.user_roles ur
    LEFT JOIN public.profiles p ON p.user_id = ur.user_id
    WHERE ur.role = 'comptable'
       OR ur.role IN ('manager_general', 'directeur_operations')
       OR (ur.role = 'responsable_operations_pays' AND p.pays_id = NEW.pays_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_payment_submitted ON public.orders;
CREATE TRIGGER trg_notify_payment_submitted
AFTER UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.notify_payment_submitted();

-- Notifier les concernés lors de la confirmation de livraison par le client
CREATE OR REPLACE FUNCTION public.notify_delivery_confirmed_by_client()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.delivery_confirmation_status IS NOT NULL
     AND NEW.delivery_confirmation_status IS DISTINCT FROM OLD.delivery_confirmation_status THEN
    INSERT INTO public.notifications (user_id, title, message, type, link)
    SELECT ur.user_id,
           CASE WHEN NEW.delivery_confirmation_status = 'conforme'
                THEN 'Livraison confirmée'
                ELSE 'Litige livraison signalé' END,
           'Commande ' || NEW.order_number || ' — ' || NEW.client
             || CASE WHEN NEW.delivery_confirmation_note IS NOT NULL
                     THEN ' : ' || NEW.delivery_confirmation_note ELSE '' END,
           'delivery',
           '/dashboard/orders'
    FROM public.user_roles ur
    LEFT JOIN public.profiles p ON p.user_id = ur.user_id
    WHERE ur.role IN ('manager_general', 'directeur_operations', 'responsable_ventes')
       OR (ur.role IN ('responsable_logistique', 'responsable_operations_pays') AND p.pays_id = NEW.pays_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_delivery_confirmed_by_client ON public.orders;
CREATE TRIGGER trg_notify_delivery_confirmed_by_client
AFTER UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.notify_delivery_confirmed_by_client();