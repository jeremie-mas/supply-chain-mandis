
-- Table for module access configuration per role
CREATE TABLE public.module_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role public.app_role NOT NULL,
  module_key text NOT NULL,
  is_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(role, module_key)
);

ALTER TABLE public.module_access ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage module_access" ON public.module_access
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'manager_general'))
  WITH CHECK (has_role(auth.uid(), 'manager_general'));

CREATE POLICY "Auth read module_access" ON public.module_access
  FOR SELECT TO authenticated
  USING (true);

-- Table for view settings (column visibility per role per module)
CREATE TABLE public.view_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role public.app_role NOT NULL,
  module_key text NOT NULL,
  column_key text NOT NULL,
  is_visible boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(role, module_key, column_key)
);

ALTER TABLE public.view_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage view_settings" ON public.view_settings
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'manager_general'))
  WITH CHECK (has_role(auth.uid(), 'manager_general'));

CREATE POLICY "Auth read view_settings" ON public.view_settings
  FOR SELECT TO authenticated
  USING (true);

-- Seed default module access for all roles
INSERT INTO public.module_access (role, module_key, is_enabled) VALUES
  -- manager_general has all
  ('manager_general', 'orders', true), ('manager_general', 'inventory', true), ('manager_general', 'products', true),
  ('manager_general', 'deliveries', true), ('manager_general', 'payments', true), ('manager_general', 'users', true),
  ('manager_general', 'countries', true), ('manager_general', 'reports', true), ('manager_general', 'settings', true),
  -- directeur_operations
  ('directeur_operations', 'orders', true), ('directeur_operations', 'inventory', true), ('directeur_operations', 'products', true),
  ('directeur_operations', 'deliveries', true), ('directeur_operations', 'payments', true), ('directeur_operations', 'users', true),
  ('directeur_operations', 'countries', true), ('directeur_operations', 'reports', true), ('directeur_operations', 'settings', true),
  -- responsable_operations_pays
  ('responsable_operations_pays', 'orders', true), ('responsable_operations_pays', 'inventory', true),
  ('responsable_operations_pays', 'payments', true), ('responsable_operations_pays', 'users', true),
  -- responsable_ventes
  ('responsable_ventes', 'orders', true), ('responsable_ventes', 'deliveries', true), ('responsable_ventes', 'payments', true),
  -- comptable
  ('comptable', 'payments', true), ('comptable', 'reports', true),
  -- responsable_logistique
  ('responsable_logistique', 'inventory', true), ('responsable_logistique', 'products', true), ('responsable_logistique', 'deliveries', true),
  -- vendeur
  ('vendeur', 'products', true),
  -- client_grossiste
  ('client_grossiste', 'orders', true);
