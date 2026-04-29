
-- Trigger: notify on payment received (payment_status changes to 'paye')
CREATE OR REPLACE FUNCTION public.notify_payment_received()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.payment_status = 'paye' AND (OLD.payment_status IS NULL OR OLD.payment_status <> 'paye') THEN
    INSERT INTO public.notifications (user_id, title, message, type, link)
    SELECT ur.user_id,
           'Paiement reçu',
           'Le paiement de la commande ' || NEW.order_number || ' (' || NEW.total || ' FCFA) a été confirmé',
           'payment',
           '/dashboard/payments'
    FROM public.user_roles ur
    LEFT JOIN public.profiles p ON p.user_id = ur.user_id
    WHERE ur.role IN ('manager_general', 'directeur_operations', 'comptable')
       OR (ur.role = 'responsable_operations_pays' AND p.pays_id = NEW.pays_id);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_payment_received
AFTER UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.notify_payment_received();

-- Trigger: notify on delivery completed (status changes to 'livree')
CREATE OR REPLACE FUNCTION public.notify_delivery_completed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'livree' AND (OLD.status IS NULL OR OLD.status <> 'livree') THEN
    INSERT INTO public.notifications (user_id, title, message, type, link)
    SELECT ur.user_id,
           'Livraison terminée',
           'La commande ' || NEW.order_number || ' du client ' || NEW.client || ' a été livrée',
           'delivery',
           '/dashboard/deliveries'
    FROM public.user_roles ur
    LEFT JOIN public.profiles p ON p.user_id = ur.user_id
    WHERE ur.role IN ('manager_general', 'directeur_operations')
       OR (ur.role IN ('responsable_logistique', 'responsable_operations_pays') AND p.pays_id = NEW.pays_id);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_delivery_completed
AFTER UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.notify_delivery_completed();

-- Trigger: notify on document uploaded
CREATE OR REPLACE FUNCTION public.notify_document_uploaded()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, title, message, type, link)
  SELECT ur.user_id,
         'Nouveau document',
         'Le document "' || NEW.name || '" a été ajouté' || CASE WHEN NEW.uploaded_by_name IS NOT NULL THEN ' par ' || NEW.uploaded_by_name ELSE '' END,
         'document',
         '/dashboard/documents'
  FROM public.user_roles ur
  WHERE ur.role IN ('manager_general', 'directeur_operations')
    AND ur.user_id <> COALESCE(NEW.uploaded_by, '00000000-0000-0000-0000-000000000000');
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_document_uploaded
AFTER INSERT ON public.documents
FOR EACH ROW
EXECUTE FUNCTION public.notify_document_uploaded();
