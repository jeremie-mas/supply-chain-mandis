-- =====================================================================
-- Ne conserver que les 3 produits du catalogue :
--   STB-B29H (Décodeur), KIT-PARABOLE (Kit Parabole), VOUCHER (Voucher).
-- À exécuter APRÈS seed_3_produits_globaux.sql.
--
-- Les produits déjà référencés par une commande ne peuvent pas être
-- supprimés (clé étrangère order_items) : on les désactive à la place.
-- Les autres sont supprimés définitivement.
-- =====================================================================

-- 1) Désactiver les produits hors-catalogue déjà liés à une commande
UPDATE public.products
   SET is_active = false, updated_at = now()
 WHERE reference NOT IN ('STB-B29H','KIT-PARABOLE','VOUCHER')
   AND id IN (SELECT DISTINCT product_id FROM public.order_items);

-- 2) Supprimer les produits hors-catalogue non référencés
DELETE FROM public.products
 WHERE reference NOT IN ('STB-B29H','KIT-PARABOLE','VOUCHER')
   AND id NOT IN (SELECT DISTINCT product_id FROM public.order_items);

-- 3) S'assurer que le produit Voucher est générique (formule choisie à la commande)
UPDATE public.products
   SET voucher_formule = NULL, updated_at = now()
 WHERE reference = 'VOUCHER';





-- =====================================================================
-- RESET DU CATALOGUE — repartir d'EXACTEMENT 3 produits globaux.
--   STB-B29H (Décodeur), KIT-PARABOLE (Kit Parabole), VOUCHER (Voucher).
-- Mêmes références pour tous les pays (produits globaux, pays_id = NULL).
--
-- ⚠️ DESTRUCTIF : supprime les lignes de commande (order_items) et les
--    accès produits rattachés aux ANCIENS produits. Réservé à une base de
--    test. À exécuter APRÈS « supabase migration up » (pays_id nullable).
-- =====================================================================

BEGIN;

-- 1) S'assurer que les 3 produits canoniques existent (en global)
INSERT INTO public.products
  (name, reference, category, sous_type, description, prix_achat, prix_vente, unite, colisage, pays_id, is_active)
VALUES
  ('Décodeur STB', 'STB-B29H', 'Décodeur', 'STB',
   'Décodeur New World TV (modèle B29H)', 0, 0, 'carton', '20 décodeurs / carton', NULL, true),
  ('Kit Parabole', 'KIT-PARABOLE', 'Kit Parabole', NULL,
   'Kit parabole complet', 0, 0, 'pièce', NULL, NULL, true),
  ('Voucher', 'VOUCHER', 'Voucher', NULL,
   'Voucher / code promotionnel', 0, 0, 'pièce', NULL, NULL, true)
ON CONFLICT (reference) DO UPDATE
  SET name = EXCLUDED.name, category = EXCLUDED.category, sous_type = EXCLUDED.sous_type,
      unite = EXCLUDED.unite, colisage = EXCLUDED.colisage,
      pays_id = NULL, is_active = true, updated_at = now();

-- 2) Détacher / supprimer les données rattachées aux ANCIENS produits
--    (tout ce qui n'est pas l'un des 3 produits conservés)
DELETE FROM public.order_items
 WHERE product_id NOT IN (
   SELECT id FROM public.products WHERE reference IN ('STB-B29H','KIT-PARABOLE','VOUCHER')
 );

DELETE FROM public.client_product_access
 WHERE product_id NOT IN (
   SELECT id FROM public.products WHERE reference IN ('STB-B29H','KIT-PARABOLE','VOUCHER')
 );

-- 3) Supprimer les anciens produits
--    (le stock est supprimé en cascade ; les décodeurs voient leur product_id mis à NULL)
DELETE FROM public.products
 WHERE reference NOT IN ('STB-B29H','KIT-PARABOLE','VOUCHER');

-- 4) Le produit Voucher est générique (la formule est choisie à la commande)
UPDATE public.products SET voucher_formule = NULL, updated_at = now()
 WHERE reference = 'VOUCHER';

COMMIT;

-- Vérification : doit renvoyer 3 lignes
-- SELECT reference, name, is_active FROM public.products ORDER BY reference;




-- =====================================================================
-- Catalogue : 3 produits globaux (communs à tous les pays, pays_id = NULL).
-- À exécuter APRÈS la migration 20260608150000_products_global.sql.
-- Idempotent : ON CONFLICT (reference) met à jour le produit en global.
-- =====================================================================

INSERT INTO public.products
  (name, reference, category, sous_type, description, prix_achat, prix_vente, unite, colisage, pays_id, is_active)
VALUES
  ('Décodeur STB', 'STB-B29H', 'Décodeur', 'STB',
   'Décodeur New World TV (modèle B29H)', 0, 0, 'carton', '20 décodeurs / carton', NULL, true),
  ('Kit Parabole', 'KIT-PARABOLE', 'Kit Parabole', NULL,
   'Kit parabole complet', 0, 0, 'pièce', NULL, NULL, true),
  ('Voucher', 'VOUCHER', 'Voucher', NULL,
   'Voucher / code promotionnel', 0, 0, 'pièce', NULL, NULL, true)
ON CONFLICT (reference) DO UPDATE
  SET name      = EXCLUDED.name,
      category  = EXCLUDED.category,
      sous_type = EXCLUDED.sous_type,
      unite     = EXCLUDED.unite,
      colisage  = EXCLUDED.colisage,
      pays_id   = NULL,                 -- bascule en produit global
      is_active = true,
      updated_at = now();







-- =====================================================================
-- Import des décodeurs STB (Togo) — 26 cartons × 20 = 520 décodeurs
-- Source : INVENTAIRE DU STOCK STB AVEC LES SN.xlsx
-- Rattache chaque décodeur à son carton (NO) et au produit STB-B29H (si présent).
-- Idempotent : ON CONFLICT (serial_number) DO NOTHING.
-- À exécuter APRÈS update_stock_decodeurs_STB_togo.sql (pour le lien produit).
-- =====================================================================

INSERT INTO public.decoders (serial_number, carton_no, pays_id, product_id, status)
VALUES
  ('B29H2301L21196','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L17115','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L24689','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L21329','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L24584','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L21229','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L24571','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L24960','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L24662','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L03510','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L24626','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L23922','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L16839','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L24562','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L03303','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L21873','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L25004','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L24779','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L24748','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L24506','1584','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L04492','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L04483','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L04608','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L04508','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L04493','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L04564','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L04472','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L04588','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L04481','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L04469','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L10047','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L10009','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L04380','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L09933','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L09932','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L09771','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L09764','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L10111','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L18681','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L10303','0796','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L39928','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42497','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42566','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42498','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42385','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42371','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42363','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42564','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42362','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42386','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42605','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42525','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42404','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42348','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42355','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42609','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L41649','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42396','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42349','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42422','1774','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09448','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L03295','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09392','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09328','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09416','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09304','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L15532','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L10757','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09406','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09443','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L01790','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09382','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09338','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L04371','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09309','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14931','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14876','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14917','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09395','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L14849','0120','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L03293','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L19000','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L03249','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L03284','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L18871','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L03244','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L01030','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L03095','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L03452','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L01715','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L03316','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L01556','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L03504','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L18806','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L01873','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L03514','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L03475','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L18570','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L01791','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2302L01345','0031','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40145','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40160','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40343','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40199','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40792','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40128','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40452','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40600','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40226','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40383','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40120','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L41167','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40359','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40172','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40244','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40137','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40068','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40951','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40349','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40133','2065','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L08240','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L08116','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L09530','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L08239','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L08191','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L08284','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L08249','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L08276','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L08338','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L08297','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L08175','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L10226','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L10227','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L08173','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L08205','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L08155','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L08424','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L09563','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L08124','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L08114','0166','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L29847','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L29819','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L30305','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L29922','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L29958','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L29878','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L29818','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L29848','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L30081','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L29898','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L30634','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L29736','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L42252','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L29758','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L30482','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L29776','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L29916','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L29738','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L29937','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L29881','1289','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L27447','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L27555','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L27465','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L27458','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L27578','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L27476','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L27395','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L27587','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L27561','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L27355','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L27366','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L27581','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L27648','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L27523','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L27345','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22572','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22334','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L27273','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L00608','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L27595','2012','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40056','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40979','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40484','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L39643','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L39645','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40047','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L39633','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L39752','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L39599','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L39596','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L39819','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40049','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L41585','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L41631','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40750','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40083','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40252','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L41592','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L40679','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L41619','2083','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22282','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22284','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22479','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22351','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22468','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22457','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22631','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22353','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22338','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22391','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22340','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22260','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22219','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22310','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22194','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22459','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22717','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22691','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22405','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22492','0724','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22652','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22288','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L09529','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L09520','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L09622','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22693','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L03477','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L09537','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L09608','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22422','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L04292','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L09596','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L19073','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L09527','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L18620','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L09565','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L04270','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L18872','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L09533','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L09586','0802','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L09999','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L10034','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L18704','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L10089','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L10136','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L10104','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22539','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L10073','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L22817','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L10001','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L04333','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L10513','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L10038','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L10446','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L10095','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L21068','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L10112','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L10032','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L10018','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L04015','0795','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L25489','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L25656','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L25440','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L25755','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L25663','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L41451','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L25753','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L38919','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L41367','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L25477','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L25463','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L26434','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L33146','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L32257','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L25376','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L41481','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L41381','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L27186','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L41463','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2301L38243','2046','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L11795','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09683','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L05192','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09603','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L11029','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L03828','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09811','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L02011','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09677','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L01823','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L15591','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09693','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L10802','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L10500','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L03843','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L11131','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L03775','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09625','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L03776','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L03841','0017','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L35515','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42100','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L41733','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L43001','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L41737','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L41714','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L35556','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42312','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42877','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42899','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42438','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42710','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L41729','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L41679','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L41689','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42401','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42093','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42144','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L42352','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L41683','1856','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L43513','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L43181','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L43158','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L43171','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L43239','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L43205','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L39685','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L43156','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L43173','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L43119','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L43165','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L43278','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L43237','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L43249','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L43587','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L40357','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L41900','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L43163','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L39596','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L43750','1836','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33739','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33825','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33811','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33778','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33821','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33797','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33803','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33794','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33791','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33848','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33696','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33699','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33746','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33760','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33751','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33789','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33758','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33736','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33805','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33809','1398','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14273','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L17007','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14168','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14170','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14267','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14251','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14180','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14225','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14559','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14248','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L10817','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14179','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14187','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14204','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14193','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14194','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14575','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14257','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14173','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14220','0326','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L01451','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L06596','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L01396','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L06137','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L01452','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L01422','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L06517','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L01406','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L01539','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L01543','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L06356','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L01457','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L01495','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L01344','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L01504','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L01514','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L06377','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L01385','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L01386','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L01434','0786','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L45032','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L44423','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L45402','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L45387','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L45408','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L45400','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L45410','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L45381','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L45421','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L45637','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L45484','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L45373','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L40458','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L40993','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L45396','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L45333','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L45318','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L45339','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L45388','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34646','1926','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14732','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14720','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14712','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14677','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14785','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L16698','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14726','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14777','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14790','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14723','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14654','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L10767','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14718','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14701','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14755','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L10396','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14708','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14779','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14741','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14770','0317','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33726','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33662','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33668','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33730','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33705','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33703','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33710','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33771','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33720','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33767','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33637','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33674','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33698','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33814','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33671','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33799','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33636','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33641','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33715','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L33679','1399','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34531','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34530','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34524','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34615','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34490','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34452','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34656','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34664','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34669','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34249','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34562','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34450','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34461','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34676','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34655','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34477','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34474','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34560','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34485','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L34467','1441','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L16569','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L19014','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14662','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14661','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14944','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L16574','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14924','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L12132','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L16593','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L16606','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L16555','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L15093','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L16641','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L16611','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L16627','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L16636','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14952','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14982','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L14647','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L16623','0489','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L10334','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L04006','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L10348','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09923','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09843','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L03995','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L03984','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L15413','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09869','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09928','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09850','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L15228','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09836','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L10297','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09876','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09916','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09803','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09860','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09796','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock'),
  ('B29H2201L09845','0114','tg',(SELECT id FROM public.products WHERE reference='STB-B29H'),'en_stock')
ON CONFLICT (serial_number) DO NOTHING;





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






-- =====================================================================
-- Mise à jour du stock — Décodeurs STB (Togo)
-- Source : « INVENTAIRE DU STOCK STB AVEC LES SN.xlsx »
-- Contenu du fichier : 26 cartons × 20 décodeurs = 520 décodeurs (modèle B29H…).
--
-- IMPORTANT : le stock des décodeurs est compté EN CARTONS (cohérent avec
-- les seuils d'alerte de l'application : vigilance ≤150, alerte ≤100, urgence ≤50).
-- On enregistre donc une quantité de 26 cartons.
--
-- À exécuter une fois sur la base (psql / Studio SQL editor).
-- Idempotent : relançable sans créer de doublon de produit ni de stock.
-- =====================================================================

DO $$
DECLARE
  v_product_id uuid;
  v_pays       text    := 'tg';                 -- Togo
  v_reference  text    := 'STB-B29H';           -- ⚠️ adaptez à votre référence réelle si différente
  v_cartons    integer := 26;                   -- 26 cartons (= 520 décodeurs)
BEGIN
  -- 1) Produit décodeur GLOBAL (pays_id NULL) : récupéré par référence, créé sinon
  SELECT id INTO v_product_id
    FROM public.products
   WHERE reference = v_reference;

  IF v_product_id IS NULL THEN
    INSERT INTO public.products
      (name, reference, category, sous_type, description, unite, colisage, pays_id, is_active)
    VALUES
      ('Décodeur STB', v_reference, 'Décodeur', 'STB',
       'Décodeur New World TV (modèle B29H)', 'carton', '20 décodeurs / carton',
       NULL, true)                              -- produit global
    RETURNING id INTO v_product_id;
  ELSE
    -- on s'assure que l'unité et le colisage sont cohérents
    UPDATE public.products
       SET unite = 'carton',
           colisage = '20 décodeurs / carton',
           updated_at = now()
     WHERE id = v_product_id;
  END IF;

  -- 2) Stock = 26 cartons (contrainte UNIQUE(product_id, pays_id))
  INSERT INTO public.stock (product_id, quantite, entrepot, pays_id)
  VALUES (v_product_id, v_cartons, 'Entrepôt principal', v_pays)
  ON CONFLICT (product_id, pays_id)
  DO UPDATE SET quantite = EXCLUDED.quantite,
                updated_at = now();

  -- 3) Mouvement d'ajustement (traçabilité dans l'historique des stocks)
  INSERT INTO public.stock_movements
    (product_id, type, quantite, unite, raison, user_name, pays_id)
  VALUES
    (v_product_id, 'ajustement', v_cartons, 'carton',
     'Inventaire STB : 26 cartons / 520 décodeurs (fichier INVENTAIRE DU STOCK STB AVEC LES SN)',
     'Import inventaire', v_pays);

  RAISE NOTICE 'Stock décodeur STB (Togo) mis à jour : % cartons (520 décodeurs).', v_cartons;
END $$;

-- ---------------------------------------------------------------------
-- NOTE — Kits paraboles : aucun ne figure dans ce fichier (ils se saisissent
-- en nombre simple). Pour mettre à jour leur stock, dupliquez le bloc ci-dessus
-- avec category = 'Kit Parabole', unite = 'pièce', et la quantité voulue.
-- ---------------------------------------------------------------------
