-- Migration: Synchronisation temps réel des permissions et accès RLS
-- À exécuter dans Supabase Dashboard -> SQL Editor

BEGIN;

-- 1. Configuration REPLICA IDENTITY FULL pour Supabase Realtime CDC
ALTER TABLE IF EXISTS public.module_access REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.view_settings REPLICA IDENTITY FULL;

-- 2. Publication Realtime
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND tablename = 'module_access'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.module_access;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND tablename = 'view_settings'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.view_settings;
  END IF;
END $$;

-- 3. RLS sur user_roles : permettre aux responsables (regional, operations, ventes) de lire les rôles boutiques/partenaires
DROP POLICY IF EXISTS "Admins read all roles" ON public.user_roles;
CREATE POLICY "Admins read all roles" ON public.user_roles
  FOR SELECT TO authenticated
  USING (
    has_role(auth.uid(), 'manager_general') 
    OR has_role(auth.uid(), 'administrateur')
    OR has_role(auth.uid(), 'directeur_operations')
    OR has_role(auth.uid(), 'responsable_regional')
    OR has_role(auth.uid(), 'responsable_operations_pays')
    OR has_role(auth.uid(), 'responsable_ventes')
  );

-- 4. RLS sur subscriptions : permettre au responsable régional et directeurs de lire les abonnements
DROP POLICY IF EXISTS "Validators read all subscriptions" ON public.subscriptions;
CREATE POLICY "Validators read all subscriptions"
  ON public.subscriptions FOR SELECT TO authenticated
  USING (
    has_role(auth.uid(), 'manager_general')
    OR has_role(auth.uid(), 'directeur_operations')
    OR has_role(auth.uid(), 'responsable_ventes')
    OR has_role(auth.uid(), 'administrateur')
    OR has_role(auth.uid(), 'responsable_regional')
  );

-- 5. Graines par défaut (si tables vides) pour module_access
INSERT INTO public.module_access (role, module_key, is_enabled) VALUES
  ('responsable_regional', 'dashboard', true),
  ('responsable_regional', 'orders', true),
  ('responsable_regional', 'inventory', true),
  ('responsable_regional', 'deliveries', true),
  ('responsable_regional', 'payments', true),
  ('responsable_regional', 'subscriptions', true),
  ('responsable_regional', 'shops', true),
  ('responsable_regional', 'reports', true),
  ('responsable_regional', 'assistant', true)
ON CONFLICT DO NOTHING;

COMMIT;
