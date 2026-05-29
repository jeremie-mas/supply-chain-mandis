
-- Table referentiel localités
CREATE TABLE public.localities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pays_id text NOT NULL DEFAULT 'tg',
  region text NOT NULL,
  prefecture text NOT NULL,
  commune text,
  canton text NOT NULL,
  localite text NOT NULL,
  type text,
  cat_type text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_localities_pays_region ON public.localities(pays_id, region);
CREATE INDEX idx_localities_prefecture ON public.localities(prefecture);
CREATE INDEX idx_localities_canton ON public.localities(canton);
CREATE UNIQUE INDEX uq_localities_full ON public.localities(pays_id, region, prefecture, COALESCE(commune,''), canton, localite);

GRANT SELECT ON public.localities TO authenticated;
GRANT ALL ON public.localities TO service_role;

ALTER TABLE public.localities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth read localities" ON public.localities FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins insert localities" ON public.localities FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(),'manager_general') OR has_role(auth.uid(),'directeur_operations') OR has_role(auth.uid(),'administrateur'));
CREATE POLICY "Admins update localities" ON public.localities FOR UPDATE TO authenticated
  USING (has_role(auth.uid(),'manager_general') OR has_role(auth.uid(),'directeur_operations') OR has_role(auth.uid(),'administrateur'));
CREATE POLICY "Admins delete localities" ON public.localities FOR DELETE TO authenticated
  USING (has_role(auth.uid(),'manager_general') OR has_role(auth.uid(),'directeur_operations') OR has_role(auth.uid(),'administrateur'));

-- Table zones affectées aux commerciaux
CREATE TABLE public.commercial_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  pays_id text NOT NULL DEFAULT 'tg',
  scope_level text NOT NULL CHECK (scope_level IN ('region','prefecture','commune','canton')),
  region text NOT NULL,
  prefecture text,
  commune text,
  canton text,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);
CREATE INDEX idx_commercial_zones_user ON public.commercial_zones(user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.commercial_zones TO authenticated;
GRANT ALL ON public.commercial_zones TO service_role;

ALTER TABLE public.commercial_zones ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own zones" ON public.commercial_zones FOR SELECT TO authenticated
  USING (user_id = auth.uid()
    OR has_role(auth.uid(),'manager_general') OR has_role(auth.uid(),'directeur_operations')
    OR has_role(auth.uid(),'administrateur') OR has_role(auth.uid(),'responsable_operations_pays')
    OR has_role(auth.uid(),'responsable_ventes'));
CREATE POLICY "Admins manage zones" ON public.commercial_zones FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(),'manager_general') OR has_role(auth.uid(),'directeur_operations')
    OR has_role(auth.uid(),'administrateur') OR has_role(auth.uid(),'responsable_operations_pays'));
CREATE POLICY "Admins update zones" ON public.commercial_zones FOR UPDATE TO authenticated
  USING (has_role(auth.uid(),'manager_general') OR has_role(auth.uid(),'directeur_operations')
    OR has_role(auth.uid(),'administrateur') OR has_role(auth.uid(),'responsable_operations_pays'));
CREATE POLICY "Admins delete zones" ON public.commercial_zones FOR DELETE TO authenticated
  USING (has_role(auth.uid(),'manager_general') OR has_role(auth.uid(),'directeur_operations')
    OR has_role(auth.uid(),'administrateur') OR has_role(auth.uid(),'responsable_operations_pays'));

-- Colonnes localité sur orders et subscriptions
ALTER TABLE public.orders
  ADD COLUMN locality_region text,
  ADD COLUMN locality_prefecture text,
  ADD COLUMN locality_commune text,
  ADD COLUMN locality_canton text,
  ADD COLUMN locality_name text;

ALTER TABLE public.subscriptions
  ADD COLUMN locality_region text,
  ADD COLUMN locality_prefecture text,
  ADD COLUMN locality_commune text,
  ADD COLUMN locality_canton text,
  ADD COLUMN locality_name text;
