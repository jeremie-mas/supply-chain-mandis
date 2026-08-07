-- Une expédition est une donnée métier : conserver son opérateur et son horodatage.
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS shipment_transporter text,
  ADD COLUMN IF NOT EXISTS shipped_at timestamptz,
  ADD COLUMN IF NOT EXISTS shipped_by uuid REFERENCES auth.users(id);
