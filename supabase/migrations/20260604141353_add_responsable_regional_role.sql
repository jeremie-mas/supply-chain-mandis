-- Ajout du rôle responsable_regional
-- Supervise les commerciaux terrain d'une région

ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'responsable_regional';
