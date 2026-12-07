"""
Utilisateurs, rôles et permissions configurables.

Reprend le schéma Supabase :
  - auth.users + public.profiles + public.user_roles  →  User (un seul rôle par utilisateur,
    comme le lit le front via get_user_role)
  - public.module_access                              →  ModuleAccess
  - public.view_settings                              →  ViewSetting
L'id de l'utilisateur est l'id Supabase (auth.users.id), conservé à la migration des données.
"""
import uuid

from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models
from django.db.models import Q
from django.utils import timezone

# Enum Supabase public.app_role (15 valeurs)
ROLE_CHOICES = [
    ('administrateur',              'Administrateur'),
    ('manager_general',             'Manager Général'),
    ('directeur_operations',        'Directeur des Opérations'),
    ('audit_controle',              'Audit & Contrôle'),
    ('responsable_operations_pays', 'Responsable Opérations Pays'),
    ('responsable_regional',        'Responsable Régional'),
    ('responsable_ventes',          'Responsable de Vente'),
    ('comptable',                   'Comptable'),
    ('responsable_logistique',      'Responsable Logistique'),
    ('vendeur',                     'Vendeur'),
    ('point_de_vente',              'Point de Vente'),
    ('commercial_terrain',          'Commercial Terrain'),
    ('boutique',                    'Boutique'),
    ('client_grossiste',            'Client Grossiste'),
    ('client_direct',               'Client Direct'),
]
ROLES = {value for value, _ in ROLE_CHOICES}

# Rôles à portée globale (supervision multi-pays) — identique à src/lib/roles.ts
GLOBAL_ROLES = {'administrateur', 'manager_general', 'directeur_operations', 'audit_controle'}

# Rôles non autorisés à s'auto-inscrire
RESTRICTED_ROLES = {
    'administrateur',
    'manager_general',
    'directeur_operations',
    'audit_controle',
    'responsable_operations_pays',
    'responsable_regional',
    'responsable_ventes',
    'comptable',
    'responsable_logistique',
    'vendeur',
}


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError("L'adresse email est obligatoire")
        # Comme Supabase Auth : emails stockés en minuscules (la connexion les compare ainsi)
        email = self.normalize_email(email).strip().lower()
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('role', 'administrateur')

        if extra_fields.get('is_staff') is not True:
            raise ValueError('Superuser must have is_staff=True.')
        if extra_fields.get('is_superuser') is not True:
            raise ValueError('Superuser must have is_superuser=True.')

        return self.create_user(email, password, **extra_fields)


class User(AbstractUser):
    """auth.users + profiles + user_roles."""
    username = None

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True)
    first_name = models.CharField(max_length=150, blank=True, default='')
    last_name = models.CharField(max_length=150, blank=True, default='')
    role = models.CharField(max_length=60, choices=ROLE_CHOICES, default='client_direct')
    pays = models.ForeignKey(
        'catalog.Pays', on_delete=models.SET_NULL, null=True, blank=True, related_name='users',
    )
    phone = models.CharField(max_length=50, null=True, blank=True)
    localite = models.CharField(max_length=255, null=True, blank=True)
    avatar_url = models.TextField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = []

    class Meta:
        db_table = 'users'
        ordering = ['-created_at']

    @property
    def is_global_role(self):
        """Vrai si le rôle a une portée multi-pays (supervision globale)."""
        return self.role in GLOBAL_ROLES

    @property
    def full_name(self):
        return f"{self.first_name} {self.last_name}".strip() or self.email

    def __str__(self):
        return f"{self.email} ({self.get_role_display()})"


class ModuleAccess(models.Model):
    """public.module_access : activation d'un module de l'application pour un rôle."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    role = models.CharField(max_length=60, choices=ROLE_CHOICES)
    module_key = models.TextField()
    is_enabled = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'module_access'
        constraints = [
            models.UniqueConstraint(fields=['role', 'module_key'], name='module_access_role_module_key_key'),
        ]

    def __str__(self):
        return f"{self.role} / {self.module_key} = {self.is_enabled}"


class ViewSetting(models.Model):
    """
    public.view_settings : visibilité d'une colonne ou d'un bouton, par rôle
    (user NULL) ou surchargée pour un utilisateur précis.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    role = models.CharField(max_length=60, choices=ROLE_CHOICES)
    module_key = models.TextField()
    column_key = models.TextField()
    is_visible = models.BooleanField(default=True)
    user = models.ForeignKey(
        User, on_delete=models.CASCADE, null=True, blank=True, related_name='view_settings',
    )
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'view_settings'
        constraints = [
            # Équivalent de UNIQUE NULLS NOT DISTINCT (role, module_key, column_key, user_id)
            models.UniqueConstraint(
                fields=['role', 'module_key', 'column_key', 'user'],
                name='view_settings_user_unique',
            ),
            models.UniqueConstraint(
                fields=['role', 'module_key', 'column_key'],
                condition=Q(user__isnull=True),
                name='view_settings_role_default_unique',
            ),
        ]
        indexes = [models.Index(fields=['user'], name='idx_view_settings_user_id')]

    def __str__(self):
        return f"{self.role} / {self.module_key}.{self.column_key} = {self.is_visible}"
