-- Ajout du rôle audit_controle
-- Le rôle est utilisé par le front (GLOBAL_ROLES, module_access, types générés)
-- mais n'avait jamais été ajouté à l'enum : impossible d'attribuer ce rôle.
-- NB : ADD VALUE doit être dans sa propre migration (non utilisable dans la
-- même transaction que la valeur ajoutée).

ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'audit_controle';
