import uuid
from django.db import models
from django.contrib.auth.models import AbstractUser, BaseUserManager


# Rôles alignés sur l'enum Supabase `app_role` (14 rôles)
ROLE_CHOICES = [
    ('administrateur',              'Administrateur'),
    ('manager_general',             'Manager Général'),
    ('directeur_operations',        'Directeur des Opérations'),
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

# Rôles à portée globale (supervision multi-pays)
GLOBAL_ROLES = {'administrateur', 'manager_general', 'directeur_operations'}

# Rôles non autorisés à s'auto-inscrire
RESTRICTED_ROLES = {
    'administrateur',
    'manager_general',
    'directeur_operations',
    'responsable_operations_pays',
    'responsable_regional',
    'responsable_ventes',
    'comptable',
    'responsable_logistique',
    'vendeur',
}


class UserManager(BaseUserManager):
    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError("L'adresse email est obligatoire")
        email = self.normalize_email(email)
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
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    username = models.CharField(max_length=150, unique=True, null=True, blank=True)
    email = models.EmailField(unique=True)
    role = models.CharField(max_length=60, choices=ROLE_CHOICES, default='client_direct')
    full_name = models.CharField(max_length=255, blank=True, default='')
    phone = models.CharField(max_length=50, blank=True, default='')
    localite = models.CharField(max_length=150, blank=True, default='')
    pays_id = models.UUIDField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    objects = UserManager()

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = []

    @property
    def is_global_role(self):
        """Vrai si le rôle a une portée multi-pays (supervision globale)."""
        return self.role in GLOBAL_ROLES

    def __str__(self):
        return f"{self.email} ({self.get_role_display()})"
