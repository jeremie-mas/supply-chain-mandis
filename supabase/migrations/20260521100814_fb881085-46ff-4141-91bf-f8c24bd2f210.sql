-- Add created_by to orders to support per-client isolation
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS created_by uuid;
CREATE INDEX IF NOT EXISTS idx_orders_created_by ON public.orders(created_by);

-- Update payment-received notification to also alert logistics for the country
CREATE OR REPLACE FUNCTION public.notify_payment_received()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.payment_status = 'paye' AND (OLD.payment_status IS NULL OR OLD.payment_status <> 'paye') THEN
    INSERT INTO public.notifications (user_id, title, message, type, link)
    SELECT ur.user_id,
           'Paiement validé — à expédier',
           'Le paiement de la commande ' || NEW.order_number || ' (' || NEW.total || ' F CFA) a été confirmé. Préparez l''expédition.',
           'payment',
           '/dashboard/orders'
    FROM public.user_roles ur
    LEFT JOIN public.profiles p ON p.user_id = ur.user_id
    WHERE ur.role IN ('manager_general', 'directeur_operations', 'comptable')
       OR (ur.role IN ('responsable_operations_pays', 'responsable_logistique') AND p.pays_id = NEW.pays_id);
  END IF;
  RETURN NEW;
END;
$function$;