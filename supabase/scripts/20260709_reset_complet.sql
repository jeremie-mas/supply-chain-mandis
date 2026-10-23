-- =====================================================================
-- RÉINITIALISATION COMPLÈTE DU SYSTÈME
-- ─────────────────────────────────────────────────────────────────────
-- SUPPRIME toutes les données opérationnelles / de démonstration.
-- CONSERVE  :
--   • Comptes utilisateurs  (auth.users, profiles, user_roles)
--   • Configuration         (pays, localities, commercial_zones)
--   • Catalogue produits    (products — 3 articles)
--   • Paramètres            (module_access, view_settings)
--   • Tarifs                (voucher_formule_prices, decoder_role_prices)
-- ─────────────────────────────────────────────────────────────────────
-- À exécuter dans : Supabase Dashboard → SQL Editor → Run
-- =====================================================================

BEGIN;

-- 1. Abonnements (référence vouchers + profiles)
DELETE FROM public.subscriptions;

-- 2. Paiements (référence orders)
DO $$ BEGIN
  DELETE FROM public.payments;
EXCEPTION WHEN undefined_table THEN
  RAISE NOTICE 'Table payments inexistante, ignorée.';
END $$;

-- 3. Lignes de commande (référence orders + products)
DELETE FROM public.order_items;

-- 4. Commandes
DELETE FROM public.orders;

-- 5. Vouchers (après subscriptions)
DELETE FROM public.vouchers;

-- 6. Décodeurs (inventaire physique)
DELETE FROM public.decoders;

-- 7. Mouvements de stock (historique des flux)
DELETE FROM public.stock_movements;

-- 8. Journal d'activité
DELETE FROM public.activity_logs;

-- 9. Notifications
DELETE FROM public.notifications;

-- 10. Documents
DELETE FROM public.documents;

-- 11. Accès produits clients
DELETE FROM public.client_product_access;

-- 12. Stock : remettre toutes les quantités à 0
--     (conserve les lignes par produit/pays, juste remet le compteur à zéro)
UPDATE public.stock
   SET quantite   = 0,
       seuil_min  = 0,
       updated_at = now();

COMMIT;

-- ─────────────────────────────────────────────────────────────────────
-- Vérification post-reset (décommenter pour contrôler)
-- ─────────────────────────────────────────────────────────────────────
-- SELECT 'orders'            AS "Table", COUNT(*) AS "Lignes" FROM public.orders        UNION ALL
-- SELECT 'order_items',                  COUNT(*)             FROM public.order_items    UNION ALL
-- SELECT 'payments',                     COUNT(*)             FROM public.payments        UNION ALL
-- SELECT 'subscriptions',                COUNT(*)             FROM public.subscriptions   UNION ALL
-- SELECT 'vouchers',                     COUNT(*)             FROM public.vouchers        UNION ALL
-- SELECT 'decoders',                     COUNT(*)             FROM public.decoders        UNION ALL
-- SELECT 'stock_movements',              COUNT(*)             FROM public.stock_movements UNION ALL
-- SELECT 'activity_logs',                COUNT(*)             FROM public.activity_logs   UNION ALL
-- SELECT 'notifications',                COUNT(*)             FROM public.notifications   UNION ALL
-- SELECT 'documents',                    COUNT(*)             FROM public.documents       UNION ALL
-- SELECT 'stock (qté totale)',           SUM(quantite)        FROM public.stock
-- ORDER BY 1;
