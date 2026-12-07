"""
Emails d'authentification : réinitialisation du mot de passe et invitation.

Les deux mènent à la page /reset-password du front, avec un uid et un jeton à usage
unique (générateur Django : le jeton devient invalide dès que le mot de passe change).
"""
from urllib.parse import urlencode

from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode


def build_password_link(user, path='/reset-password'):
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    return f"{settings.FRONTEND_URL}{path}?{urlencode({'uid': uid, 'token': token})}"


def _hours(seconds):
    return max(1, round(seconds / 3600))


def send_password_reset_email(user):
    link = build_password_link(user)
    send_mail(
        subject='Réinitialisation de votre mot de passe — Supply Chain Mandis',
        message=(
            f"Bonjour {user.first_name or ''},\n\n"
            "Vous avez demandé à réinitialiser votre mot de passe. Cliquez sur le lien ci-dessous "
            "pour en choisir un nouveau :\n\n"
            f"{link}\n\n"
            f"Ce lien est valable {_hours(settings.PASSWORD_RESET_TIMEOUT)} h et ne peut servir qu'une fois. "
            "Si vous n'êtes pas à l'origine de cette demande, ignorez cet email."
        ),
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
    )


def send_invitation_email(user, invited_by=None):
    link = build_password_link(user)
    inviter = f" par {invited_by.full_name}" if invited_by else ''
    send_mail(
        subject='Invitation à rejoindre Supply Chain Mandis',
        message=(
            f"Bonjour {user.first_name or ''},\n\n"
            f"Vous avez été invité{inviter} à rejoindre Supply Chain Mandis. Cliquez sur le lien "
            "ci-dessous pour choisir votre mot de passe et activer votre compte :\n\n"
            f"{link}\n\n"
            f"Ce lien est valable {_hours(settings.PASSWORD_RESET_TIMEOUT)} h."
        ),
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
    )
