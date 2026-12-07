from django.contrib.auth import get_user_model
from apps.common.serializers import SupabaseModelSerializer

from .models import ModuleAccess, ViewSetting

User = get_user_model()

# Champs de profil exposés (équivalent de public.profiles + rôle)
USER_FIELDS = (
    'id', 'email', 'first_name', 'last_name', 'role', 'pays_id', 'phone',
    'localite', 'avatar_url', 'is_active', 'created_at', 'updated_at',
)


class UserSerializer(SupabaseModelSerializer):
    class Meta:
        model = User
        fields = USER_FIELDS
        read_only_fields = ('id', 'created_at', 'updated_at')


class ModuleAccessSerializer(SupabaseModelSerializer):
    class Meta:
        model = ModuleAccess
        fields = '__all__'


class ViewSettingSerializer(SupabaseModelSerializer):
    class Meta:
        model = ViewSetting
        fields = '__all__'


class UserRoleSerializer(SupabaseModelSerializer):
    """user_roles : seule la colonne role se modifie."""
    class Meta:
        model = User
        fields = ('id', 'role')
        read_only_fields = ('id',)
