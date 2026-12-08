"""Vérifie que chaque lecture `from('table').select('…')` du front est acceptée par l'API Django.

    python manage.py check_front_queries [--src ../src] [--email manager@…]

Extrait les requêtes des fichiers .ts/.tsx, les exécute (limit=1) avec un utilisateur à portée
globale, et signale toute colonne, ressource imbriquée ou table inconnue (erreurs 4xx/5xx).
Les écritures, elles, se vérifient en jouant les circuits métier (voir le plan de migration).
"""
import re
from pathlib import Path

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.common.postgrest import PostgrestView

QUERY = re.compile(r"""\.from\(\s*['"]([a-z_]+)['"]\s*\)((?:(?!\.from\().){0,600}?)\.select\(\s*(['"`])(.*?)\3""", re.S)


class Command(BaseCommand):
    help = "Vérifie les requêtes de lecture du front contre l'API PostgREST de Django."

    def add_arguments(self, parser):
        parser.add_argument('--src', default=str(Path(settings.BASE_DIR).parent / 'src'))
        parser.add_argument('--email', help='Utilisateur (par défaut : un manager_general actif)')

    def handle(self, *args, **options):
        users = get_user_model().objects.filter(is_active=True)
        user = users.filter(email=options['email']).first() if options['email'] \
            else users.filter(role='manager_general').first()
        if user is None:
            raise CommandError('Aucun utilisateur trouvé : créez un manager_general ou passez --email.')
        src = Path(options['src'])
        factory = APIRequestFactory()
        seen, problems = set(), 0
        for path in sorted(src.rglob('*.ts*')):
            if 'integrations' in path.parts or path.name == 'backend.ts':
                continue
            text = path.read_text(encoding='utf-8')
            for match in QUERY.finditer(text):
                table = match.group(1)
                select = re.sub(r'\s+', '', match.group(4))
                select = re.sub(r'\$\{[^}]*\}', '', select).strip(',') or '*'
                if (table, select) in seen:
                    continue
                seen.add((table, select))
                request = factory.get(f'/rest/v1/{table}', {'select': select, 'limit': 1})
                force_authenticate(request, user=user)
                response = PostgrestView.as_view()(request, table_name=table)
                if response.status_code >= 400:
                    problems += 1
                    line = text[:match.start()].count('\n') + 1
                    self.stdout.write(f'{path.relative_to(src.parent)}:{line}  {table}  select={select[:90]}  '
                                      f'-> {response.status_code} {getattr(response, "data", "")}')
        message = f'Requêtes du front : {len(seen)} lectures distinctes, {problems} en erreur.'
        if problems:
            raise CommandError(message)
        self.stdout.write(self.style.SUCCESS(message))
