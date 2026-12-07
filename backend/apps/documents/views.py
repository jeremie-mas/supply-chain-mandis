"""
Métadonnées des documents. Règles d'accès : documents/policies.py (RLS Supabase).
L'upload et le téléchargement des fichiers arrivent à l'étape A6.
"""
from apps.common.policies import PolicyViewSet

from .models import Document
from .policies import DocumentPolicy
from .serializers import DocumentSerializer


class DocumentViewSet(PolicyViewSet):
    policy = DocumentPolicy()
    serializer_class = DocumentSerializer
    queryset = Document.objects.all()
    http_method_names = ['get', 'post', 'delete', 'head', 'options']  # pas de UPDATE (RLS)
    filterset_fields = ('category', 'pays_id')
    search_fields = ('name',)

    def create_overrides(self):
        user = self.request.user
        return {'uploaded_by': user, 'uploaded_by_name': user.full_name}
