from django.contrib.auth import get_user_model
from rest_framework import serializers

from apps.common.serializers import SupabaseModelSerializer

from .models import RESTRICTED_ROLES, ModuleAccess, ViewSetting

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


class UserRegisterSerializer(SupabaseModelSerializer):
    """
    Auto-inscription publique : seuls les rôles client / terrain sont accessibles
    sans invitation.
    """
    password = serializers.CharField(write_only=True, min_length=6)

    ALLOWED_SELF_REGISTER_ROLES = {
        'client_direct',
        'client_grossiste',
        'commercial_terrain',
        'point_de_vente',
        'boutique',
    }

    class Meta:
        model = User
        fields = ('email', 'password', 'first_name', 'last_name', 'role', 'phone', 'localite', 'pays_id')
        extra_kwargs = {'role': {'required': False}}

    def validate_role(self, value):
        if value in RESTRICTED_ROLES or value not in self.ALLOWED_SELF_REGISTER_ROLES:
            raise serializers.ValidationError(
                "Ce rôle ne peut pas être attribué lors de l'auto-inscription. "
                "Contactez un administrateur."
            )
        return value

    def validate(self, attrs):
        attrs.setdefault('role', 'client_direct')
        self.validate_role(attrs['role'])
        return attrs

    def create(self, validated_data):
        return User.objects.create_user(**validated_data)


class ModuleAccessSerializer(SupabaseModelSerializer):
    class Meta:
        model = ModuleAccess
        fields = '__all__'


class ViewSettingSerializer(SupabaseModelSerializer):
    class Meta:
        model = ViewSetting
        fields = '__all__'
