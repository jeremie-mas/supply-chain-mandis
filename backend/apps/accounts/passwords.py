"""
Reprise des mots de passe Supabase.

Supabase Auth stocke des hash bcrypt (auth.users.encrypted_password, ex. « $2a$10$… »).
Le hasher Django BCryptPasswordHasher sait les vérifier s'ils sont préfixés par « bcrypt$ ».
À la première connexion réussie, Django les re-hache automatiquement en PBKDF2
(premier hasher de PASSWORD_HASHERS) : les utilisateurs gardent leur mot de passe.
"""
from django.contrib.auth.hashers import make_password

BCRYPT_PREFIXES = ('$2a$', '$2b$', '$2y$')


def django_password_from_supabase(encrypted_password):
    """
    Convertit `auth.users.encrypted_password` en valeur pour `users.password`.
    Sans hash exploitable (compte invité jamais activé, compte OAuth…), renvoie un mot de
    passe inutilisable : l'utilisateur devra passer par « mot de passe oublié ».
    """
    if encrypted_password and encrypted_password.startswith(BCRYPT_PREFIXES):
        return f'bcrypt${encrypted_password}'
    return make_password(None)
