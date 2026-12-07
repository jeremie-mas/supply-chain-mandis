"""
Métadonnées des documents. L'upload et le téléchargement des fichiers arrivent à l'étape A6.
"""
from rest_framework import viewsets

from apps.accounts.permissions import GLOBAL_ROLES, IsAuthenticatedWithRole

from .models import Document
from .serializers import DocumentSerializer


class DocumentViewSet(viewsets.ModelViewSet):
    serializer_class = DocumentSerializer
    permission_classes = [IsAuthenticatedWithRole]
    filterset_fields = ('category', 'pays_id')
    search_fields = ('name',)

    def get_queryset(self):
        user = self.request.user
        qs = Document.objects.all()
        if user.role in GLOBAL_ROLES:
            return qs
        return qs.filter(pays_id=user.pays_id) if user.pays_id else qs.filter(uploaded_by=user)

    def perform_create(self, serializer):
        user = self.request.user
        serializer.save(uploaded_by=user, uploaded_by_name=user.full_name)
