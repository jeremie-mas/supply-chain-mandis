"""
Tests de l'étape A2 : chaque fonction d'authentification Supabase utilisée par le front a
son équivalent Django, avec le même comportement.
"""
import re

import bcrypt
from django.contrib.auth import get_user_model
from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APITestCase

from apps.catalog.models import Pays

from .passwords import django_password_from_supabase

User = get_user_model()
PASSWORD = 'Mandis-2026!'


@override_settings(FRONTEND_URL='http://front.test')
class AuthTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.tg = Pays.objects.create(id='tg', nom='Togo', code='TG')
        cls.admin = User.objects.create_user(email='admin@test.dev', password=PASSWORD, role='administrateur')
        cls.auditor = User.objects.create_user(email='audit@test.dev', password=PASSWORD, role='audit_controle')
        cls.client_user = User.objects.create_user(
            email='client@test.dev', password=PASSWORD, role='client_direct', pays=cls.tg,
        )

    def setUp(self):
        cache.clear()  # remet à zéro la limitation de débit entre les tests

    def login(self, email, password=PASSWORD):
        return self.client.post('/api/v1/auth/token/', {'email': email, 'password': password})

    @staticmethod
    def link_params(message):
        uid, token = re.search(r'reset-password\?uid=([^&\s]+)&token=([^\s]+)', message.body).groups()
        return uid, token

    # ---- connexion / session

    def test_connexion_renvoie_jetons_et_profil(self):
        response = self.login('CLIENT@test.dev')  # insensible à la casse, comme Supabase
        self.assertEqual(response.status_code, 200, response.data)
        self.assertIn('access', response.data)
        self.assertIn('refresh', response.data)
        self.assertEqual(response.data['user']['role'], 'client_direct')
        self.assertEqual(response.data['user']['pays_id'], 'tg')

    def test_mauvais_mot_de_passe_refuse(self):
        self.assertEqual(self.login('client@test.dev', 'faux').status_code, 401)

    def test_deconnexion_invalide_le_jeton_de_rafraichissement(self):
        tokens = self.login('client@test.dev').data
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        self.assertEqual(self.client.post('/api/v1/auth/logout/', {'refresh': tokens['refresh']}).status_code, 205)
        refreshed = self.client.post('/api/v1/auth/token/refresh/', {'refresh': tokens['refresh']})
        self.assertEqual(refreshed.status_code, 401)

    def test_rafraichissement_fait_tourner_le_jeton(self):
        tokens = self.login('client@test.dev').data
        first = self.client.post('/api/v1/auth/token/refresh/', {'refresh': tokens['refresh']})
        self.assertEqual(first.status_code, 200)
        self.assertIn('refresh', first.data)
        # L'ancien jeton ne sert plus après rotation
        again = self.client.post('/api/v1/auth/token/refresh/', {'refresh': tokens['refresh']})
        self.assertEqual(again.status_code, 401)

    # ---- inscription

    def test_inscription_toujours_client_direct(self):
        response = self.client.post('/api/v1/auth/register/', {
            'email': 'Nouveau@Test.dev', 'password': PASSWORD, 'first_name': 'Awa', 'last_name': 'K.',
            'role': 'administrateur',  # ignoré, comme avec le trigger handle_new_user
        })
        self.assertEqual(response.status_code, 201, response.data)
        user = User.objects.get(email='nouveau@test.dev')
        self.assertEqual(user.role, 'client_direct')
        self.assertEqual(user.first_name, 'Awa')

    def test_inscription_email_deja_pris(self):
        response = self.client.post('/api/v1/auth/register/', {'email': 'client@test.dev', 'password': PASSWORD})
        self.assertEqual(response.status_code, 400)

    def test_inscription_mot_de_passe_trop_court(self):
        response = self.client.post('/api/v1/auth/register/', {'email': 'x@test.dev', 'password': 'abc'})
        self.assertEqual(response.status_code, 400)

    # ---- mots de passe

    def test_reinitialisation_complete(self):
        response = self.client.post('/api/v1/auth/password/reset/', {'email': 'client@test.dev'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn('http://front.test/reset-password?uid=', mail.outbox[0].body)
        uid, token = self.link_params(mail.outbox[0])

        confirm = self.client.post('/api/v1/auth/password/reset/confirm/', {
            'uid': uid, 'token': token, 'password': 'Nouveau-Mdp-42',
        })
        self.assertEqual(confirm.status_code, 200, confirm.data)
        self.assertEqual(self.login('client@test.dev', 'Nouveau-Mdp-42').status_code, 200)
        # Le lien ne sert qu'une fois
        reuse = self.client.post('/api/v1/auth/password/reset/confirm/', {
            'uid': uid, 'token': token, 'password': 'Encore-Autre-43',
        })
        self.assertEqual(reuse.status_code, 400)

    def test_reinitialisation_email_inconnu_ne_revele_rien(self):
        response = self.client.post('/api/v1/auth/password/reset/', {'email': 'inconnu@test.dev'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 0)

    def test_changement_de_mot_de_passe(self):
        self.client.force_authenticate(self.client_user)
        response = self.client.post('/api/v1/auth/me/password/', {'password': 'Autre-Mdp-77'})
        self.assertEqual(response.status_code, 200, response.data)
        self.client.force_authenticate(None)
        self.assertEqual(self.login('client@test.dev', 'Autre-Mdp-77').status_code, 200)

    def test_profil_ne_peut_pas_changer_son_role_ni_son_pays(self):
        self.client.force_authenticate(self.client_user)
        response = self.client.patch('/api/v1/auth/me/', {'role': 'administrateur', 'pays_id': None, 'phone': '90000000'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.client_user.refresh_from_db()
        self.assertEqual(self.client_user.role, 'client_direct')
        self.assertEqual(self.client_user.pays_id, 'tg')
        self.assertEqual(self.client_user.phone, '90000000')

    # ---- administration (edge functions admin-*)

    def test_admin_cree_un_compte(self):
        self.client.force_authenticate(self.admin)
        response = self.client.post('/api/v1/auth/admin/create-user/', {
            'email': 'vendeur@test.dev', 'password': PASSWORD, 'firstName': 'Kofi', 'lastName': 'A.',
            'role': 'vendeur', 'paysId': 'tg',
        }, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.data['success'])
        user = User.objects.get(pk=response.data['userId'])
        self.assertEqual((user.role, user.pays_id, user.first_name), ('vendeur', 'tg', 'Kofi'))
        self.client.force_authenticate(None)
        self.assertEqual(self.login('vendeur@test.dev').status_code, 200)

    def test_admin_invite_un_utilisateur(self):
        self.client.force_authenticate(self.admin)
        response = self.client.post('/api/v1/auth/admin/invite-user/', {
            'email': 'invite@test.dev', 'firstName': 'Ama', 'role': 'comptable', 'paysId': 'tg',
        }, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        user = User.objects.get(email='invite@test.dev')
        self.assertFalse(user.has_usable_password())
        self.assertEqual(len(mail.outbox), 1)

        uid, token = self.link_params(mail.outbox[0])
        self.client.force_authenticate(None)
        confirm = self.client.post('/api/v1/auth/password/reset/confirm/', {
            'uid': uid, 'token': token, 'password': 'Choisi-Par-Ama-1',
        })
        self.assertEqual(confirm.status_code, 200, confirm.data)
        self.assertEqual(self.login('invite@test.dev', 'Choisi-Par-Ama-1').status_code, 200)

    def test_admin_met_a_jour_et_desactive(self):
        tokens = self.login('client@test.dev').data
        self.client.force_authenticate(self.admin)
        response = self.client.post('/api/v1/auth/admin/update-user/', {
            'userId': str(self.client_user.id), 'firstName': 'Yao', 'lastName': 'B.',
            'role': 'boutique', 'paysId': 'tg', 'isActive': False,
        }, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.client_user.refresh_from_db()
        self.assertEqual((self.client_user.role, self.client_user.is_active), ('boutique', False))

        # Compte désactivé : connexion refusée et jeton déjà émis rejeté
        self.client.force_authenticate(None)
        self.assertEqual(self.login('client@test.dev').status_code, 401)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        self.assertEqual(self.client.get('/api/v1/auth/me/').status_code, 401)

    def test_administration_reservee(self):
        payload = {'email': 'x@test.dev', 'password': PASSWORD, 'role': 'administrateur'}
        for user in (self.client_user, self.auditor):  # audit_controle : lecture seule
            self.client.force_authenticate(user)
            response = self.client.post('/api/v1/auth/admin/create-user/', payload, format='json')
            self.assertEqual(response.status_code, 403)
        self.assertFalse(User.objects.filter(email='x@test.dev').exists())

    def test_admin_role_inconnu_refuse(self):
        self.client.force_authenticate(self.admin)
        response = self.client.post('/api/v1/auth/admin/create-user/', {
            'email': 'y@test.dev', 'password': PASSWORD, 'role': 'super_admin',
        }, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('error', response.data)


class SupabasePasswordTests(APITestCase):
    def test_mot_de_passe_supabase_reconnu_puis_converti(self):
        # Hash au format de auth.users.encrypted_password ($2a$, coût 10)
        supabase_hash = bcrypt.hashpw(b'Ancien-Mdp-Supabase', bcrypt.gensalt(10, prefix=b'2a')).decode()
        user = User.objects.create(email='ancien@test.dev', role='client_direct')
        user.password = django_password_from_supabase(supabase_hash)
        user.save()

        response = self.client.post('/api/v1/auth/token/', {'email': 'ancien@test.dev', 'password': 'Ancien-Mdp-Supabase'})
        self.assertEqual(response.status_code, 200, response.data)
        user.refresh_from_db()
        self.assertTrue(user.password.startswith('pbkdf2_sha256$'))  # converti à la connexion

    def test_compte_sans_hash_exploitable(self):
        self.assertFalse(User(password=django_password_from_supabase(None)).has_usable_password())
        self.assertFalse(User(password=django_password_from_supabase('')).has_usable_password())
