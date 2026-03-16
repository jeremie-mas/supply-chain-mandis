-- Create documents table
CREATE TABLE public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  file_path text NOT NULL,
  file_size integer NOT NULL DEFAULT 0,
  mime_type text,
  category text NOT NULL DEFAULT 'general',
  pays_id text,
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  uploaded_by_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth read documents" ON public.documents FOR SELECT TO authenticated USING (true);

CREATE POLICY "Ops insert documents" ON public.documents FOR INSERT TO authenticated
WITH CHECK (
  has_role(auth.uid(), 'manager_general'::app_role) OR
  has_role(auth.uid(), 'directeur_operations'::app_role) OR
  has_role(auth.uid(), 'responsable_operations_pays'::app_role) OR
  has_role(auth.uid(), 'responsable_logistique'::app_role) OR
  has_role(auth.uid(), 'responsable_ventes'::app_role) OR
  has_role(auth.uid(), 'comptable'::app_role)
);

CREATE POLICY "Admins delete documents" ON public.documents FOR DELETE TO authenticated
USING (
  has_role(auth.uid(), 'manager_general'::app_role) OR
  has_role(auth.uid(), 'directeur_operations'::app_role)
);

INSERT INTO storage.buckets (id, name, public) VALUES ('documents', 'documents', true);

CREATE POLICY "Auth upload documents" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'documents');

CREATE POLICY "Public read documents" ON storage.objects FOR SELECT TO public
USING (bucket_id = 'documents');

CREATE POLICY "Admins delete document files" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'documents' AND (
  EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('manager_general', 'directeur_operations'))
));