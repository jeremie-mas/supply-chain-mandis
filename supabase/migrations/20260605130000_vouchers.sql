-- Gestion des vouchers : enregistrement en base, liste filtrable côté
-- responsable de vente, et attribution automatique FIFO (par date d'expiration)
-- aux acheteurs lors de l'expédition d'une commande de vouchers.

-- ===========================================================================
-- 1. Types énumérés
-- ===========================================================================
-- Formule = type de voucher (Friendly / Queen / King).
DO $$ BEGIN
  CREATE TYPE public.voucher_formule AS ENUM ('friendly', 'queen', 'king');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- Statut d'un voucher dans son cycle de vie.
DO $$ BEGIN
  CREATE TYPE public.voucher_status AS ENUM ('disponible', 'attribue', 'utilise');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- ===========================================================================
-- 2. Lien produit -> formule de voucher
-- ===========================================================================
-- Un produit « voucher » porte la formule qu'il représente. NULL pour les
-- produits non-voucher (décodeurs, etc.).
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS voucher_formule public.voucher_formule;

-- ===========================================================================
-- 3. Table des vouchers
-- ===========================================================================
CREATE TABLE IF NOT EXISTS public.vouchers (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_number      text NOT NULL UNIQUE,
  secret_number       text NOT NULL,
  value               integer NOT NULL DEFAULT 0,
  expiration_date     date NOT NULL,
  formule             public.voucher_formule NOT NULL,
  status              public.voucher_status NOT NULL DEFAULT 'disponible',
  pays_id             text REFERENCES public.pays(id),
  assigned_to_user_id uuid,
  assigned_order_id   uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  assigned_at         timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vouchers_formule_status ON public.vouchers (formule, status);
CREATE INDEX IF NOT EXISTS idx_vouchers_assigned_to    ON public.vouchers (assigned_to_user_id);
CREATE INDEX IF NOT EXISTS idx_vouchers_expiration     ON public.vouchers (expiration_date);

DROP TRIGGER IF EXISTS update_vouchers_updated_at ON public.vouchers;
CREATE TRIGGER update_vouchers_updated_at
  BEFORE UPDATE ON public.vouchers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ===========================================================================
-- 4. RLS
-- ===========================================================================
ALTER TABLE public.vouchers ENABLE ROW LEVEL SECURITY;

-- Un « gestionnaire de vouchers » = responsable de vente + rôles globaux/pays.
CREATE OR REPLACE FUNCTION public.is_voucher_manager(_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role IN (
        'administrateur',
        'manager_general',
        'directeur_operations',
        'responsable_operations_pays',
        'responsable_ventes'
      )
  )
$$;

REVOKE EXECUTE ON FUNCTION public.is_voucher_manager(uuid) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_voucher_manager(uuid) TO authenticated;

-- Gestionnaires : accès complet (lecture + enregistrement + édition).
DROP POLICY IF EXISTS "Voucher managers full access" ON public.vouchers;
CREATE POLICY "Voucher managers full access" ON public.vouchers
  FOR ALL
  USING (public.is_voucher_manager(auth.uid()))
  WITH CHECK (public.is_voucher_manager(auth.uid()));

-- Acheteurs : lecture seule de leurs propres vouchers attribués.
DROP POLICY IF EXISTS "Buyers read own vouchers" ON public.vouchers;
CREATE POLICY "Buyers read own vouchers" ON public.vouchers
  FOR SELECT
  USING (assigned_to_user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.vouchers TO authenticated;

-- ===========================================================================
-- 5. Attribution automatique FIFO à l'expédition
-- ===========================================================================
-- Quand une commande passe au statut « en_livraison » (expédiée par le
-- responsable de vente), on attribue automatiquement à l'acheteur, pour chaque
-- formule de voucher présente dans la commande, le nombre de vouchers commandé,
-- en choisissant les vouchers disponibles non expirés par date d'expiration la
-- plus proche (FIFO).
CREATE OR REPLACE FUNCTION public.allocate_vouchers_on_expedition()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  item RECORD;
  v_buyer uuid;
  allocated_count integer;
  total_allocated integer := 0;
BEGIN
  IF NEW.status = 'en_livraison' AND COALESCE(OLD.status, '') <> 'en_livraison' THEN
    v_buyer := NEW.created_by;

    FOR item IN
      SELECT p.voucher_formule AS formule, SUM(oi.quantity)::int AS qty
      FROM public.order_items oi
      JOIN public.products p ON p.id = oi.product_id
      WHERE oi.order_id = NEW.id AND p.voucher_formule IS NOT NULL
      GROUP BY p.voucher_formule
    LOOP
      WITH picked AS (
        SELECT id
        FROM public.vouchers
        WHERE formule = item.formule
          AND status = 'disponible'
          AND expiration_date >= CURRENT_DATE
          AND (pays_id IS NULL OR pays_id = NEW.pays_id)
        ORDER BY expiration_date ASC, created_at ASC
        LIMIT item.qty
        FOR UPDATE SKIP LOCKED
      )
      UPDATE public.vouchers v
      SET status = 'attribue',
          assigned_to_user_id = v_buyer,
          assigned_order_id = NEW.id,
          assigned_at = now()
      FROM picked
      WHERE v.id = picked.id;

      GET DIAGNOSTICS allocated_count = ROW_COUNT;
      total_allocated := total_allocated + allocated_count;
    END LOOP;

    IF total_allocated > 0 AND v_buyer IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, title, message, link, type)
      VALUES (
        v_buyer,
        'Vouchers attribués',
        total_allocated || ' voucher(s) ont été attribués à votre commande ' || NEW.order_number || '.',
        '/dashboard/products',
        'voucher'
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_allocate_vouchers_on_expedition ON public.orders;
CREATE TRIGGER trg_allocate_vouchers_on_expedition
  AFTER UPDATE OF status ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.allocate_vouchers_on_expedition();
