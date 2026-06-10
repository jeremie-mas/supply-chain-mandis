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
