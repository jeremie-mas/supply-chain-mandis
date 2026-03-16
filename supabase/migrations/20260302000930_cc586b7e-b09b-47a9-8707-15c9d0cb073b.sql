
-- Pays
CREATE TABLE public.pays (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL,
  devise TEXT NOT NULL DEFAULT 'F CFA',
  code TEXT NOT NULL UNIQUE
);

-- Produits
CREATE TABLE public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  reference TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('Décodeur', 'Kit Parabole', 'Voucher')),
  sous_type TEXT,
  description TEXT,
  prix_achat INTEGER NOT NULL DEFAULT 0,
  prix_vente INTEGER NOT NULL DEFAULT 0,
  unite TEXT NOT NULL DEFAULT 'pièce',
  colisage TEXT,
  pays_id TEXT NOT NULL REFERENCES public.pays(id),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Stock
CREATE TABLE public.stock (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  quantite INTEGER NOT NULL DEFAULT 0,
  seuil_min INTEGER NOT NULL DEFAULT 10,
  entrepot TEXT NOT NULL DEFAULT 'Entrepôt principal',
  pays_id TEXT NOT NULL REFERENCES public.pays(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(product_id, pays_id)
);

-- Mouvements de stock
CREATE TABLE public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('entree', 'sortie', 'ajustement')),
  quantite INTEGER NOT NULL,
  unite TEXT NOT NULL,
  raison TEXT,
  user_name TEXT,
  pays_id TEXT NOT NULL REFERENCES public.pays(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Commandes
CREATE TABLE public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  client TEXT NOT NULL,
  client_type TEXT NOT NULL CHECK (client_type IN ('grossiste', 'boutique')),
  status TEXT NOT NULL DEFAULT 'en_attente' CHECK (status IN ('en_attente', 'validee', 'en_preparation', 'en_livraison', 'livree', 'annulee')),
  total INTEGER NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'en_attente' CHECK (payment_status IN ('en_attente', 'paye', 'partiel')),
  delivery_date TEXT,
  notes TEXT,
  pays_id TEXT NOT NULL REFERENCES public.pays(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Lignes de commande
CREATE TABLE public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id),
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  unit_price INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS on all tables
ALTER TABLE public.pays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

-- Permissive policies (app uses mock auth, will tighten with real auth later)
CREATE POLICY "Allow all on pays" ON public.pays FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on products" ON public.products FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on stock" ON public.stock FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on stock_movements" ON public.stock_movements FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on orders" ON public.orders FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on order_items" ON public.order_items FOR ALL USING (true) WITH CHECK (true);

-- Updated_at trigger function
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_stock_updated_at BEFORE UPDATE ON public.stock FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- TRIGGER: Auto-decrement stock when order is validated
CREATE OR REPLACE FUNCTION public.on_order_validated()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'validee' AND (OLD.status IS NULL OR OLD.status <> 'validee') THEN
    -- Create stock movements for each order item
    INSERT INTO public.stock_movements (product_id, type, quantite, unite, raison, user_name, pays_id)
    SELECT oi.product_id, 'sortie', oi.quantity, COALESCE(p.unite, 'unité'),
           'Commande validée ' || NEW.order_number, 'Système', NEW.pays_id
    FROM public.order_items oi
    JOIN public.products p ON p.id = oi.product_id
    WHERE oi.order_id = NEW.id;

    -- Decrement stock
    UPDATE public.stock s
    SET quantite = GREATEST(0, s.quantite - oi.quantity), updated_at = now()
    FROM public.order_items oi
    WHERE oi.order_id = NEW.id AND s.product_id = oi.product_id AND s.pays_id = NEW.pays_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER trigger_order_validated
AFTER UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.on_order_validated();

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.stock;
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
