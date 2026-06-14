
-- 1. Role enum
CREATE TYPE public.app_role AS ENUM (
  'manager_general','directeur_operations','responsable_operations_pays',
  'responsable_ventes','comptable','responsable_logistique',
  'vendeur','client_grossiste','client_direct'
);

-- 2. Profiles table
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  email TEXT,
  first_name TEXT NOT NULL DEFAULT '',
  last_name TEXT NOT NULL DEFAULT '',
  pays_id TEXT REFERENCES public.pays(id),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 3. User roles table (separate from profiles per security requirements)
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role public.app_role NOT NULL,
  UNIQUE(user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- 4. Security definer functions (avoid RLS recursion)
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;

CREATE OR REPLACE FUNCTION public.get_user_role(_user_id UUID)
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT role::text FROM public.user_roles WHERE user_id = _user_id LIMIT 1 $$;

CREATE OR REPLACE FUNCTION public.get_user_profile(_user_id UUID)
RETURNS TABLE(first_name TEXT, last_name TEXT, email TEXT, pays_id TEXT, is_active BOOLEAN)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT p.first_name, p.last_name, p.email, p.pays_id, p.is_active FROM public.profiles p WHERE p.user_id = _user_id $$;

-- 5. Auto-create profile + default role on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, email) VALUES (NEW.id, NEW.email);
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'client_direct');
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 6. Profiles updated_at trigger
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 7. Profiles RLS
CREATE POLICY "Users read own profile" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins read all profiles" ON public.profiles FOR SELECT TO authenticated USING (
  public.has_role(auth.uid(), 'manager_general') OR public.has_role(auth.uid(), 'directeur_operations')
);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins manage profiles" ON public.profiles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'manager_general'))
  WITH CHECK (public.has_role(auth.uid(), 'manager_general'));

-- 8. User roles RLS
CREATE POLICY "Users read own role" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins read all roles" ON public.user_roles FOR SELECT TO authenticated USING (
  public.has_role(auth.uid(), 'manager_general')
);
CREATE POLICY "Admins manage roles" ON public.user_roles FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'manager_general'));
CREATE POLICY "Admins update roles" ON public.user_roles FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'manager_general'));
CREATE POLICY "Admins delete roles" ON public.user_roles FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'manager_general'));

-- 9. Make on_order_validated SECURITY DEFINER so it can write stock/movements
CREATE OR REPLACE FUNCTION public.on_order_validated()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'validee' AND (OLD.status IS NULL OR OLD.status <> 'validee') THEN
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

-- 10. Replace permissive "allow all" policies with role-based ones
DROP POLICY IF EXISTS "Allow all on orders" ON public.orders;
DROP POLICY IF EXISTS "Allow all on order_items" ON public.order_items;
DROP POLICY IF EXISTS "Allow all on products" ON public.products;
DROP POLICY IF EXISTS "Allow all on stock" ON public.stock;
DROP POLICY IF EXISTS "Allow all on stock_movements" ON public.stock_movements;
DROP POLICY IF EXISTS "Allow all on pays" ON public.pays;

-- Pays: all authenticated read
CREATE POLICY "Auth read pays" ON public.pays FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage pays" ON public.pays FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'manager_general') OR public.has_role(auth.uid(), 'directeur_operations'));
CREATE POLICY "Admins update pays" ON public.pays FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'manager_general') OR public.has_role(auth.uid(), 'directeur_operations'));

-- Products: all authenticated read, managers/ops write
CREATE POLICY "Auth read products" ON public.products FOR SELECT TO authenticated USING (true);
CREATE POLICY "Ops manage products" ON public.products FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'manager_general') OR public.has_role(auth.uid(), 'directeur_operations') OR public.has_role(auth.uid(), 'responsable_operations_pays'));
CREATE POLICY "Ops update products" ON public.products FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'manager_general') OR public.has_role(auth.uid(), 'directeur_operations') OR public.has_role(auth.uid(), 'responsable_operations_pays'));
CREATE POLICY "Admins delete products" ON public.products FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'manager_general') OR public.has_role(auth.uid(), 'directeur_operations'));

-- Orders: all authenticated read, most roles can create/update
CREATE POLICY "Auth read orders" ON public.orders FOR SELECT TO authenticated USING (true);
CREATE POLICY "Auth create orders" ON public.orders FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Auth update orders" ON public.orders FOR UPDATE TO authenticated USING (true);

-- Order items: follows orders
CREATE POLICY "Auth read order_items" ON public.order_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "Auth create order_items" ON public.order_items FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Auth update order_items" ON public.order_items FOR UPDATE TO authenticated USING (true);

-- Stock: all read, logistics/ops write
CREATE POLICY "Auth read stock" ON public.stock FOR SELECT TO authenticated USING (true);
CREATE POLICY "Ops manage stock" ON public.stock FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'manager_general') OR public.has_role(auth.uid(), 'directeur_operations') OR public.has_role(auth.uid(), 'responsable_logistique') OR public.has_role(auth.uid(), 'responsable_operations_pays'));
CREATE POLICY "Ops update stock" ON public.stock FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'manager_general') OR public.has_role(auth.uid(), 'directeur_operations') OR public.has_role(auth.uid(), 'responsable_logistique') OR public.has_role(auth.uid(), 'responsable_operations_pays'));

-- Stock movements: all read, system/ops create
CREATE POLICY "Auth read stock_movements" ON public.stock_movements FOR SELECT TO authenticated USING (true);
CREATE POLICY "Auth create stock_movements" ON public.stock_movements FOR INSERT TO authenticated WITH CHECK (true);
