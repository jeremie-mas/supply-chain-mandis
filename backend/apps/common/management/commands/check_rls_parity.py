"""
Compare les règles d'accès Django (policies.py) aux vraies policies RLS de Supabase.

Les mêmes données (un utilisateur par rôle, des lignes dans chaque table, en Togo et en
Côte d'Ivoire) sont chargées dans la base Django et dans `supabase_replay` (voir
`manage.py replay_supabase`). Puis, pour chaque utilisateur, chaque table et chaque action
(lecture, création, modification, suppression), le résultat Django est comparé à celui de
PostgreSQL exécutant les policies RLS sous le rôle `authenticated`.

Rien n'est conservé : Django travaille dans une base de test vide créée puis supprimée, et
`supabase_replay` est remise en l'état (transaction annulée).
Code de sortie 1 s'il existe un écart.
"""
import uuid
from datetime import date

import psycopg2
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction

from apps.accounts.models import ROLES, ModuleAccess, ViewSetting
from apps.accounts.policies import ModuleAccessPolicy, UserPolicy, ViewSettingPolicy
from apps.activity.models import ActivityLog, Notification
from apps.activity.policies import NotificationPolicy, ActivityLogPolicy
from apps.catalog import policies as catalog
from apps.catalog.models import (
    ClientProductAccess, CommercialZone, DecoderRolePrice, Locality, Pays, Product, VoucherFormulePrice,
)
from apps.documents.models import Document
from apps.documents.policies import DocumentPolicy
from apps.inventory.models import Decoder, Stock, StockMovement
from apps.inventory.policies import DecoderPolicy, StockMovementPolicy, StockPolicy
from apps.orders.models import Order, OrderItem, Voucher
from apps.orders.policies import OrderItemPolicy, OrderPolicy, VoucherPolicy
from apps.subscriptions.models import Subscription
from apps.subscriptions.policies import SubscriptionPolicy

from .replay_supabase import REPLAY_DB, superuser_connection

User = get_user_model()


class Rollback(Exception):
    pass


def uid():
    return str(uuid.uuid4())


# table Supabase → (modèle Django, policy, clé primaire)
TABLES = {
    'pays': (Pays, catalog.PaysPolicy(), 'id'),
    'products': (Product, catalog.ProductPolicy(), 'id'),
    'voucher_formule_prices': (VoucherFormulePrice, catalog.VoucherFormulePricePolicy(), 'formule'),
    'decoder_role_prices': (DecoderRolePrice, catalog.DecoderRolePricePolicy(), 'role'),
    'localities': (Locality, catalog.LocalityPolicy(), 'id'),
    'commercial_zones': (CommercialZone, catalog.CommercialZonePolicy(), 'id'),
    'client_product_access': (ClientProductAccess, catalog.ClientProductAccessPolicy(), 'id'),
    'stock': (Stock, StockPolicy(), 'id'),
    'stock_movements': (StockMovement, StockMovementPolicy(), 'id'),
    'decoders': (Decoder, DecoderPolicy(), 'id'),
    'orders': (Order, OrderPolicy(), 'id'),
    'order_items': (OrderItem, OrderItemPolicy(), 'id'),
    'vouchers': (Voucher, VoucherPolicy(), 'id'),
    'subscriptions': (Subscription, SubscriptionPolicy(), 'id'),
    'documents': (Document, DocumentPolicy(), 'id'),
    'activity_logs': (ActivityLog, ActivityLogPolicy(), 'id'),
    'notifications': (Notification, NotificationPolicy(), 'id'),
    'module_access': (ModuleAccess, ModuleAccessPolicy(), 'id'),
    'view_settings': (ViewSetting, ViewSettingPolicy(), 'id'),
}

# Colonnes à rendre uniques quand on duplique une ligne pour tester l'insertion
UNIQUE_TEXT = {
    'pays': ['id', 'code'], 'products': ['reference'], 'decoder_role_prices': ['role'],
    'localities': ['localite'], 'vouchers': ['voucher_number'], 'decoders': ['serial_number'],
    'module_access': ['module_key'], 'view_settings': ['column_key'], 'orders': ['order_number'],
}
# Colonnes « propriétaire » remplacées par l'utilisateur testé dans une variante d'insertion
OWNER_COLUMNS = ('created_by', 'user_id', 'assigned_to_user_id')
# Insertion directe impossible côté Supabase mais voulue côté Django (fonction log_activity)
KNOWN_INSERT_DIFFERENCES = {'activity_logs'}
# Pas d'insertion testée (clé primaire = enum à 3 valeurs, unicités composées)
SKIP_INSERT = {'voucher_formule_prices', 'stock', 'client_product_access'}


def build_fixture():
    """Données identiques pour les deux bases, avec les noms de colonnes Supabase."""
    users = {}
    for role in sorted(ROLES):
        users[role] = {'id': uid(), 'email': f'{role}@tg.test', 'role': role, 'pays_id': 'tg'}
    for role in ('responsable_operations_pays', 'responsable_logistique'):
        users[f'{role}@ci'] = {'id': uid(), 'email': f'{role}@ci.test', 'role': role, 'pays_id': 'ci'}
    u = {k: v['id'] for k, v in users.items()}
    p1, p2 = uid(), uid()
    orders = [
        {'id': uid(), 'order_number': 'CMD-1', 'client': 'B', 'client_type': 'boutique', 'pays_id': 'tg',
         'status': 'en_attente', 'created_by': u['boutique']},
        {'id': uid(), 'order_number': 'CMD-2', 'client': 'G', 'client_type': 'grossiste', 'pays_id': 'ci',
         'status': 'livree', 'created_by': u['client_grossiste']},
        {'id': uid(), 'order_number': 'CMD-3', 'client': 'P', 'client_type': 'boutique', 'pays_id': 'tg',
         'status': 'en_livraison', 'created_by': u['point_de_vente']},
        {'id': uid(), 'order_number': 'CMD-4', 'client': 'C', 'client_type': 'grossiste', 'pays_id': 'ci',
         'status': 'en_preparation', 'created_by': u['commercial_terrain']},
    ]
    voucher_ids = (uid(), uid())
    rows = {
        'pays': [{'id': 'tg', 'nom': 'Togo', 'code': 'TG'}, {'id': 'ci', 'nom': "Côte d'Ivoire", 'code': 'CI'}],
        'products': [
            {'id': p1, 'name': 'Décodeur', 'reference': 'STB', 'category': 'Décodeur', 'pays_id': None},
            {'id': p2, 'name': 'Kit', 'reference': 'KIT', 'category': 'Kit Parabole', 'pays_id': 'tg'},
        ],
        'voucher_formule_prices': [{'formule': 'friendly', 'prix_vente': 1500}],
        'decoder_role_prices': [{'role': 'boutique', 'prix_unite': 5000, 'prix_carton': 100000}],
        'localities': [{'id': uid(), 'pays_id': 'tg', 'region': 'Maritime', 'prefecture': 'Golfe',
                        'canton': 'Bè', 'localite': 'Lomé'}],
        'commercial_zones': [{'id': uid(), 'user_id': u['commercial_terrain'], 'pays_id': 'tg',
                              'scope_level': 'region', 'region': 'Maritime'}],
        'client_product_access': [{'id': uid(), 'user_id': u['client_grossiste'], 'product_id': p1, 'monthly_quota': 10}],
        'stock': [{'id': uid(), 'product_id': p1, 'pays_id': 'tg', 'quantite': 50}],
        'stock_movements': [{'id': uid(), 'product_id': p1, 'pays_id': 'tg', 'type': 'entree', 'quantite': 5, 'unite': 'carton'}],
        'decoders': [{'id': uid(), 'serial_number': 'SN-1', 'carton_no': 'C1', 'product_id': p1, 'pays_id': 'tg'}],
        'orders': orders,
        'order_items': [{'id': uid(), 'order_id': o['id'], 'product_id': p1, 'product_name': 'Décodeur',
                         'quantity': 1, 'unit_price': 5000} for o in orders],
        'vouchers': [
            {'id': voucher_ids[0], 'voucher_number': 'V-1', 'secret_number': 'S1', 'formule': 'friendly',
             'expiration_date': date(2027, 1, 1), 'pays_id': 'tg', 'status': 'attribue', 'assigned_to_user_id': u['boutique']},
            {'id': voucher_ids[1], 'voucher_number': 'V-2', 'secret_number': 'S2', 'formule': 'king',
             'expiration_date': date(2027, 1, 1), 'pays_id': 'tg'},
        ],
        'subscriptions': [
            {'id': uid(), 'kind': 'boutique', 'pays_id': 'tg', 'client_name': 'A', 'created_by': u['boutique']},
            {'id': uid(), 'kind': 'pdv', 'pays_id': 'ci', 'client_name': 'B', 'created_by': u['point_de_vente']},
        ],
        'documents': [{'id': uid(), 'name': 'Doc', 'file_path': 'a/doc.pdf', 'pays_id': 'tg', 'uploaded_by': u['manager_general']}],
        'activity_logs': [
            {'id': uid(), 'action': 'create', 'module': 'orders', 'pays_id': 'tg'},
            {'id': uid(), 'action': 'create', 'module': 'orders', 'pays_id': 'ci'},
            {'id': uid(), 'action': 'create', 'module': 'stock', 'pays_id': None},
        ],
        'notifications': [
            {'id': uid(), 'user_id': u['boutique'], 'title': 'T', 'message': 'M'},
            {'id': uid(), 'user_id': u['administrateur'], 'title': 'T', 'message': 'M'},
        ],
        'module_access': [{'id': uid(), 'role': 'boutique', 'module_key': 'orders'}],
        'view_settings': [
            {'id': uid(), 'role': 'boutique', 'module_key': 'orders', 'column_key': 'total', 'user_id': None},
            # Colonne différente : Supabase garde l'ancienne unicité (role, module_key, column_key)
            {'id': uid(), 'role': 'boutique', 'module_key': 'orders', 'column_key': 'client', 'user_id': u['boutique']},
        ],
    }
    return users, rows


def django_kwargs(model, row):
    """Colonnes Supabase → attributs Django (pays_id, uploaded_by → uploaded_by_id, …)."""
    by_column = {f.column: f.attname for f in model._meta.concrete_fields}
    return {by_column[col]: value for col, value in row.items()}


def clone(table, row, owner=None):
    new = dict(row)
    pk = TABLES[table][2]
    if pk == 'id' and table != 'pays':
        new['id'] = uid()
    for col in UNIQUE_TEXT.get(table, []):
        new[col] = f'{new[col]}-x'[:10] if table == 'pays' else f'{new[col]}-x'
    if owner:
        for col in OWNER_COLUMNS:
            if col in new and new[col] is not None:
                new[col] = owner
    return new


class Command(BaseCommand):
    help = 'Compare les règles d\'accès Django aux policies RLS de Supabase (base supabase_replay).'

    def handle(self, *args, **options):
        old_name = connection.settings_dict['NAME']
        connection.creation.create_test_db(verbosity=0, autoclobber=True)
        try:
            self.run_checks()
        finally:
            connection.creation.destroy_test_db(old_name, verbosity=0)

    def run_checks(self):
        users, rows = build_fixture()
        self.pg = superuser_connection(REPLAY_DB)
        self.pg.autocommit = False
        differences = []
        checks = 0
        try:
            with transaction.atomic():
                self.load_django(users, rows)
                self.load_postgres(users, rows)
                for key, user_row in users.items():
                    user = User.objects.get(pk=user_row['id'])
                    for table, table_rows in rows.items():
                        for action, result in self.compare(user, table, table_rows):
                            checks += 1
                            if result:
                                differences.append(f'{key:<34} {table:<24} {action:<28} {result}')
                    checks += 1
                    diff = self.compare_profiles(user, users)
                    if diff:
                        differences.append(f'{key:<34} {"profiles":<24} {diff}')
                raise Rollback
        except Rollback:
            pass
        finally:
            self.pg.rollback()
            self.pg.close()

        if differences:
            self.stdout.write(self.style.ERROR(f'{len(differences)} écart(s) sur {checks} vérifications :'))
            for line in differences:
                self.stdout.write('  ' + line)
            raise CommandError('Les règles Django diffèrent des policies RLS Supabase.')
        self.stdout.write(self.style.SUCCESS(
            f'Parité RLS : {checks} vérifications, aucun écart ({len(users)} utilisateurs, {len(rows) + 1} tables).'
        ))

    # ------------------------------------------------------------------ chargement

    def load_django(self, users, rows):
        from apps.activity.effects import suspended
        with suspended():  # comme le chargement PostgreSQL, sans triggers
            self._load_django(users, rows)

    def _load_django(self, users, rows):
        for row in users.values():
            User.objects.create(id=row['id'], email=row['email'], role=row['role'], pays_id=row['pays_id'])
        for table, table_rows in rows.items():
            model = TABLES[table][0]
            for row in table_rows:
                model.objects.create(**django_kwargs(model, row))

    def load_postgres(self, users, rows):
        with self.pg.cursor() as cur:
            cur.execute("SET session_replication_role = replica")  # pas de triggers : seule la RLS est testée
            # Part de tables vides (les migrations y insèrent des données) ; annulé à la fin
            cur.execute("SELECT string_agg(format('public.%I', tablename), ', ') FROM pg_tables WHERE schemaname = 'public'")
            cur.execute(f'TRUNCATE {cur.fetchone()[0]}, auth.users CASCADE')
            for row in users.values():
                cur.execute('INSERT INTO auth.users (id, email) VALUES (%s, %s)', (row['id'], row['email']))
                cur.execute('INSERT INTO public.profiles (user_id, email, pays_id) VALUES (%s, %s, %s)',
                            (row['id'], row['email'], row['pays_id']))
                cur.execute('INSERT INTO public.user_roles (user_id, role) VALUES (%s, %s)', (row['id'], row['role']))
            for table, table_rows in rows.items():
                for row in table_rows:
                    self.pg_insert(cur, table, row)

    @staticmethod
    def pg_insert(cur, table, row):
        cols = ', '.join(row)
        marks = ', '.join(['%s'] * len(row))
        cur.execute(f'INSERT INTO public.{table} ({cols}) VALUES ({marks})', list(row.values()))

    # ------------------------------------------------------------------ comparaison

    def as_user(self, cur, user):
        cur.execute('SET LOCAL ROLE authenticated')
        cur.execute("SELECT set_config('request.jwt.claim.sub', %s, true), "
                    "set_config('request.jwt.claim.role', 'authenticated', true)", (str(user.pk),))

    def pg_try(self, user, sql, params=()):
        """Exécute une requête sous l'identité de l'utilisateur. Renvoie (lignes touchées, erreur)."""
        with self.pg.cursor() as cur:
            cur.execute('SAVEPOINT probe')
            try:
                self.as_user(cur, user)
                cur.execute(sql, params)
                result = cur.fetchall() if cur.description else cur.rowcount
                return result, None
            except psycopg2.Error as exc:
                return None, 'rls' if exc.pgcode == '42501' else f'erreur {exc.pgcode}'
            finally:
                cur.execute('ROLLBACK TO SAVEPOINT probe')
                cur.execute('RESET ROLE')

    def compare(self, user, table, table_rows):
        model, policy, pk = TABLES[table]

        # Lecture
        pg_rows, err = self.pg_try(user, f'SELECT {pk}::text FROM public.{table}')
        pg_visible = {r[0] for r in pg_rows or []}
        dj_visible = {str(v) for v in policy.scope(user, 'select', model.objects.all()).values_list('pk', flat=True)}
        yield 'select', self.diff_sets(pg_visible, dj_visible, err)

        for row in table_rows:
            key = str(row[pk])
            instance = model.objects.get(pk=row[pk])
            visible = key in dj_visible

            # Modification (sans changement de valeur : teste USING et WITH CHECK sur la même ligne)
            pg_count, err = self.pg_try(user, f'UPDATE public.{table} SET {pk} = {pk} WHERE {pk}::text = %s', (key,))
            dj_ok = visible and policy.row_matches(user, 'update', instance) and policy.row_matches(user, 'update_check', instance)
            yield f'update {key[:8]}', self.diff_bool(bool(pg_count), dj_ok, err)

            # Suppression
            pg_count, err = self.pg_try(user, f'DELETE FROM public.{table} WHERE {pk}::text = %s', (key,))
            dj_ok = visible and policy.row_matches(user, 'delete', instance)
            yield f'delete {key[:8]}', self.diff_bool(bool(pg_count), dj_ok, err)

            # Création : copie de la ligne, puis copie dont l'utilisateur est le propriétaire
            if table in SKIP_INSERT or table in KNOWN_INSERT_DIFFERENCES:
                continue
            for label, candidate in (('copie', clone(table, row)), ('propriétaire', clone(table, row, owner=str(user.pk)))):
                pg_result, err = self.pg_try(
                    user,
                    f'INSERT INTO public.{table} ({", ".join(candidate)}) VALUES ({", ".join(["%s"] * len(candidate))})',
                    list(candidate.values()),
                )
                if err and err != 'rls':
                    continue  # contrainte métier (unicité, clé étrangère…) : sans rapport avec la RLS
                yield f'insert {label} {key[:8]}', self.diff_bool(err is None, self.django_insert(user, table, candidate), None)

    def django_insert(self, user, table, candidate):
        model, policy, _ = TABLES[table]
        if not policy.allows(user, 'insert'):
            return False
        try:
            with transaction.atomic():
                instance = model.objects.create(**django_kwargs(model, candidate))
                allowed = policy.row_matches(user, 'insert', instance)
                raise Rollback
        except Rollback:
            return allowed

    def compare_profiles(self, user, users):
        pg_rows, err = self.pg_try(user, 'SELECT user_id::text FROM public.profiles')
        pg_visible = {r[0] for r in pg_rows or []}
        dj_visible = {str(v) for v in UserPolicy().scope(user, 'select', User.objects.filter(
            pk__in=[u['id'] for u in users.values()])).values_list('pk', flat=True)}
        return self.diff_sets(pg_visible, dj_visible, err)

    @staticmethod
    def diff_sets(pg, dj, err):
        if err:
            return f'erreur PostgreSQL ({err})'
        if pg == dj:
            return None
        return f'Supabase seul : {len(pg - dj)} ligne(s), Django seul : {len(dj - pg)} ligne(s)'

    @staticmethod
    def diff_bool(pg_ok, dj_ok, err):
        if err and err != 'rls':
            return f'erreur PostgreSQL ({err})'
        if pg_ok == dj_ok:
            return None
        return f'Supabase {"autorise" if pg_ok else "refuse"}, Django {"autorise" if dj_ok else "refuse"}'
