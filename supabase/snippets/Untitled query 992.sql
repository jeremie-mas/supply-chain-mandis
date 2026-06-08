-- ============================================================
-- INSERTION UTILISATEURS PDV / GROSSISTES / BOUTIQUES
-- Structure réelle : profiles(id, user_id, email, first_name, last_name, ...)
-- 26 utilisateurs | mot de passe = numéro de téléphone
-- ============================================================

-- ============================================================
-- ÉTAPE 1 : Créer les comptes dans auth.users
-- Supabase ne permet PAS d'insérer dans auth.users via SQL Editor.
-- Utilise le script Node.js fourni séparément (create_auth_users.js)
-- ou le dashboard : Authentication > Users > Add User
-- Les UUIDs ci-dessous DOIVENT correspondre à ceux du script JS.
-- ============================================================

-- ÉTAPE 2 : Insertion dans public.profiles
-- À exécuter APRÈS la création des comptes auth (étape 1)
-- La colonne 'localite' n'existe pas dans profiles — on la met dans last_name si besoin
-- ou ignorer. Ici on ne la stocke pas (pas de colonne disponible).

INSERT INTO public.profiles (id, user_id, email, first_name, last_name, is_active, created_at, updated_at)
VALUES
  ('48c4d485-324a-49eb-b1f1-cf0cf9100c02', '3a08783a-1515-4c9b-8a45-45995a85e7f3', 'missabayouma@gmail.com', 'ETS', 'BLESSED', true, now(), now()),
  ('bf7377b3-c4e6-4294-9a44-9dd310284766', '6b572d95-2545-4598-88e4-a6a03dd2c44b', 'godson.e2d@gmail.com', 'ETS', 'ENFANT DE DIEU', true, now(), now()),
  ('2dd55275-bc0c-4bdf-ba32-87f4829002a8', '00bf503d-acb2-4c10-a953-a3696d871935', 'ablamdegue@gmail.com', 'ETS', 'DEGUE & FILS', true, now(), now()),
  ('b835d223-8ad2-4c75-9630-f00436e52920', '8da562d6-f330-47f4-9045-f3673307b0c4', 'ktekpanime@gmail.com', 'ETS', 'ARISON SERVICE', true, now(), now()),
  ('6f001dd3-2d6e-4aaa-8b83-b79ac82a03f9', 'b21a686a-d40c-48da-ade7-626bedd07e88', 'lawalnw2025@gmail.com', 'ETS', 'LAWAL', true, now(), now()),
  ('7cd51161-4286-4ac9-b4bc-807d7a658e26', 'e696881a-08b5-48cc-b0ec-47bf8eae110d', 'renyrichepin2@gmail.com', 'ETS', 'RANY-LOME', true, now(), now()),
  ('5efb2c81-ad5a-4017-82d8-97e64e7a3e88', '8a143a25-ef74-4a5b-a4b5-f37a32692109', 'sallablessing77@gmail.com', 'ETS', 'PARIS BERCY', true, now(), now()),
  ('b89010de-54fa-4097-9758-69729a221081', '5bc754d6-9637-40e6-8783-166ce542c675', 'komisanvi87@gmail.com', 'ETS', 'HNT', true, now(), now()),
  ('de99c4b6-36fc-4c8a-be48-5d5d977e4e8d', 'a92d8b68-c4bc-4afd-a4e2-9ae2b4c151c3', 'yaoyako84@gmail.com', 'ETS', 'GALAXY', true, now(), now()),
  ('bc85ce59-daa5-4c9a-9518-8010232a203c', '65d8728d-71a9-49ae-bbc5-7103bcc1be85', 'ntiland2010@gmail.com', 'ETS', 'NTIC LAND', true, now(), now()),
  ('7febb050-8c0e-48ed-85d4-44446a903437', '00d8e728-ce87-478e-8c04-5d1e32da4a2b', 'm2dunivtogo2006@gmail.com', 'ETS', 'M2D', true, now(), now()),
  ('c7999c44-1a33-4c71-8895-5eb33ef98f54', 'c88fc6bf-e603-40e1-8a60-d2ee7f370c9d', 'ajyne25@gmail.com', 'ETS', '2E', true, now(), now()),
  ('de6c9b67-8034-4b64-a80e-a8b6e39e1fe7', '36b99066-93a5-4269-853f-a55988ada3d2', 'boutiquehightechstock@gmail.com', 'ETS', 'HIGH TECH STOCK', true, now(), now()),
  ('be55fdba-b1dd-442d-801d-803f9c08b704', 'c9adeea9-5e78-4a92-b3f2-aab953f7158f', 'komlanwilliams@gmail.com', 'INTERPOOL', '', true, now(), now()),
  ('aa778270-7eef-4f1b-862b-012347fa8964', '657899e2-9911-4c7e-9501-d398f610ead2', 'tchassantikassimou@gmail.com', 'TCHASSANTI', '', true, now(), now()),
  ('2f4da2e6-9e45-4733-a21a-e484e0ce913d', '05cc0568-ed81-4068-b0f4-68e1e5fb434a', 'ewognam@gmail.com', 'ETS', 'WOZKA SARL-U', true, now(), now()),
  ('006e0cc5-6632-4bdd-bda0-81f7203b26ac', '56369284-d51f-4f3d-b6b5-d440c403c256', 'woyramxoatakpame@gmail.com', 'ETS', 'WOYRAMXO', true, now(), now()),
  ('5395317c-9048-4ff9-a8f8-e087983b549f', '3fc921b2-9e35-4042-b519-ff944b70bed6', 'eliacehometowou91@gmail.com', 'ETS', 'BLESSING BODY', true, now(), now()),
  ('26d66038-47cb-43d6-a3e7-3f4da1a61e12', '048830d6-367b-4992-ab36-ab44a2dc56b4', 'arifres@gmail.com', 'ETS', 'ARI & FRERES', true, now(), now()),
  ('897e8478-4ce6-4a1a-b49e-2e5e5831668f', 'db86f8b2-3c90-413f-a237-1063861a17d7', 'josephtonou488@gmail.com', 'ETS', 'QVLL', true, now(), now()),
  ('9d7da408-c2bc-45d7-95b8-8f225c2c6e58', '553f033e-01d1-4bf5-8f9b-431e34776640', 'africamandis@gmail.com', 'BOUTIQUE', 'LOME', true, now(), now()),
  ('83708cd6-fce6-4384-8f3c-4a741be82d51', '8142846e-acbe-4a2b-8c4c-ba9f6f2f4199', 'mandis08dq@gmail.com', 'BOUTIQUE', 'ATAKPAME', true, now(), now()),
  ('5edec2be-a81e-4a59-b474-88e0ed5b8d9a', 'e5ffba57-4abd-4a77-b7b2-2d7ae31dac60', 'mandis06sdg@gmail.com', 'BOUTIQUE', 'KPALIME', true, now(), now()),
  ('4bd477ae-85b8-46ce-9c44-271458090361', '385826b4-bf59-4eb4-a76d-339aed53cca8', 'mandis08sdg@gmail.com', 'BOUTIQUE', 'SOTOUBOUA', true, now(), now()),
  ('126cdc7e-2a0e-453f-bd7e-048cb140f4a2', 'c59b2879-622f-4eed-9ea0-2017565e9bc7', 'mandis10sdg@gmail.com', 'BOUTIQUE', 'SOKODE', true, now(), now()),
  ('8b820eed-009f-46a4-8008-459153ee2bb0', '685e681d-0162-4eb3-a1ec-fadc24e6b6d0', 'mandis03sdg@gmail.com', 'BOUTIK', 'KARA', true, now(), now());

-- ÉTAPE 3 : Insertion des rôles dans public.user_roles

INSERT INTO public.user_roles (id, user_id, role)
VALUES
  ('8895e50d-c594-4c78-9bdf-7d7af7059f21', '3a08783a-1515-4c9b-8a45-45995a85e7f3', 'point_de_vente'),
  ('a018d1c4-2f7b-4cea-8b13-a01ecaba37b6', '6b572d95-2545-4598-88e4-a6a03dd2c44b', 'point_de_vente'),
  ('f122913e-1057-4011-9644-112d691e69d5', '00bf503d-acb2-4c10-a953-a3696d871935', 'point_de_vente'),
  ('ba875d29-3120-487c-b6d6-07a54a66006b', '8da562d6-f330-47f4-9045-f3673307b0c4', 'point_de_vente'),
  ('730939bc-a26f-4367-bf3d-06ef8c0152bd', 'b21a686a-d40c-48da-ade7-626bedd07e88', 'point_de_vente'),
  ('f04200dd-337e-4c30-885f-b191a735904f', 'e696881a-08b5-48cc-b0ec-47bf8eae110d', 'point_de_vente'),
  ('63c0baaf-7130-498c-9d34-07d32166112e', '8a143a25-ef74-4a5b-a4b5-f37a32692109', 'point_de_vente'),
  ('f6fb75fd-0a2e-4c6c-8e92-85b53481a8e6', '5bc754d6-9637-40e6-8783-166ce542c675', 'point_de_vente'),
  ('1800c3a0-fe78-4a2e-be45-2e296cc0e91e', 'a92d8b68-c4bc-4afd-a4e2-9ae2b4c151c3', 'point_de_vente'),
  ('67da68e8-f0c4-43db-88bb-92c1948d0431', '65d8728d-71a9-49ae-bbc5-7103bcc1be85', 'point_de_vente'),
  ('5b4c7f78-e95a-437a-bd68-eb5538577afc', '00d8e728-ce87-478e-8c04-5d1e32da4a2b', 'point_de_vente'),
  ('1bd60d85-897d-4405-ba78-aea1755c91c9', 'c88fc6bf-e603-40e1-8a60-d2ee7f370c9d', 'point_de_vente'),
  ('07e14174-5d03-4166-b46b-0cdeeb152a48', '36b99066-93a5-4269-853f-a55988ada3d2', 'point_de_vente'),
  ('b50d2e56-8658-43dc-a9cb-cbe5b22d71ff', 'c9adeea9-5e78-4a92-b3f2-aab953f7158f', 'point_de_vente'),
  ('d1a7554a-47eb-4d47-b470-6396d37fac36', '657899e2-9911-4c7e-9501-d398f610ead2', 'point_de_vente'),
  ('fdb5e2f0-b66f-4b7e-82ad-11a0e43d8121', '05cc0568-ed81-4068-b0f4-68e1e5fb434a', 'client_grossiste'),
  ('8b4bf60a-b85d-4c61-9d69-1aa21ef5e13e', '56369284-d51f-4f3d-b6b5-d440c403c256', 'client_grossiste'),
  ('77588e3e-756e-4209-8bbd-2aa4e0c4f6dd', '3fc921b2-9e35-4042-b519-ff944b70bed6', 'client_grossiste'),
  ('7cec5a5b-da3b-4e66-8c79-c19832e6f56b', '048830d6-367b-4992-ab36-ab44a2dc56b4', 'client_grossiste'),
  ('0e59480c-e962-41a1-89fd-4b9ed57389c7', 'db86f8b2-3c90-413f-a237-1063861a17d7', 'client_grossiste'),
  ('ace66651-fdcf-4588-b4e6-0c8607ad791f', '553f033e-01d1-4bf5-8f9b-431e34776640', 'boutique'),
  ('ba9fe07b-48da-4e19-accd-ea8a8b620c08', '8142846e-acbe-4a2b-8c4c-ba9f6f2f4199', 'boutique'),
  ('d8437c1c-a180-440b-9316-9cfb6335b8e4', 'e5ffba57-4abd-4a77-b7b2-2d7ae31dac60', 'boutique'),
  ('2715924a-ba43-4f13-b294-b0fce1edcbeb', '385826b4-bf59-4eb4-a76d-339aed53cca8', 'boutique'),
  ('13026fa3-66a2-4940-936d-95ea6049e9cd', 'c59b2879-622f-4eed-9ea0-2017565e9bc7', 'boutique'),
  ('26ddb40e-8f18-4102-9f30-5d9eb3b5d46a', '685e681d-0162-4eb3-a1ec-fadc24e6b6d0', 'boutique');

-- ÉTAPE 4 : Vérification
SELECT
  p.first_name || ' ' || p.last_name AS nom,
  p.email,
  r.role,
  p.is_active
FROM public.profiles p
JOIN public.user_roles r ON r.user_id = p.user_id
WHERE r.role IN ('point_de_vente', 'client_grossiste', 'boutique')
ORDER BY r.role, p.first_name;