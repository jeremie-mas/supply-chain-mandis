
-- Trigger: notify on order validated
CREATE OR REPLACE FUNCTION public.notify_order_validated()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'validee' AND (OLD.status IS NULL OR OLD.status <> 'validee') THEN
    -- Notify manager_general and directeur_operations
    INSERT INTO public.notifications (user_id, title, message, type, link)
    SELECT ur.user_id,
           'Commande validée',
           'La commande ' || NEW.order_number || ' du client ' || NEW.client || ' a été validée (' || NEW.total || ' FCFA)',
           'order',
           '/dashboard/orders'
    FROM public.user_roles ur
    WHERE ur.role IN ('manager_general', 'directeur_operations');

    -- Also notify responsable_operations_pays for that country
    INSERT INTO public.notifications (user_id, title, message, type, link)
    SELECT ur.user_id,
           'Commande validée',
           'La commande ' || NEW.order_number || ' a été validée (' || NEW.total || ' FCFA)',
           'order',
           '/dashboard/orders'
    FROM public.user_roles ur
    JOIN public.profiles p ON p.user_id = ur.user_id
    WHERE ur.role = 'responsable_operations_pays' AND p.pays_id = NEW.pays_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_order_validated
AFTER UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.notify_order_validated();

-- Trigger: notify on low stock
CREATE OR REPLACE FUNCTION public.notify_low_stock()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  prod_name text;
  pays_nom text;
BEGIN
  IF NEW.quantite <= NEW.seuil_min AND (OLD.quantite IS NULL OR OLD.quantite > OLD.seuil_min) THEN
    SELECT name INTO prod_name FROM public.products WHERE id = NEW.product_id;
    SELECT nom INTO pays_nom FROM public.pays WHERE id = NEW.pays_id;

    -- Notify logistics and ops roles
    INSERT INTO public.notifications (user_id, title, message, type, link)
    SELECT ur.user_id,
           'Stock bas',
           'Le produit "' || COALESCE(prod_name, '?') || '" au ' || COALESCE(pays_nom, '?') || ' est à ' || NEW.quantite || ' unités (seuil: ' || NEW.seuil_min || ')',
           'stock',
           '/dashboard/inventory'
    FROM public.user_roles ur
    LEFT JOIN public.profiles p ON p.user_id = ur.user_id
    WHERE ur.role IN ('manager_general', 'directeur_operations')
       OR (ur.role IN ('responsable_logistique', 'responsable_operations_pays') AND p.pays_id = NEW.pays_id);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_low_stock
AFTER UPDATE ON public.stock
FOR EACH ROW
EXECUTE FUNCTION public.notify_low_stock();

-- Trigger: notify on new user created
CREATE OR REPLACE FUNCTION public.notify_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, title, message, type, link)
  SELECT ur.user_id,
         'Nouvel utilisateur',
         'Un nouveau compte a été créé : ' || COALESCE(NEW.email, 'email inconnu'),
         'user',
         '/dashboard/settings'
  FROM public.user_roles ur
  WHERE ur.role = 'manager_general';
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_new_user
AFTER INSERT ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.notify_new_user();
