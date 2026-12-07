"""
Rejoue toutes les migrations Supabase (supabase/migrations) dans une base PostgreSQL locale
jetable, `supabase_replay`, pour disposer des vraies policies RLS, fonctions et triggers.

Sert de référence : `manage.py check_rls_parity` compare Django à cette base.
Nécessite un superutilisateur PostgreSQL (PG_SUPERUSER / PG_SUPERUSER_PASSWORD dans .env).
"""
import glob
import os

import psycopg2
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

REPLAY_DB = 'supabase_replay'
TOOLS_DIR = os.path.join(settings.BASE_DIR, 'tools', 'supabase_replay')
MIGRATIONS_DIR = os.path.join(settings.BASE_DIR.parent, 'supabase', 'migrations')


def superuser_connection(dbname):
    user = os.getenv('PG_SUPERUSER')
    if not user:
        raise CommandError('PG_SUPERUSER (et PG_SUPERUSER_PASSWORD) doivent être définis dans backend/.env')
    db = settings.DATABASES['default']
    return psycopg2.connect(
        dbname=dbname, user=user, password=os.getenv('PG_SUPERUSER_PASSWORD'),
        host=db.get('HOST') or 'localhost', port=db.get('PORT') or '5432',
    )


class Command(BaseCommand):
    help = 'Rejoue les migrations Supabase dans la base locale supabase_replay (référence RLS).'

    def handle(self, *args, **options):
        admin = superuser_connection('postgres')
        admin.autocommit = True
        with admin.cursor() as cur:
            cur.execute(f'DROP DATABASE IF EXISTS {REPLAY_DB}')
            cur.execute(f'CREATE DATABASE {REPLAY_DB}')
        admin.close()

        conn = superuser_connection(REPLAY_DB)
        conn.autocommit = True
        with conn.cursor() as cur:
            cur.execute(open(os.path.join(TOOLS_DIR, 'stubs.sql'), encoding='utf-8').read())
            files = sorted(glob.glob(os.path.join(MIGRATIONS_DIR, '2*.sql')))
            for path in files:
                try:
                    cur.execute(open(path, encoding='utf-8').read())
                except psycopg2.Error as exc:
                    raise CommandError(f'{os.path.basename(path)} : {exc}') from exc
            # Droits par défaut de Supabase sur les tables (les fonctions gardent les droits
            # PostgreSQL par défaut, moins les REVOKE faits par les migrations)
            cur.execute("""
                GRANT USAGE ON SCHEMA public, auth, storage TO anon, authenticated;
                GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
                GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
            """)
            cur.execute("select count(*) from pg_policies where schemaname = 'public'")
            policies = cur.fetchone()[0]
        conn.close()
        self.stdout.write(self.style.SUCCESS(
            f'{len(files)} migrations rejouées dans {REPLAY_DB} ({policies} policies sur le schéma public).'
        ))
