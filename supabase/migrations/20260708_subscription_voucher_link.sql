-- Lier les abonnements aux vouchers : 1 abonnement = 1 voucher
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS voucher_id uuid REFERENCES public.vouchers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS voucher_number text;

-- Quand un abonnement est validé (final), le voucher passe à 'utilise'
-- Quand un abonnement est refusé, le voucher revient à 'disponible'
-- (logique gérée côté applicatif dans Subscriptions.tsx)
