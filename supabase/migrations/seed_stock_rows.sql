-- =====================================================================
-- Lignes de stock pour que les produits physiques apparaissent dans Stocks.
-- Crée une ligne de stock par pays pour le Décodeur et le Kit Parabole
-- (quantité 0 par défaut, à ajuster). Idempotent.
--
-- Le Voucher n'est PAS géré ici : son stock réel = table `vouchers`
-- (compté côté app comme « vouchers disponibles »).
--
-- À exécuter APRÈS seed_3_produits_globaux.sql / reset_catalog_to_3.sql.
-- Ne touche pas au stock décodeur Togo existant (26 cartons) grâce au
-- ON CONFLICT DO NOTHING.
-- =====================================================================

INSERT INTO public.stock (product_id, quantite, entrepot, pays_id)
SELECT p.id, 0, 'Entrepôt principal', pays.id
FROM public.products p
CROSS JOIN public.pays
WHERE p.reference IN ('STB-B29H', 'KIT-PARABOLE')
ON CONFLICT (product_id, pays_id) DO NOTHING;
