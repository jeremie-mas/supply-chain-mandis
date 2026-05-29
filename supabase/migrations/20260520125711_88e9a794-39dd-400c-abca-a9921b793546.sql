-- Add new roles to the app_role enum
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'administrateur';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'point_de_vente';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'commercial_terrain';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'boutique';