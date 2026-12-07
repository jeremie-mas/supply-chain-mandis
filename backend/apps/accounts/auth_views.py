"""
Authentification : équivalents Django de Supabase Auth et des edge functions admin-*.

| Supabase (front)                        | Django                                   |
|-----------------------------------------|------------------------------------------|
| auth.signInWithPassword                 | POST /auth/token/                        |
| auth.getSession / refresh automatique   | POST /auth/token/refresh/                |
| auth.signOut                            | POST /auth/logout/                       |
| auth.signUp (+ trigger handle_new_user) | POST /auth/register/                     |
| auth.resetPasswordForEmail              | POST /auth/password/reset/               |
| page /reset-password + auth.updateUser  | POST /auth/password/reset/confirm/       |
| auth.updateUser({ password })           | POST /auth/me/password/                  |
| functions admin-create-user             | POST /auth/admin/create-user/            |
| functions admin-invite-user             | POST /auth/admin/invite-user/            |
| functions admin-update-user             | POST /auth/admin/update-user/            |

Les trois endpoints admin acceptent les mêmes corps JSON (camelCase) et renvoient les mêmes
réponses ({ success, userId } ou { error }) que les edge functions.
"""
import uuid

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from rest_framework import permissions, serializers, status
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from apps.catalog.models import Pays

from .emails import send_invitation_email, send_password_reset_email
from .models import ROLES
from .serializers import UserSerializer

User = get_user_model()

# Rôles autorisés à gérer les comptes (edge functions admin-* ; les rôles « manager_pays »
# et « superviseur_regional » cités dans admin-create-user n'existent pas dans app_role).
USER_ADMIN_ROLES = {'administrateur', 'manager_general', 'directeur_operations'}


class IsUserAdmin(permissions.BasePermission):
    message = 'Accès refusé — rôle insuffisant'

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role in USER_ADMIN_ROLES)


class AuthRateThrottle(AnonRateThrottle):
    """Limite les tentatives sur les endpoints publics sensibles (connexion, reset)."""
    scope = 'auth'
    rate = '20/min'


def _password_errors(password, user=None):
    try:
        validate_password(password, user)
    except DjangoValidationError as exc:
        return list(exc.messages)
    return []


def _error(message, code=status.HTTP_400_BAD_REQUEST):
    return Response({'error': message}, status=code)


# --------------------------------------------------------------------------- connexion

class LoginSerializer(TokenObtainPairSerializer):
    """Connexion par email ; la réponse contient aussi le profil (évite un appel à /me)."""

    def validate(self, attrs):
        attrs[self.username_field] = (attrs.get(self.username_field) or '').strip().lower()
        data = super().validate(attrs)
        data['user'] = UserSerializer(self.user).data
        return data


class LoginView(TokenObtainPairView):
    serializer_class = LoginSerializer
    throttle_classes = [AuthRateThrottle]


class LogoutView(APIView):
    """Invalide le jeton de rafraîchissement (le jeton d'accès expire seul, sous 1 h)."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        refresh = request.data.get('refresh')
        if not refresh:
            return _error('Le jeton de rafraîchissement (refresh) est requis')
        try:
            token = RefreshToken(refresh)
            if str(token.get('user_id')) != str(request.user.id):
                return _error('Jeton invalide')
            token.blacklist()
        except TokenError:
            pass  # Déjà expiré ou invalidé : la déconnexion est acquise
        return Response(status=status.HTTP_205_RESET_CONTENT)


# --------------------------------------------------------------------------- inscription

class RegisterSerializer(serializers.Serializer):
    """Comme le trigger Supabase handle_new_user : tout nouveau compte est client_direct."""
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)
    first_name = serializers.CharField(required=False, allow_blank=True, default='')
    last_name = serializers.CharField(required=False, allow_blank=True, default='')

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError('Un compte existe déjà avec cet email.')
        return value

    def validate_password(self, value):
        errors = _password_errors(value)
        if errors:
            raise serializers.ValidationError(errors)
        return value

    def create(self, validated_data):
        return User.objects.create_user(role='client_direct', **validated_data)


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [AuthRateThrottle]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)


# --------------------------------------------------------------------------- mots de passe

class PasswordResetRequestView(APIView):
    """
    Envoie un lien de réinitialisation. Répond toujours 200, que l'email existe ou non,
    pour ne pas révéler quels comptes existent.
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [AuthRateThrottle]

    def post(self, request):
        email = (request.data.get('email') or '').strip().lower()
        if not email:
            return _error("L'email est requis")
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user:
            send_password_reset_email(user)
        return Response({'success': True})


def _user_from_uid(uid):
    try:
        return User.objects.get(pk=force_str(urlsafe_base64_decode(uid)))
    except (TypeError, ValueError, OverflowError, User.DoesNotExist, DjangoValidationError):
        return None


class PasswordResetConfirmView(APIView):
    """Définit le mot de passe depuis le lien reçu par email (réinitialisation ou invitation)."""
    permission_classes = [permissions.AllowAny]
    throttle_classes = [AuthRateThrottle]

    def post(self, request):
        uid, token, password = (request.data.get(k) or '' for k in ('uid', 'token', 'password'))
        user = _user_from_uid(uid) if uid else None
        if not user or not user.is_active or not default_token_generator.check_token(user, token):
            return _error('Lien invalide ou expiré. Refaites une demande de réinitialisation.')
        errors = _password_errors(password, user)
        if errors:
            return _error(' '.join(errors))
        user.set_password(password)
        user.save(update_fields=['password', 'updated_at'])
        return Response({'success': True})


class ChangePasswordView(APIView):
    """Équivalent de auth.updateUser({ password }) pour l'utilisateur connecté."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        password = request.data.get('password') or ''
        errors = _password_errors(password, request.user)
        if errors:
            return _error(' '.join(errors))
        request.user.set_password(password)
        request.user.save(update_fields=['password', 'updated_at'])
        return Response({'success': True})


# --------------------------------------------------------------------------- administration

def _resolve_pays(pays_id):
    if not pays_id:
        return None
    pays = Pays.objects.filter(pk=pays_id).first()
    if not pays:
        raise ValueError(f'Pays inconnu : {pays_id}')
    return pays


def _check_role(role):
    if role not in ROLES:
        raise ValueError(f'Rôle inconnu : {role}')
    return role


class AdminCreateUserView(APIView):
    """Équivalent de l'edge function admin-create-user (compte actif immédiatement)."""
    permission_classes = [IsUserAdmin]

    def post(self, request):
        data = request.data
        email = (data.get('email') or '').strip().lower()
        password = data.get('password') or ''
        role = data.get('role')
        try:
            if not email or not password:
                raise ValueError('Email et mot de passe requis')
            if not role:
                raise ValueError('Le rôle est requis')
            _check_role(role)
            if User.objects.filter(email__iexact=email).exists():
                raise ValueError('Création compte: un compte existe déjà avec cet email')
            errors = _password_errors(password)
            if errors:
                raise ValueError(' '.join(errors))
            user = User.objects.create_user(
                email=email,
                password=password,
                first_name=data.get('firstName') or '',
                last_name=data.get('lastName') or '',
                role=role,
                pays=_resolve_pays(data.get('paysId')),
            )
        except ValueError as exc:
            return _error(str(exc))
        return Response({'success': True, 'userId': str(user.id)})


class AdminInviteUserView(APIView):
    """
    Équivalent de l'edge function admin-invite-user : crée le compte sans mot de passe et
    envoie un email avec un lien pour le choisir.
    """
    permission_classes = [IsUserAdmin]

    def post(self, request):
        data = request.data
        email = (data.get('email') or '').strip().lower()
        try:
            if not email:
                raise ValueError("L'email est requis")
            role = _check_role(data.get('role') or 'client_direct')
            if User.objects.filter(email__iexact=email).exists():
                raise ValueError('Invitation: un compte existe déjà avec cet email')
            with transaction.atomic():
                user = User.objects.create_user(
                    email=email,
                    password=None,  # mot de passe inutilisable jusqu'à l'activation
                    first_name=data.get('firstName') or '',
                    last_name=data.get('lastName') or '',
                    role=role,
                    pays=_resolve_pays(data.get('paysId')),
                )
                send_invitation_email(user, invited_by=request.user)
        except ValueError as exc:
            return _error(str(exc))
        return Response({'success': True, 'userId': str(user.id)})


class AdminUpdateUserView(APIView):
    """
    Équivalent de l'edge function admin-update-user. Désactiver un compte bloque la
    connexion et invalide immédiatement ses jetons (JWTAuthentication refuse les comptes
    inactifs), là où Supabase posait un bannissement.
    """
    permission_classes = [IsUserAdmin]

    def post(self, request):
        data = request.data
        user_id = data.get('userId')
        if not user_id:
            return _error('userId requis')
        user = User.objects.filter(pk=user_id).first() if _is_uuid(user_id) else None
        if not user:
            return _error('Utilisateur introuvable', status.HTTP_404_NOT_FOUND)
        try:
            # Comme l'edge function : prénom, nom et pays sont toujours écrits
            user.first_name = data.get('firstName') or ''
            user.last_name = data.get('lastName') or ''
            user.pays = _resolve_pays(data.get('paysId'))
            if data.get('role'):
                user.role = _check_role(data['role'])
            if isinstance(data.get('isActive'), bool):
                if user.pk == request.user.pk and not data['isActive']:
                    raise ValueError('Vous ne pouvez pas désactiver votre propre compte')
                user.is_active = data['isActive']
            user.save()
        except ValueError as exc:
            return _error(str(exc))
        return Response({'success': True})


def _is_uuid(value):
    try:
        uuid.UUID(str(value))
        return True
    except ValueError:
        return False
