
-- Add optional user_id to view_settings for per-user overrides
ALTER TABLE public.view_settings ADD COLUMN IF NOT EXISTS user_id uuid DEFAULT NULL;

-- Add index for faster lookups
CREATE INDEX IF NOT EXISTS idx_view_settings_user_id ON public.view_settings(user_id);

-- Add unique constraint for user-level settings
ALTER TABLE public.view_settings ADD CONSTRAINT view_settings_user_unique 
  UNIQUE NULLS NOT DISTINCT (role, module_key, column_key, user_id);

-- Update RLS: allow users to manage their own view settings
CREATE POLICY "Users manage own view_settings"
  ON public.view_settings
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
