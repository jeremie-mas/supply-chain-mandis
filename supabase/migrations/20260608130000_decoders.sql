-- =====================================================================
-- Table des décodeurs unitaires (numéros de série) rattachés à un carton.
-- Un carton (NO) contient 20 décodeurs. Permet de lister/filtrer les
-- décodeurs par carton dans le module Produits.
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.decoders (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  serial_number text NOT NULL UNIQUE,
  carton_no     text NOT NULL,
  product_id    uuid REFERENCES public.products(id) ON DELETE SET NULL,
  pays_id       text NOT NULL REFERENCES public.pays(id),
  status        text NOT NULL DEFAULT 'en_stock' CHECK (status IN ('en_stock','attribue','vendu')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_decoders_carton  ON public.decoders(carton_no);
CREATE INDEX IF NOT EXISTS idx_decoders_pays    ON public.decoders(pays_id);
CREATE INDEX IF NOT EXISTS idx_decoders_status  ON public.decoders(status);
CREATE INDEX IF NOT EXISTS idx_decoders_product ON public.decoders(product_id);

-- updated_at
CREATE TRIGGER trg_decoders_updated_at
  BEFORE UPDATE ON public.decoders
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.decoders ENABLE ROW LEVEL SECURITY;

-- Lecture : gestionnaires de stock / vouchers + logistique.
CREATE POLICY "Stock managers read decoders"
  ON public.decoders FOR SELECT TO authenticated
  USING (
    public.is_voucher_manager(auth.uid())
    OR public.has_role(auth.uid(),'responsable_logistique')
  );

-- Gestion complète : mêmes rôles.
CREATE POLICY "Stock managers manage decoders"
  ON public.decoders FOR ALL TO authenticated
  USING (
    public.is_voucher_manager(auth.uid())
    OR public.has_role(auth.uid(),'responsable_logistique')
  )
  WITH CHECK (
    public.is_voucher_manager(auth.uid())
    OR public.has_role(auth.uid(),'responsable_logistique')
  );
