-- L'item « Assistant IA » du sidebar a désormais un moduleKey ('assistant'),
-- il est donc gaté par module_access comme les autres modules. On sème les
-- accès pour les rôles non-globaux qui y avaient déjà droit afin qu'ils ne
-- perdent pas l'accès (les rôles globaux contournent toujours module_access).
INSERT INTO public.module_access (role, module_key, is_enabled) VALUES
  ('responsable_operations_pays','assistant',true),
  ('responsable_regional','assistant',true),
  ('responsable_ventes','assistant',true),
  ('comptable','assistant',true),
  ('responsable_logistique','assistant',true)
ON CONFLICT DO NOTHING;
