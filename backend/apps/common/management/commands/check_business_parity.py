"""
Compare les circuits métier Django (apps/orders/triggers.py et services.py) aux vrais
triggers et fonctions RPC de Supabase, rejoués dans `supabase_replay`.

Chaque scénario part des mêmes données dans les deux bases, applique la même action
(changement de statut, paiement, appel RPC), puis compare l'état obtenu : commandes,
lignes, stock, mouvements, décodeurs, vouchers, produits, abonnements, documents,
notifications et journal d'audit.
Rien n'est conservé (base Django de test jetable, transaction PostgreSQL annulée).
Code de sortie 1 s'il existe un écart.
"""
import json
import uuid
from datetime import date, timedelta

import psycopg2
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction

from apps.activity import effects
from apps.activity.models import ActivityLog, Notification
from apps.catalog.models import ClientProductAccess, Pays, Product
from apps.documents.models import Document
from apps.inventory.models import Decoder, Stock, StockMovement
from apps.subscriptions.models import Subscription
from apps.orders import services
from apps.orders.models import Order, OrderItem, Voucher

from .check_rls_parity import Rollback, django_kwargs
from .replay_supabase import REPLAY_DB, superuser_connection

User = get_user_model()

MODELS = {
    'pays': Pays, 'products': Product, 'stock': Stock, 'decoders': Decoder, 'vouchers': Voucher,
    'orders': Order, 'order_items': OrderItem, 'client_product_access': ClientProductAccess,
    'subscriptions': Subscription, 'documents': Document,
}

# Destinataires possibles des notifications : un utilisateur par rôle concerné, en Togo et en Côte d'Ivoire
STAFF = [
    ('manager_general', 'tg'), ('directeur_operations', 'ci'), ('responsable_ventes', 'tg'), ('comptable', 'ci'),
    ('responsable_operations_pays', 'tg'), ('responsable_operations_pays', 'ci'),
    ('responsable_logistique', 'tg'), ('responsable_logistique', 'ci'), ('administrateur', 'tg'),
]


def uid():
    return str(uuid.uuid4())


def build_fixture():
    ids = {k: uid() for k in ('boutique', 'manager', 'decoder', 'voucher_p', 'kit', 'order', 'old_order',
                               'subscription', 'document', 'new_user')}
    users = [
        {'id': ids['boutique'], 'email': 'boutique@parity.dev', 'role': 'boutique', 'pays_id': 'tg',
         'first_name': 'Bou', 'last_name': 'Tique'},
        {'id': ids['manager'], 'email': 'manager@parity.dev', 'role': 'manager_general', 'pays_id': 'tg',
         'first_name': '', 'last_name': ''},
    ] + [
        {'id': uid(), 'email': f'{role}-{pays}@parity.dev', 'role': role, 'pays_id': pays,
         'first_name': '', 'last_name': ''}
        for role, pays in STAFF
    ]
    today = date.today()
    rows = [
        ('pays', {'id': 'tg', 'nom': 'Togo', 'code': 'TG'}),
        ('pays', {'id': 'ci', 'nom': "Côte d'Ivoire", 'code': 'CI'}),
        ('products', {'id': ids['decoder'], 'name': 'Décodeur', 'reference': 'STB', 'category': 'Décodeur',
                      'unite': 'carton'}),
        ('products', {'id': ids['voucher_p'], 'name': 'Voucher Queen', 'reference': 'VQ', 'category': 'Voucher',
                      'voucher_formule': 'queen'}),
        ('products', {'id': ids['kit'], 'name': 'Kit', 'reference': 'KIT', 'category': 'Kit Parabole'}),
        # 12 pour un seuil de 10 : la validation (−2) déclenche l'alerte stock bas
        ('stock', {'id': uid(), 'product_id': ids['decoder'], 'pays_id': 'tg', 'quantite': 12, 'seuil_min': 10}),
        ('stock', {'id': uid(), 'product_id': ids['voucher_p'], 'pays_id': 'tg', 'quantite': 1}),
        ('stock', {'id': uid(), 'product_id': ids['kit'], 'pays_id': 'ci', 'quantite': 9}),
        ('orders', {'id': ids['order'], 'order_number': 'CMD-PARITY', 'client': 'Boutique', 'client_type': 'boutique',
                    'status': 'en_attente', 'pays_id': 'tg', 'created_by': ids['boutique'], 'total': 0}),
        ('order_items', {'id': uid(), 'order_id': ids['order'], 'product_id': ids['decoder'],
                         'product_name': 'Décodeur', 'quantity': 2, 'unit_price': 100}),
        ('order_items', {'id': uid(), 'order_id': ids['order'], 'product_id': ids['voucher_p'],
                         'product_name': 'Voucher', 'quantity': 3, 'unit_price': 10}),
        ('order_items', {'id': uid(), 'order_id': ids['order'], 'product_id': ids['kit'],
                         'product_name': 'Kit', 'quantity': 1, 'unit_price': 50, 'voucher_formule': 'king'}),
        ('order_items', {'id': uid(), 'order_id': ids['order'], 'product_id': None,
                         'product_name': 'Ligne libre', 'quantity': 4, 'unit_price': 1}),
        # Commande annulée du même mois : exclue des quotas
        ('orders', {'id': ids['old_order'], 'order_number': 'CMD-OLD', 'client': 'Boutique', 'client_type': 'boutique',
                    'status': 'annulee', 'pays_id': 'tg', 'created_by': ids['boutique'], 'total': 0}),
        ('order_items', {'id': uid(), 'order_id': ids['old_order'], 'product_id': ids['kit'],
                         'product_name': 'Kit', 'quantity': 7, 'unit_price': 50}),
        ('client_product_access', {'id': uid(), 'user_id': ids['boutique'], 'product_id': ids['decoder'],
                                   'is_allowed': True, 'monthly_quota': 5}),
        ('client_product_access', {'id': uid(), 'user_id': ids['boutique'], 'product_id': ids['kit'],
                                   'is_allowed': True, 'monthly_quota': 2}),
        ('client_product_access', {'id': uid(), 'user_id': ids['boutique'], 'product_id': ids['voucher_p'],
                                   'is_allowed': False, 'monthly_quota': None}),
        ('subscriptions', {'id': ids['subscription'], 'kind': 'boutique', 'pays_id': 'tg', 'client_name': 'Abonné',
                           'decoder_number': 'DEC-1', 'status': 'en_attente', 'created_by': ids['boutique']}),
        ('documents', {'id': ids['document'], 'name': 'Contrat', 'file_path': 'docs/contrat.pdf', 'file_size': 1200,
                       'category': 'contrat', 'pays_id': 'ci', 'uploaded_by': ids['manager'],
                       'uploaded_by_name': 'Manager'}),
    ]
    # Décodeurs : C2 entamé, C0 dans un autre pays
    for carton, statuses, pays in (('C1', ['en_stock'] * 2, 'tg'), ('C2', ['en_stock', 'vendu'], 'tg'),
                                   ('C3', ['en_stock'], 'tg'), ('C4', ['en_stock'], 'tg'), ('C0', ['en_stock'], 'ci')):
        for n, status in enumerate(statuses):
            rows.append(('decoders', {'id': uid(), 'serial_number': f'{carton}-{n}', 'carton_no': carton,
                                      'product_id': ids['decoder'], 'pays_id': pays, 'status': status}))
    # Vouchers : pays, expiration, formule
    for n, (formule, pays, days) in enumerate([
            ('queen', None, 31), ('queen', 'tg', 30), ('queen', 'ci', 1), ('queen', 'tg', -1),
            ('queen', None, 35), ('queen', None, 39), ('king', 'tg', 10), ('friendly', None, 5)]):
        rows.append(('vouchers', {'id': uid(), 'voucher_number': f'V{n}', 'secret_number': 's', 'formule': formule,
                                  'pays_id': pays, 'expiration_date': today + timedelta(days=days)}))
    return ids, users, rows


def scenarios(ids):
    """(nom, action Django, action SQL). Les actions SQL reçoivent un exécuteur (sql, params, user)."""
    order = ids['order']
    items = [
        {'product_id': ids['decoder'], 'product_name': 'Décodeur', 'quantity': 4, 'unit_price': 100},
        {'product_id': ids['kit'], 'product_name': 'Kit', 'quantity': 2, 'unit_price': 50},
        {'product_id': ids['voucher_p'], 'product_name': 'Voucher', 'quantity': 1, 'unit_price': 10},
    ]
    edit_order = {'client': 'Renommé', 'notes': '  ', 'locality_region': 'Maritime', 'locality_name': ''}

    def set_order(**values):
        def django(users):
            instance = Order.objects.get(pk=order)
            for key, value in values.items():
                setattr(instance, key, value)
            instance.save()

        def sql(run):
            assignments = ', '.join(f'{k} = %s' for k in values)
            run(f'UPDATE public.orders SET {assignments} WHERE id = %s', [*values.values(), order])
        return django, sql

    def steps(*pairs):
        return (lambda users: [p[0](users) for p in pairs]), (lambda run: [p[1](run) for p in pairs])

    def rpc_check(user_key, check_items):
        def django(users):
            return services.check_client_order_allowed(users[user_key], check_items)

        def sql(run):
            return run('SELECT public.check_client_order_allowed(%s::jsonb)', [json.dumps(check_items)], user_key)[0][0]
        return django, sql

    def rpc_update(user_key, order_data, new_items):
        def django(users):
            try:
                with effects.acting_as(users[user_key]):
                    return float(services.update_order_with_items(users[user_key], order, order_data, new_items))
            except services.OrderRpcError as exc:
                return f'erreur: {exc}'

        def sql(run):
            try:
                return float(run('SELECT public.update_order_with_items(%s, %s::jsonb, %s::jsonb)',
                                 [order, json.dumps(order_data), json.dumps(new_items)], user_key)[0][0])
            except psycopg2.Error as exc:
                return f'erreur: {exc.diag.message_primary}'
        return django, sql

    def django_save(model, pk, **values):
        def django(users):
            instance = model.objects.get(pk=pk)
            for key, value in values.items():
                setattr(instance, key, value)
            instance.save()
        return django

    def sql_update(table, pk, **values):
        def sql(run):
            assignments = ', '.join(f'{k} = %s' for k in values)
            run(f'UPDATE public.{table} SET {assignments} WHERE id = %s', [*values.values(), pk])
        return sql

    def subscription_status(status, **extra):
        values = {'status': status, **extra}
        return django_save(Subscription, ids['subscription'], **values), sql_update('subscriptions', ids['subscription'], **values)

    def stock_of(product, quantite):
        def django(users):
            stock = Stock.objects.get(product_id=ids[product])
            stock.quantite = quantite
            stock.save()

        def sql(run):
            run('UPDATE public.stock SET quantite = %s WHERE product_id = %s', [quantite, ids[product]])
        return django, sql

    new_product = {'id': uid(), 'name': 'Nouveau', 'reference': 'NEW', 'category': 'Kit Parabole', 'pays_id': 'ci'}
    new_sub = {'id': uid(), 'kind': 'pdv', 'pays_id': 'ci', 'client_name': 'Client PDV',
               'created_by': ids['boutique']}
    new_doc = {'id': uid(), 'name': 'Facture', 'file_path': 'f.pdf', 'file_size': 10, 'category': 'facture',
               'pays_id': 'tg', 'uploaded_by': ids['manager'], 'uploaded_by_name': None}

    def insert(table, row):
        def django(users):
            MODELS[table].objects.create(**django_kwargs(MODELS[table], row))

        def sql(run):
            run(f'INSERT INTO public.{table} ({", ".join(row)}) VALUES ({", ".join(["%s"] * len(row))})',
                list(row.values()))
        return django, sql

    def delete(table, pk):
        def django(users):
            MODELS[table].objects.get(pk=pk).delete()

        def sql(run):
            run(f'DELETE FROM public.{table} WHERE id = %s', [pk])
        return django, sql

    def new_user():
        def django(users):
            User.objects.create(id=ids['new_user'], email='nouveau@parity.dev', role='client_direct')

        def sql(run):
            run('INSERT INTO auth.users (id, email) VALUES (%s, %s)', [ids['new_user'], 'nouveau@parity.dev'])
            run('INSERT INTO public.profiles (user_id, email) VALUES (%s, %s) ON CONFLICT DO NOTHING',
                [ids['new_user'], 'nouveau@parity.dev'])
        return django, sql

    def create_order():
        row = {'id': uid(), 'order_number': 'CMD-NEW', 'client': 'Client', 'client_type': 'grossiste',
               'pays_id': 'ci', 'created_by': ids['boutique'], 'total': 1500}
        item = {'id': uid(), 'order_id': row['id'], 'product_id': ids['kit'], 'product_name': 'Kit',
                'quantity': 3, 'unit_price': 500}
        return steps(insert('orders', row), insert('order_items', item))

    return [
        ('création de commande et de ligne (audit, notification DO)', *create_order()),
        ('paiement soumis', *set_order(payment_status='en_attente_validation', payment_reference='REF-1')),
        ('paiement soumis sans référence', *set_order(payment_status='en_attente_validation')),
        ('paiement refusé', *set_order(payment_status='refuse')),
        ('annulation', *set_order(status='annulee')),
        ('validation simple', *set_order(status='validee')),
        ('livraison confirmée par le client', *set_order(delivery_confirmation_status='conforme')),
        ('litige de livraison avec note',
         *set_order(delivery_confirmation_status='non_conforme', delivery_confirmation_note='Carton abîmé')),
        ('stock bas (passage sous le seuil)', *stock_of('decoder', 3)),
        ('stock déjà bas (pas de nouvelle alerte)', *steps(stock_of('decoder', 3), stock_of('decoder', 2))),
        ('stock remonté', *stock_of('decoder', 50)),
        ('création de produit', *insert('products', new_product)),
        ('modification de produit', django_save(Product, ids['kit'], name='Kit 2'),
         sql_update('products', ids['kit'], name='Kit 2')),
        ('suppression de produit', *steps(insert('products', new_product), delete('products', new_product['id']))),
        ('création d\'abonnement', *insert('subscriptions', new_sub)),
        ('abonnement validé DO', *subscription_status('validee_do')),
        ('abonnement validé', *subscription_status('validee')),
        ('abonnement refusé avec motif', *subscription_status('refusee', refusal_reason='Photo floue')),
        ('abonnement modifié sans changement de statut', *subscription_status('en_attente', client_name='Autre')),
        ('ajout de document', *insert('documents', new_doc)),
        ('suppression de document', *delete('documents', ids['document'])),
        ('nouvel utilisateur', *new_user()),
        ('paiement validé (validee_do → en_preparation)',
         *set_order(status='validee_do', payment_status='paye')),
        ('paiement validé sur commande en livraison (pas d\'avance)',
         *steps(set_order(status='en_livraison'), set_order(payment_status='paye'))),
        ('validation ventes (sortie de stock)', *set_order(status='validee_ventes')),
        ('validation ventes répétée (aucun nouvel effet)',
         *steps(set_order(status='validee_ventes'), set_order(status='validee_ventes', notes='x'))),
        ('expédition (stock, cartons, vouchers, notification)', *set_order(status='en_livraison')),
        ('circuit complet DO → ventes → paiement → expédition → livraison',
         *steps(set_order(status='validee_do'), set_order(status='validee_ventes'),
                set_order(payment_status='paye'), set_order(status='en_livraison'), set_order(status='livree'))),
        ('quota : rôle client', *rpc_check('boutique', items)),
        ('quota : rôle non client', *rpc_check('manager', items)),
        ('modification atomique : propriétaire', *rpc_update('boutique', edit_order, items)),
        ('modification atomique : gestionnaire', *rpc_update('manager', {}, items[:1])),
        ('modification atomique : liste vide', *rpc_update('boutique', {}, [])),
        ('modification atomique : quantité nulle',
         *rpc_update('boutique', {}, [{**items[0], 'quantity': 0}])),
        ('modification atomique : commande expédiée',
         *steps(set_order(status='en_livraison'), rpc_update('boutique', {}, items))),
    ]


SNAPSHOT_SQL = {
    'orders': "SELECT order_number, status, payment_status, payment_validated_at IS NOT NULL, total::int, client, "
              "notes, locality_region, locality_name FROM public.orders ORDER BY 1",
    'order_items': "SELECT o.order_number, oi.product_name, oi.product_id::text, oi.quantity, oi.unit_price::int, "
                   "oi.voucher_formule::text FROM public.order_items oi JOIN public.orders o ON o.id = oi.order_id "
                   "ORDER BY 1, 2",
    'stock': 'SELECT product_id::text, pays_id, quantite FROM public.stock ORDER BY 1, 2',
    'stock_movements': 'SELECT product_id::text, type::text, quantite, unite, raison, user_name, pays_id '
                       'FROM public.stock_movements ORDER BY 5, 1',
    'decoders': 'SELECT serial_number, status::text, assigned_order_id::text, assigned_at IS NOT NULL '
                'FROM public.decoders ORDER BY 1',
    'vouchers': 'SELECT voucher_number, status::text, assigned_to_user_id::text, assigned_order_id::text, '
                'assigned_at IS NOT NULL FROM public.vouchers ORDER BY 1',
    'notifications': "SELECT user_id::text, title, message, link, type FROM public.notifications ORDER BY 1, 2, 3",
    'activity_logs': "SELECT user_id::text, user_name, user_role, action, module, entity_id, entity_label, pays_id, "
                     "details FROM public.activity_logs ORDER BY 5, 4, 7",
    'products': "SELECT reference, name FROM public.products ORDER BY 1",
    'subscriptions': "SELECT client_name, status::text FROM public.subscriptions ORDER BY 1",
    'documents': "SELECT name FROM public.documents ORDER BY 1",
}


def strip_timestamps(value):
    """Les horodatages (created_at, updated_at…) diffèrent forcément entre les deux bases."""
    if isinstance(value, dict):
        return {k: strip_timestamps(v) for k, v in value.items()
                if not (k.endswith('_at') or k in ('id', 'order_number'))}
    return value


def log_row(row):
    *head, details = row
    if head[4] == 'order_items':
        head[5] = '<ligne>'  # lignes recréées par update_order_with_items : identifiants différents
    return (*head, json.dumps(strip_timestamps(details), sort_keys=True, default=str))


def django_snapshot():
    s = lambda v: None if v is None else str(v)  # noqa: E731
    return {
        'orders': sorted((o.order_number, o.status, o.payment_status, o.payment_validated_at is not None, o.total,
                          o.client, o.notes, o.locality_region, o.locality_name) for o in Order.objects.all()),
        'order_items': sorted((i.order.order_number, i.product_name, s(i.product_id), i.quantity, i.unit_price,
                               i.voucher_formule) for i in OrderItem.objects.select_related('order')),
        'stock': sorted((s(x.product_id), x.pays_id, x.quantite) for x in Stock.objects.all()),
        'stock_movements': sorted(((s(m.product_id), m.type, m.quantite, m.unite, m.raison, m.user_name, m.pays_id)
                                   for m in StockMovement.objects.all()), key=lambda r: (r[4], r[0])),
        'decoders': sorted((d.serial_number, d.status, s(d.assigned_order_id), d.assigned_at is not None)
                           for d in Decoder.objects.all()),
        'vouchers': sorted((v.voucher_number, v.status, s(v.assigned_to_user_id), s(v.assigned_order_id),
                            v.assigned_at is not None) for v in Voucher.objects.all()),
        'notifications': sorted((s(n.user_id), n.title, n.message, n.link, n.type)
                                for n in Notification.objects.all()),
        'activity_logs': sorted((log_row((s(l.user_id), l.user_name, l.user_role, l.action, l.module, l.entity_id,
                                          l.entity_label, l.pays_id, l.details)) for l in ActivityLog.objects.all()),
                                key=lambda r: (r[4], r[3], r[6] or '')),
        'products': sorted((p.reference, p.name) for p in Product.objects.all()),
        'subscriptions': sorted((x.client_name, x.status) for x in Subscription.objects.all()),
        'documents': sorted((d.name,) for d in Document.objects.all()),
    }


class Command(BaseCommand):
    help = 'Compare les circuits métier Django aux triggers et RPC Supabase (base supabase_replay).'

    def handle(self, *args, **options):
        old_name = connection.settings_dict['NAME']
        connection.creation.create_test_db(verbosity=0, autoclobber=True)
        try:
            self.run_scenarios()
        finally:
            connection.creation.destroy_test_db(old_name, verbosity=0)

    def run_scenarios(self):
        ids, users, rows = build_fixture()
        self.pg = superuser_connection(REPLAY_DB)
        self.pg.autocommit = False
        user_ids = {'boutique': ids['boutique'], 'manager': ids['manager']}
        failures = []
        names = []
        try:
            for name, django_action, sql_action in scenarios(ids):
                names.append(name)
                dj_result, dj_state = self.run_django(users, rows, django_action)
                pg_result, pg_state = self.run_postgres(users, rows, sql_action, user_ids)
                if dj_result != pg_result:
                    failures.append(f'{name} — résultat : Supabase={pg_result!r} Django={dj_result!r}')
                for table in SNAPSHOT_SQL:
                    pg_rows, dj_rows = pg_state[table], dj_state[table]
                    if pg_rows != dj_rows:
                        only_pg = [r for r in pg_rows if r not in dj_rows]
                        only_dj = [r for r in dj_rows if r not in pg_rows]
                        failures.append(f'{name} — {table} : Supabase seul={only_pg} Django seul={only_dj}')
        finally:
            self.pg.rollback()
            self.pg.close()

        if failures:
            self.stdout.write(self.style.ERROR(f'{len(failures)} écart(s) :'))
            for line in failures:
                self.stdout.write('  ' + line)
            raise CommandError('Les circuits métier Django diffèrent de Supabase.')
        self.stdout.write(self.style.SUCCESS(
            f'Parité métier : {len(names)} scénarios, {len(SNAPSHOT_SQL)} tables comparées, aucun écart.'
        ))

    # ------------------------------------------------------------------ Django

    def run_django(self, users, rows, action):
        outcome = {}
        try:
            with transaction.atomic():
                instances = {}
                with effects.suspended():  # comme le chargement PostgreSQL, sans triggers
                    for row in users:
                        instances[row['email'].split('@')[0]] = User.objects.create(**row)
                    for table, row in rows:
                        MODELS[table].objects.create(**django_kwargs(MODELS[table], row))
                outcome['result'] = self.normalize(action(instances))
                outcome['state'] = django_snapshot()
                raise Rollback
        except Rollback:
            pass
        return outcome['result'], outcome['state']

    # ------------------------------------------------------------------ PostgreSQL

    def run_postgres(self, users, rows, action, user_ids):
        cur = self.pg.cursor()
        try:
            cur.execute("SELECT string_agg(format('public.%I', tablename), ', ') FROM pg_tables WHERE schemaname = 'public'")
            tables = cur.fetchone()[0]
            cur.execute("SET session_replication_role = replica")  # chargement sans triggers
            cur.execute(f'TRUNCATE {tables}, auth.users CASCADE')
            for row in users:
                cur.execute('INSERT INTO auth.users (id, email) VALUES (%s, %s)', (row['id'], row['email']))
                cur.execute('INSERT INTO public.profiles (user_id, email, pays_id, first_name, last_name) '
                            'VALUES (%s, %s, %s, %s, %s)',
                            (row['id'], row['email'], row['pays_id'], row['first_name'], row['last_name']))
                cur.execute('INSERT INTO public.user_roles (user_id, role) VALUES (%s, %s)', (row['id'], row['role']))
            for table, row in rows:
                cols = ', '.join(row)
                cur.execute(f'INSERT INTO public.{table} ({cols}) VALUES ({", ".join(["%s"] * len(row))})',
                            list(row.values()))
            cur.execute('SET session_replication_role = origin')  # triggers actifs

            def run(sql, params=(), user_key=None):
                cur.execute('SAVEPOINT step')
                try:
                    if user_key:
                        cur.execute('SET LOCAL ROLE authenticated')
                        cur.execute("SELECT set_config('request.jwt.claim.sub', %s, true), "
                                    "set_config('request.jwt.claim.role', 'authenticated', true)",
                                    (user_ids[user_key],))
                    cur.execute(sql, params)
                    result = cur.fetchall() if cur.description else cur.rowcount
                    cur.execute('RESET ROLE')
                    cur.execute('RELEASE SAVEPOINT step')
                    return result
                except psycopg2.Error:
                    cur.execute('ROLLBACK TO SAVEPOINT step')
                    cur.execute('RESET ROLE')
                    raise

            result = self.normalize(action(run))
            state = {}
            for table, sql in SNAPSHOT_SQL.items():
                cur.execute(sql)
                state[table] = [tuple(r) for r in cur.fetchall()]
            state['activity_logs'] = sorted((log_row(r) for r in state['activity_logs']),
                                            key=lambda r: (r[4], r[3], r[6] or ''))
            state['notifications'] = sorted(state['notifications'])
            return result, state
        finally:
            cur.close()
            self.pg.rollback()

    @staticmethod
    def normalize(value):
        """Résultat comparable : JSON canonique, ou dernière valeur d'une suite d'étapes."""
        if isinstance(value, list) and value and not isinstance(value[0], (dict, tuple)):
            value = value[-1]
        if isinstance(value, list):
            value = value[-1] if value else None
        return json.loads(json.dumps(value, default=str, sort_keys=True))
