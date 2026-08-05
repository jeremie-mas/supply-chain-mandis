-- =====================================================================
-- Prix officiels : Vouchers + Décodeurs par rôle
-- =====================================================================

-- 1. Vouchers : Friendly 1 500 | Queen 2 500 | King 5 000
INSERT INTO public.voucher_formule_prices (formule, prix_achat, prix_vente)
VALUES
  ('friendly', 0, 1500),
  ('queen',    0, 2500),
  ('king',     0, 5000)
ON CONFLICT (formule) DO UPDATE
  SET prix_vente = EXCLUDED.prix_vente,
      updated_at = now();

-- 2. Décodeurs : prix par rôle acheteur (prix au carton = 20 déco)
CREATE TABLE IF NOT EXISTS public.decoder_role_prices (
  role         text    PRIMARY KEY,
  prix_unite   integer NOT NULL,   -- prix par décodeur unitaire
  prix_carton  integer NOT NULL,   -- prix par carton (20 unités)
  updated_at   timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.decoder_role_prices (role, prix_unite, prix_carton)
VALUES
  ('client_grossiste',  3500,  70000),
  ('point_de_vente',    4000,  80000),
  ('boutique',          5000, 100000),
  ('commercial_terrain',4000,  80000)   -- assimilé PDV par défaut
ON CONFLICT (role) DO UPDATE
  SET prix_unite  = EXCLUDED.prix_unite,
      prix_carton = EXCLUDED.prix_carton,
      updated_at  = now();

-- RLS : lecture autorisée à tout utilisateur connecté
ALTER TABLE public.decoder_role_prices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "decoder_role_prices_read"
  ON public.decoder_role_prices
  FOR SELECT
  USING (auth.role() = 'authenticated');
