-- Import catalogue : responsable des ventes et administration.
-- Les produits sont globaux ; ces rôles peuvent donc créer ou modifier le catalogue.

DROP POLICY IF EXISTS "Ops manage products" ON public.products;
DROP POLICY IF EXISTS "Sales and admins insert products" ON public.products;
CREATE POLICY "Sales and admins insert products" ON public.products FOR INSERT TO authenticated
WITH CHECK (
  has_role(auth.uid(), 'manager_general'::app_role)
  OR has_role(auth.uid(), 'directeur_operations'::app_role)
  OR has_role(auth.uid(), 'administrateur'::app_role)
  OR has_role(auth.uid(), 'responsable_operations_pays'::app_role)
  OR has_role(auth.uid(), 'responsable_ventes'::app_role)
);

DROP POLICY IF EXISTS "Ops update products" ON public.products;
DROP POLICY IF EXISTS "Sales and admins update products" ON public.products;
CREATE POLICY "Sales and admins update products" ON public.products FOR UPDATE TO authenticated
USING (
  has_role(auth.uid(), 'manager_general'::app_role)
  OR has_role(auth.uid(), 'directeur_operations'::app_role)
  OR has_role(auth.uid(), 'administrateur'::app_role)
  OR has_role(auth.uid(), 'responsable_operations_pays'::app_role)
  OR has_role(auth.uid(), 'responsable_ventes'::app_role)
)
WITH CHECK (
  has_role(auth.uid(), 'manager_general'::app_role)
  OR has_role(auth.uid(), 'directeur_operations'::app_role)
  OR has_role(auth.uid(), 'administrateur'::app_role)
  OR has_role(auth.uid(), 'responsable_operations_pays'::app_role)
  OR has_role(auth.uid(), 'responsable_ventes'::app_role)
);
