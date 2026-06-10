-- =====================================================================
-- Prix par formule de voucher (KING / QUEEN / FRIENDLY).
-- Le produit Voucher est unique ; chaque formule peut avoir son propre prix.
-- Prix globaux (communs à tous les pays, comme les produits).
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.voucher_formule_prices (
  formule    public.voucher_formule PRIMARY KEY,
  prix_achat integer NOT NULL DEFAULT 0,
  prix_vente integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- updated_at
CREATE TRIGGER trg_vfp_updated_at
  BEFORE UPDATE ON public.voucher_formule_prices
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Lignes par défaut (prix à 0, à éditer dans l'admin Vouchers)
INSERT INTO public.voucher_formule_prices (formule, prix_achat, prix_vente) VALUES
  ('friendly', 0, 0),
  ('queen',    0, 0),
  ('king',     0, 0)
ON CONFLICT (formule) DO NOTHING;

ALTER TABLE public.voucher_formule_prices ENABLE ROW LEVEL SECURITY;

-- Lecture par tous les utilisateurs authentifiés (pour le calcul du prix à la commande)
CREATE POLICY "Auth read voucher prices"
  ON public.voucher_formule_prices FOR SELECT TO authenticated
  USING (true);

-- Gestion réservée aux gestionnaires de vouchers
CREATE POLICY "Voucher managers manage prices"
  ON public.voucher_formule_prices FOR ALL TO authenticated
  USING (public.is_voucher_manager(auth.uid()))
  WITH CHECK (public.is_voucher_manager(auth.uid()));
