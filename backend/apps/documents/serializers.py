from apps.common.serializers import SupabaseModelSerializer

from .models import Document


class DocumentSerializer(SupabaseModelSerializer):
    class Meta:
        model = Document
        fields = '__all__'
        read_only_fields = ('uploaded_by', 'uploaded_by_name')
