
-- profiles
DROP POLICY IF EXISTS "Admins manage profiles" ON public.profiles;
CREATE POLICY "Admins manage profiles" ON public.profiles
  FOR ALL TO authenticated
  USING (has_role(auth.uid(),'manager_general') OR has_role(auth.uid(),'administrateur'))
  WITH CHECK (has_role(auth.uid(),'manager_general') OR has_role(auth.uid(),'administrateur'));

DROP POLICY IF EXISTS "Admins read all profiles" ON public.profiles;
CREATE POLICY "Admins read all profiles" ON public.profiles
  FOR SELECT TO authenticated
  USING (has_role(auth.uid(),'manager_general') OR has_role(auth.uid(),'directeur_operations') OR has_role(auth.uid(),'administrateur'));

-- user_roles
DROP POLICY IF EXISTS "Admins delete roles" ON public.user_roles;
CREATE POLICY "Admins delete roles" ON public.user_roles
  FOR DELETE TO authenticated
  USING (has_role(auth.uid(),'manager_general') OR has_role(auth.uid(),'administrateur'));

DROP POLICY IF EXISTS "Admins manage roles" ON public.user_roles;
CREATE POLICY "Admins manage roles" ON public.user_roles
  FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(),'manager_general') OR has_role(auth.uid(),'administrateur'));

DROP POLICY IF EXISTS "Admins read all roles" ON public.user_roles;
CREATE POLICY "Admins read all roles" ON public.user_roles
  FOR SELECT TO authenticated
  USING (has_role(auth.uid(),'manager_general') OR has_role(auth.uid(),'administrateur'));

DROP POLICY IF EXISTS "Admins update roles" ON public.user_roles;
CREATE POLICY "Admins update roles" ON public.user_roles
  FOR UPDATE TO authenticated
  USING (has_role(auth.uid(),'manager_general') OR has_role(auth.uid(),'administrateur'));

-- module_access
DROP POLICY IF EXISTS "Admins manage module_access" ON public.module_access;
CREATE POLICY "Admins manage module_access" ON public.module_access
  FOR ALL TO authenticated
  USING (has_role(auth.uid(),'manager_general') OR has_role(auth.uid(),'administrateur'))
  WITH CHECK (has_role(auth.uid(),'manager_general') OR has_role(auth.uid(),'administrateur'));

-- view_settings
DROP POLICY IF EXISTS "Admins manage view_settings" ON public.view_settings;
CREATE POLICY "Admins manage view_settings" ON public.view_settings
  FOR ALL TO authenticated
  USING (has_role(auth.uid(),'manager_general') OR has_role(auth.uid(),'administrateur'))
  WITH CHECK (has_role(auth.uid(),'manager_general') OR has_role(auth.uid(),'administrateur'));
