from rest_framework import serializers
from django.contrib.auth import get_user_model
from .models import RESTRICTED_ROLES

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = (
            'id', 'email', 'full_name', 'role', 'phone',
            'localite', 'pays_id', 'is_active', 'date_joined',
        )
        read_only_fields = ('id', 'date_joined')


class UserRegisterSerializer(serializers.ModelSerializer):
    """
    Serializer d'auto-inscription publique.
    Les rôles administratifs / de gestion sont interdits à l'auto-inscription.
    Seuls client_direct, client_grossiste, commercial_terrain,
    point_de_vente et boutique sont accessibles sans invitation.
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
        fields = ('email', 'password', 'full_name', 'role', 'phone', 'localite', 'pays_id')
        extra_kwargs = {
            'role': {'required': False},
        }

    def validate_role(self, value):
        if value in RESTRICTED_ROLES or value not in self.ALLOWED_SELF_REGISTER_ROLES:
            raise serializers.ValidationError(
                "Ce rôle ne peut pas être attribué lors de l'auto-inscription. "
                "Contactez un administrateur."
            )
        return value

    def validate(self, attrs):
        # Forcer client_direct si aucun rôle fourni
        attrs.setdefault('role', 'client_direct')
        # Valider le rôle par défaut aussi
        self.validate_role(attrs['role'])
        return attrs

    def create(self, validated_data):
        return User.objects.create_user(**validated_data)
