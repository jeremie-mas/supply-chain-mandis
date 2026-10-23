-- =====================================================================
-- SUPPRESSION DES DONNÉES DE DÉMONSTRATION
-- Conserve : produits, pays, utilisateurs/profils, décodeurs (inventaire réel),
--            stock (quantités de l'inventaire initial), tarifs.
-- Supprime  : commandes, paiements, abonnements, vouchers, mouvements de stock
--             liés aux opérations, journaux d'activité, notifications.
-- =====================================================================

BEGIN;

-- 1. Abonnements (référence vouchers)
DELETE FROM public.subscriptions;

-- 2. Paiements (référence orders)
DELETE FROM public.payments;

-- 3. Lignes de commande
DELETE FROM public.order_items;

-- 4. Commandes
DELETE FROM public.orders;

-- 5. Vouchers (après subscriptions pour respecter la FK)
DELETE FROM public.vouchers;

-- 6. Mouvements de stock liés aux opérations
--    On conserve les ajustements initiaux (inventaire réel)
DELETE FROM public.stock_movements
 WHERE type IN ('entree', 'sortie')
    OR (type = 'ajustement' AND raison NOT ILIKE '%inventaire%');

-- 7. Journal d'activité
DELETE FROM public.activity_logs;

-- 8. Notifications
DELETE FROM public.notifications;

COMMIT;

-- Vérification rapide (à dé-commenter si besoin)
-- SELECT 'orders'        AS table_name, COUNT(*) FROM public.orders        UNION ALL
-- SELECT 'payments',                    COUNT(*) FROM public.payments       UNION ALL
-- SELECT 'subscriptions',               COUNT(*) FROM public.subscriptions  UNION ALL
-- SELECT 'vouchers',                    COUNT(*) FROM public.vouchers       UNION ALL
-- SELECT 'stock_movements',             COUNT(*) FROM public.stock_movements UNION ALL
-- SELECT 'activity_logs',               COUNT(*) FROM public.activity_logs  UNION ALL
-- SELECT 'notifications',               COUNT(*) FROM public.notifications;
