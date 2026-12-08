"""
Stockage de fichiers : équivalent Django de Supabase Storage (buckets avatars, documents,
subscriptions), avec les mêmes chemins d'API que celle-ci (/storage/v1/object/...).

  POST   /storage/v1/object/<bucket>/<chemin>          envoi (en-tête x-upsert: true pour remplacer)
  DELETE /storage/v1/object/<bucket>   {prefixes: []} suppression
  POST   /storage/v1/object/sign/<bucket>/<chemin>     lien signé temporaire {expiresIn}
  GET    /storage/v1/object/sign/<bucket>/<chemin>?token=…   téléchargement par lien signé
  GET    /storage/v1/object/public/<bucket>/<chemin>   bucket public (avatars)

Règles d'accès = policies de storage.objects dans Supabase (voir BUCKETS). Les fichiers sont
écrits dans le stockage `files` de settings.STORAGES (disque en local : FILES_ROOT/<bucket>/…),
remplaçable en production par django-storages sans changer ce code.
"""
import mimetypes
import posixpath

from django.core import signing
from django.core.files.storage import storages
from django.http import FileResponse, Http404
from rest_framework import permissions, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.policies import has_role

MAX_FILE_SIZE = 50 * 1024 * 1024  # limite par défaut de Supabase Storage
SIGNING_SALT = 'storage.signed-url'


def _owns_folder(user, key):
    """(auth.uid())::text = (storage.foldername(name))[1]"""
    return bool(user and user.is_authenticated) and key.split('/')[0] == str(user.pk)


# bucket → règles (lecture, envoi, remplacement, suppression), d'après les policies Supabase
BUCKETS = {
    'avatars': {
        'public': True,
        'insert': _owns_folder,
        'update': _owns_folder,
        'delete': _owns_folder,
    },
    'documents': {
        'public': False,
        'select': lambda user, key: user.is_authenticated,
        'insert': lambda user, key: user.is_authenticated,
        'delete': lambda user, key: has_role(user, 'manager_general', 'directeur_operations'),
    },
    'subscriptions': {
        'public': False,
        'select': lambda user, key: user.is_authenticated,
        'insert': lambda user, key: has_role(user, 'point_de_vente', 'boutique', 'commercial_terrain', 'vendeur',
                                             'manager_general', 'administrateur'),
    },
}


def allowed(bucket, action, user, key):
    rule = BUCKETS[bucket].get(action)
    return bool(rule and rule(user, key))


def error(status_code, message, code=None):
    return Response({'statusCode': str(status_code), 'error': code or message, 'message': message},
                    status=status_code)


def clean_key(key):
    """Chemin relatif sûr à l'intérieur du bucket."""
    key = (key or '').replace('\\', '/').strip('/')
    normalized = posixpath.normpath(key)
    if not key or normalized.startswith('..') or normalized != key or normalized == '.':
        return None
    return normalized


def files_storage():
    return storages['files']


def storage_name(bucket, key):
    return f'{bucket}/{key}'


class BucketView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def bucket_or_404(self, bucket):
        if bucket not in BUCKETS:
            raise Http404


class ObjectView(BucketView):
    """Envoi d'un fichier (champ multipart `file`)."""

    def post(self, request, bucket, key):
        self.bucket_or_404(bucket)
        key = clean_key(key)
        if key is None:
            return error(400, 'Invalid key', 'InvalidKey')
        upload = request.FILES.get('file') or next(iter(request.FILES.values()), None)
        if upload is None:
            return error(400, 'Aucun fichier reçu.', 'InvalidRequest')
        if upload.size > MAX_FILE_SIZE:
            return error(413, 'The object exceeded the maximum allowed size', 'Payload too large')

        name = storage_name(bucket, key)
        exists = files_storage().exists(name)
        upsert = request.headers.get('x-upsert', '').lower() == 'true'
        if exists and not upsert:
            return error(409, 'The resource already exists', 'Duplicate')
        if not allowed(bucket, 'update' if exists else 'insert', request.user, key):
            return error(403, 'new row violates row-level security policy', 'Unauthorized')
        if exists:
            files_storage().delete(name)
        saved = files_storage().save(name, upload)
        if saved != name:  # envoi concurrent sur le même chemin
            files_storage().delete(saved)
            return error(409, 'The resource already exists', 'Duplicate')
        return Response({'Key': f'{bucket}/{key}', 'path': key}, status=status.HTTP_200_OK)


class RemoveView(BucketView):
    """Suppression : les fichiers non autorisés sont ignorés sans erreur (comme la RLS)."""

    def delete(self, request, bucket):
        self.bucket_or_404(bucket)
        prefixes = request.data.get('prefixes') if isinstance(request.data, dict) else None
        if not isinstance(prefixes, list):
            return error(400, 'prefixes doit être une liste', 'InvalidRequest')
        removed = []
        for raw in prefixes:
            key = clean_key(str(raw))
            if key is None or not allowed(bucket, 'delete', request.user, key):
                continue
            name = storage_name(bucket, key)
            if files_storage().exists(name):
                files_storage().delete(name)
                removed.append({'name': key, 'bucket_id': bucket})
        return Response(removed)


def file_response(bucket, key):
    name = storage_name(bucket, key)
    if not files_storage().exists(name):
        raise Http404
    content_type = mimetypes.guess_type(key)[0] or 'application/octet-stream'
    response = FileResponse(files_storage().open(name, 'rb'), content_type=content_type)
    response['Content-Disposition'] = f'inline; filename="{posixpath.basename(key)}"'
    return response


class SignView(BucketView):
    """Lien signé : création (POST, authentifié) puis téléchargement (GET, avec le jeton)."""

    def get_permissions(self):
        return [permissions.AllowAny()] if self.request.method == 'GET' else super().get_permissions()

    def post(self, request, bucket, key):
        self.bucket_or_404(bucket)
        key = clean_key(key)
        if key is None:
            return error(400, 'Invalid key', 'InvalidKey')
        if not (BUCKETS[bucket]['public'] or allowed(bucket, 'select', request.user, key)) \
                or not files_storage().exists(storage_name(bucket, key)):
            return error(400, 'Object not found', 'not_found')  # Supabase ne distingue pas les deux cas
        try:
            expires_in = max(1, int((request.data or {}).get('expiresIn', 60)))
        except (TypeError, ValueError):
            return error(400, 'expiresIn invalide', 'InvalidRequest')
        token = signing.dumps({'b': bucket, 'k': key, 'e': expires_in}, salt=SIGNING_SALT)
        return Response({'signedURL': f'/object/sign/{bucket}/{key}?token={token}'})

    def get(self, request, bucket, key):
        self.bucket_or_404(bucket)
        token = request.query_params.get('token', '')
        try:
            data = signing.loads(token, salt=SIGNING_SALT, max_age=None)
            data = signing.loads(token, salt=SIGNING_SALT, max_age=data['e'])
        except (signing.BadSignature, KeyError, TypeError):
            return error(400, 'Invalid or expired signature', 'InvalidSignature')
        if data.get('b') != bucket or data.get('k') != key:
            return error(400, 'Invalid signature', 'InvalidSignature')
        return file_response(bucket, key)


class PublicView(BucketView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, bucket, key):
        self.bucket_or_404(bucket)
        key = clean_key(key)
        if key is None or not BUCKETS[bucket]['public']:
            raise Http404
        return file_response(bucket, key)
