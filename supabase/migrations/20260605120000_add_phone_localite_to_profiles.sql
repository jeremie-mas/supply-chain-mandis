-- Ajoute le téléphone et la localité au profil utilisateur.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS localite text;

-- get_user_profile expose désormais phone et localite.
-- Le type de retour change : on DROP puis on recrée (CREATE OR REPLACE ne peut
-- pas modifier la signature de sortie d'une fonction RETURNS TABLE).
DROP FUNCTION IF EXISTS public.get_user_profile(uuid);

CREATE FUNCTION public.get_user_profile(_user_id UUID)
RETURNS TABLE(
  first_name TEXT,
  last_name TEXT,
  email TEXT,
  pays_id TEXT,
  is_active BOOLEAN,
  phone TEXT,
  localite TEXT
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT p.first_name, p.last_name, p.email, p.pays_id, p.is_active, p.phone, p.localite
  FROM public.profiles p
  WHERE p.user_id = _user_id
$$;

-- Restaure les permissions (le DROP les a supprimées).
REVOKE EXECUTE ON FUNCTION public.get_user_profile(uuid) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_user_profile(uuid) TO authenticated;
