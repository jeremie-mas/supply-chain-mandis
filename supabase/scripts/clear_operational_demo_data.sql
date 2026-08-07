-- Purge des données opérationnelles de démonstration.
-- Ne supprime pas les comptes, rôles, pays, localités, catalogue, tarifs ni stock initial.
-- Exécuter uniquement après sauvegarde dans Supabase SQL Editor.

BEGIN;

SELECT set_config('app.confirm_demo_cleanup', 'YES', true);

DO $$
BEGIN
  IF current_setting('app.confirm_demo_cleanup', true) <> 'YES' THEN
    RAISE EXCEPTION 'Purge annulée : confirmation explicite requise.';
  END IF;
END $$;

-- Les dépendances doivent être supprimées avant les commandes.
DELETE FROM public.subscriptions;
DELETE FROM public.order_items;
DELETE FROM public.orders;
DELETE FROM public.vouchers;
DELETE FROM public.stock_movements;
DELETE FROM public.activity_logs;
DELETE FROM public.notifications;
DELETE FROM public.documents;
DELETE FROM public.client_product_access;

COMMIT;
