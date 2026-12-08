"""
Tests du stockage de fichiers (apps/documents/storage.py), règles des buckets Supabase.
"""
import shutil
import tempfile
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework.test import APITestCase

User = get_user_model()
TMP = tempfile.mkdtemp(prefix='mandis-files-')


@override_settings(STORAGES={
    'default': {'BACKEND': 'django.core.files.storage.FileSystemStorage'},
    'staticfiles': {'BACKEND': 'django.contrib.staticfiles.storage.StaticFilesStorage'},
    'files': {'BACKEND': 'django.core.files.storage.FileSystemStorage', 'OPTIONS': {'location': TMP}},
})
class StorageTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.boutique = User.objects.create_user(email='b@test.dev', password='x-123456', role='boutique')
        cls.comptable = User.objects.create_user(email='c@test.dev', password='x-123456', role='comptable')
        cls.manager = User.objects.create_user(email='m@test.dev', password='x-123456', role='manager_general')

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TMP, ignore_errors=True)

    def setUp(self):
        from django.core.files.storage import storages
        storages._storages.pop('files', None)  # prend en compte override_settings

    def upload(self, user, bucket, key, content=b'contenu', upsert=False):
        self.client.force_authenticate(user)
        headers = {'HTTP_X_UPSERT': 'true'} if upsert else {}
        return self.client.post(f'/storage/v1/object/{bucket}/{key}',
                                {'file': SimpleUploadedFile('f.txt', content)}, format='multipart', **headers)

    def test_documents_envoi_lien_signe_et_suppression(self):
        self.assertEqual(self.upload(self.boutique, 'documents', 'deliveries/photo.txt').status_code, 200)
        # Même chemin sans x-upsert : conflit ; avec x-upsert : pas de policy UPDATE sur documents
        self.assertEqual(self.upload(self.boutique, 'documents', 'deliveries/photo.txt').status_code, 409)
        self.assertEqual(self.upload(self.boutique, 'documents', 'deliveries/photo.txt', upsert=True).status_code, 403)

        signed = self.client.post('/storage/v1/object/sign/documents/deliveries/photo.txt', {'expiresIn': 60},
                                  format='json')
        self.assertEqual(signed.status_code, 200)
        self.client.force_authenticate(None)
        download = self.client.get('/storage/v1' + signed.json()['signedURL'])
        self.assertEqual(b''.join(download.streaming_content), b'contenu')
        forged = self.client.get('/storage/v1/object/sign/documents/deliveries/photo.txt?token=faux')
        self.assertEqual(forged.status_code, 400)

        # Suppression : ignorée sans erreur pour un rôle non autorisé
        self.client.force_authenticate(self.boutique)
        response = self.client.delete('/storage/v1/object/documents', {'prefixes': ['deliveries/photo.txt']},
                                      format='json')
        self.assertEqual(response.json(), [])
        self.client.force_authenticate(self.manager)
        response = self.client.delete('/storage/v1/object/documents', {'prefixes': ['deliveries/photo.txt']},
                                      format='json')
        self.assertEqual(len(response.json()), 1)

    def test_lien_signe_expire(self):
        self.upload(self.boutique, 'documents', 'a.txt')
        signed = self.client.post('/storage/v1/object/sign/documents/a.txt', {'expiresIn': 60}, format='json')
        with mock.patch('django.core.signing.time.time', return_value=10 ** 11):
            expired = self.client.get('/storage/v1' + signed.json()['signedURL'])
        self.assertEqual(expired.status_code, 400)

    def test_avatars_dans_son_dossier_et_publics(self):
        own = f'{self.boutique.pk}/avatar.png'
        self.assertEqual(self.upload(self.boutique, 'avatars', own).status_code, 200)
        self.assertEqual(self.upload(self.boutique, 'avatars', own, b'v2', upsert=True).status_code, 200)
        self.assertEqual(self.upload(self.boutique, 'avatars', f'{self.manager.pk}/avatar.png').status_code, 403)
        self.client.force_authenticate(None)
        public = self.client.get(f'/storage/v1/object/public/avatars/{own}')
        self.assertEqual(b''.join(public.streaming_content), b'v2')
        self.assertEqual(self.client.get('/storage/v1/object/public/documents/a.txt').status_code, 404)

    def test_photos_d_abonnement_reservees_aux_roles_terrain(self):
        self.assertEqual(self.upload(self.comptable, 'subscriptions', 'p.jpg').status_code, 403)
        self.assertEqual(self.upload(self.boutique, 'subscriptions', 'p.jpg').status_code, 200)

    def test_chemins_hors_du_bucket_refuses(self):
        for key in ('../secret.txt', 'a/../../b.txt'):
            response = self.upload(self.boutique, 'documents', key)
            self.assertIn(response.status_code, (400, 404), key)
        self.assertEqual(self.upload(self.boutique, 'inconnu', 'a.txt').status_code, 404)
