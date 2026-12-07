"""
API au format PostgREST : `/rest/v1/<table>` et `/rest/v1/rpc/<fonction>`.

Le front utilise `@supabase/postgrest-js` (le moteur de `supabase.from(...)`) : en le faisant
pointer vers Django, les pages gardent leurs requêtes telles quelles
(`.select('*, order_items(*)').eq('pays_id', 'tg').order('created_at')`, `.insert`, `.update`,
`.upsert`, `.delete`, `.single()`, `.range()`, `count: 'exact'`…).

Les règles d'accès sont celles des ViewSets Django (policies RLS de l'étape A3), avec la
sémantique de PostgreSQL :
  - lecture : lignes non visibles absentes ; les ressources imbriquées suivent leur propre RLS ;
  - UPDATE / DELETE : les lignes hors périmètre sont ignorées sans erreur ;
  - INSERT, ou ligne modifiée qui sort du périmètre : erreur 42501.

Sous-ensemble de PostgREST couvert : celui qu'utilise le front (voir les tests).
"""
import json
import re
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.db.models import F, Q
from rest_framework import exceptions, permissions
from rest_framework.negotiation import BaseContentNegotiation
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.views import ModuleAccessViewSet, UserRoleViewSet, UserViewSet, ViewSettingViewSet
from apps.activity.views import ActivityLogViewSet, NotificationViewSet
from apps.catalog.views import (
    ClientProductAccessViewSet, CommercialZoneViewSet, DecoderRolePriceViewSet, LocalityViewSet, PaysViewSet,
    ProductViewSet, VoucherFormulePriceViewSet,
)
from apps.documents.views import DocumentViewSet
from apps.inventory.views import DecoderViewSet, StockMovementViewSet, StockViewSet
from apps.orders.views import OrderItemViewSet, OrderViewSet, VoucherViewSet
from apps.subscriptions.views import SubscriptionViewSet

MAX_ROWS = 1000  # max_rows de Supabase


# ====================================================================== tables

@dataclass
class Table:
    name: str
    viewset: type
    # colonne Supabase → attribut Django, quand ils diffèrent des colonnes du modèle
    columns: dict = field(default_factory=dict)
    # colonnes exposées par `select=*` (défaut : toutes les colonnes du modèle)
    star: tuple = ()
    # colonnes en lecture seule ignorées à l'écriture
    ignored_on_write: tuple = ()

    @property
    def model(self):
        return self.viewset.queryset.model

    def column_map(self):
        if self.star:
            return {col: self.columns.get(col, col) for col in self.star}
        mapping = {f.column: f.attname for f in self.model._meta.concrete_fields}
        mapping.update(self.columns)
        return mapping


PROFILE_COLUMNS = ('id', 'user_id', 'email', 'first_name', 'last_name', 'pays_id', 'is_active', 'created_at',
                   'updated_at', 'avatar_url', 'phone', 'localite')

TABLES = {t.name: t for t in [
    # profiles et user_roles : deux tables Supabase, une seule table users côté Django
    Table('profiles', UserViewSet, columns={'user_id': 'id'}, star=PROFILE_COLUMNS,
          ignored_on_write=('id', 'user_id', 'created_at', 'updated_at')),
    Table('user_roles', UserRoleViewSet, columns={'user_id': 'id'}, star=('id', 'user_id', 'role'),
          ignored_on_write=('id', 'user_id')),
    Table('module_access', ModuleAccessViewSet),
    Table('view_settings', ViewSettingViewSet),
    Table('pays', PaysViewSet),
    Table('products', ProductViewSet),
    Table('voucher_formule_prices', VoucherFormulePriceViewSet),
    Table('decoder_role_prices', DecoderRolePriceViewSet),
    Table('localities', LocalityViewSet),
    Table('commercial_zones', CommercialZoneViewSet),
    Table('client_product_access', ClientProductAccessViewSet),
    Table('stock', StockViewSet),
    Table('stock_movements', StockMovementViewSet),
    Table('decoders', DecoderViewSet),
    Table('orders', OrderViewSet),
    Table('order_items', OrderItemViewSet),
    Table('vouchers', VoucherViewSet),
    Table('subscriptions', SubscriptionViewSet),
    Table('documents', DocumentViewSet),
    Table('activity_logs', ActivityLogViewSet),
    Table('notifications', NotificationViewSet),
]}
TABLE_BY_MODEL = {}
for _t in TABLES.values():
    TABLE_BY_MODEL.setdefault(_t.model, _t)  # users → profiles


# ====================================================================== erreurs

class PgError(Exception):
    def __init__(self, status, code, message, details=None, hint=None):
        super().__init__(message)
        self.status, self.code, self.message, self.details, self.hint = status, code, message, details, hint

    def response(self):
        return Response({'code': self.code, 'message': self.message, 'details': self.details, 'hint': self.hint},
                        status=self.status)


def rls_error(table):
    return PgError(403, '42501', f'new row violates row-level security policy for table "{table}"')


def bad_request(message, code='PGRST100'):
    return PgError(400, code, message)


def validation_error(table, errors):
    """Erreurs du serializer → message du même genre que PostgreSQL."""
    if isinstance(errors, dict):
        for col, problems in errors.items():
            text = ' '.join(str(p) for p in (problems if isinstance(problems, list) else [problems]))
            codes = [getattr(p, 'code', '') for p in (problems if isinstance(problems, list) else [problems])]
            if 'unique' in codes or 'existe déjà' in text or 'already exists' in text:
                return PgError(409, '23505', f'duplicate key value violates unique constraint ({col})', text)
            if 'required' in codes or 'null' in codes:
                return PgError(400, '23502', f'null value in column "{col}" of relation "{table}" violates '
                                             f'not-null constraint', text)
            if 'invalid_choice' in codes:
                return PgError(400, '22P02', f'invalid input value for enum ({col}): {text}', text)
        first = next(iter(errors.items()))
        return PgError(400, '22P02', f'{first[0]} : {first[1]}', json.dumps(errors, default=str))
    return PgError(400, '22P02', str(errors))


# ====================================================================== select=

@dataclass
class Column:
    name: str
    alias: str


@dataclass
class Embed:
    name: str
    alias: str
    hint: str = None
    inner: bool = False
    children: list = field(default_factory=list)


def split_top(text, sep=','):
    parts, depth, current, quoted = [], 0, '', False
    for ch in text:
        if ch == '"':
            quoted = not quoted
        if not quoted:
            if ch == '(':
                depth += 1
            elif ch == ')':
                depth -= 1
            elif ch == sep and depth == 0:
                parts.append(current)
                current = ''
                continue
        current += ch
    if current.strip():
        parts.append(current)
    return [p.strip() for p in parts if p.strip()]


def parse_select(text):
    items = []
    for part in split_top(text or '*'):
        alias = None
        match = re.match(r'^([\w]+):(.+)$', part, re.S)
        if match and not part.startswith('*'):
            alias, part = match.group(1), match.group(2).strip()
        if '(' in part and part.endswith(')'):
            head, body = part[:part.index('(')], part[part.index('(') + 1:-1]
            hint, inner = None, False
            name = head
            if '!' in head:
                name, *mods = head.split('!')
                for mod in mods:
                    if mod == 'inner':
                        inner = True
                    elif mod != 'left':
                        hint = mod
            items.append(Embed(name=name, alias=alias or name, hint=hint, inner=inner, children=parse_select(body)))
        else:
            name = part.split('::')[0].strip()
            items.append(Column(name=name, alias=alias or name))
    return items


# ====================================================================== filtres

OPS = {'eq': 'exact', 'gt': 'gt', 'gte': 'gte', 'lt': 'lt', 'lte': 'lte'}


def parse_list(text):
    if not (text.startswith('(') and text.endswith(')')):
        raise bad_request(f'"in" attend une liste entre parenthèses : {text}')
    values = []
    for raw in split_top(text[1:-1]):
        values.append(raw[1:-1] if raw.startswith('"') and raw.endswith('"') else raw)
    return values


def like_regex(pattern):
    out = ''
    for ch in pattern:
        out += '.*' if ch in '%*' else '.' if ch == '_' else re.escape(ch)
    return f'^{out}$'


def convert(value):
    if value == 'true':
        return True
    if value == 'false':
        return False
    return value


class Filters:
    def __init__(self, table):
        self.table = table
        self.columns = table.column_map()

    def attr(self, column):
        if '.' in column or '->' in column:
            raise bad_request(f'Filtre non pris en charge par l\'API Django : {column}')
        if column not in self.columns:
            raise PgError(400, '42703', f'column {self.table.name}.{column} does not exist')
        return self.columns[column]

    def condition(self, column, expression):
        negate = False
        if expression.startswith('not.'):
            negate, expression = True, expression[4:]
        op, _, value = expression.partition('.')
        attr = self.attr(column)
        if op in OPS:
            q = Q(**{f'{attr}__{OPS[op]}': convert(value)})
        elif op == 'neq':
            q = ~Q(**{attr: convert(value)}) & Q(**{f'{attr}__isnull': False})
        elif op == 'in':
            q = Q(**{f'{attr}__in': [convert(v) for v in parse_list(value)]})
        elif op == 'is':
            if value == 'null':
                q = Q(**{f'{attr}__isnull': True})
            elif value in ('true', 'false'):
                q = Q(**{attr: value == 'true'})
            else:
                raise bad_request(f'Valeur "is" inconnue : {value}')
        elif op in ('like', 'ilike'):
            q = Q(**{f'{attr}__{"iregex" if op == "ilike" else "regex"}': like_regex(value)})
        elif op == 'cs':
            q = Q(**{f'{attr}__contains': json.loads(value) if value[:1] in '[{' else value})
        else:
            raise bad_request(f'Opérateur non pris en charge : {op}')
        if negate:
            # NOT (col op val) est NULL quand col est NULL : la ligne est exclue, comme en SQL
            return ~q & Q(**{f'{attr}__isnull': False}) if op != 'is' else ~q
        return q

    def logic(self, text, conjunction):
        """or=(a.eq.1,b.ilike.*x*,and(c.eq.2,d.is.null))"""
        if not (text.startswith('(') and text.endswith(')')):
            raise bad_request(f'Expression logique invalide : {text}')
        result = None
        for part in split_top(text[1:-1]):
            if part.startswith(('or(', 'and(', 'not.or(', 'not.and(')):
                negate = part.startswith('not.')
                part = part[4:] if negate else part
                kind, body = part.split('(', 1)
                q = self.logic('(' + body, kind)
                q = ~q if negate else q
            else:
                column, _, expression = part.partition('.')
                q = self.condition(column, expression)
            result = q if result is None else (result | q if conjunction == 'or' else result & q)
        return result or Q()

    def apply(self, queryset, params):
        for key in params:
            if key in ('select', 'order', 'limit', 'offset', 'on_conflict', 'columns'):
                continue
            for value in params.getlist(key):
                if key in ('or', 'and'):
                    queryset = queryset.filter(self.logic(value, key))
                elif key in ('not.or', 'not.and'):
                    queryset = queryset.filter(~self.logic(value, key[4:]))
                else:
                    queryset = queryset.filter(self.condition(key, value))
        return queryset

    def order(self, queryset, text):
        if not text:
            return queryset
        terms = []
        for part in text.split(','):
            pieces = part.split('.')
            column, direction, nulls = pieces[0], 'asc', None
            for piece in pieces[1:]:
                if piece in ('asc', 'desc'):
                    direction = piece
                elif piece in ('nullsfirst', 'nullslast'):
                    nulls = piece
            expression = F(self.attr(column))
            if nulls is None:  # PostgreSQL : NULL en dernier en ASC, en premier en DESC
                nulls = 'nullslast' if direction == 'asc' else 'nullsfirst'
            kwargs = {'nulls_last': True} if nulls == 'nullslast' else {'nulls_first': True}
            terms.append(expression.asc(**kwargs) if direction == 'asc' else expression.desc(**kwargs))
        return queryset.order_by(*terms)


# ====================================================================== rendu des lignes

def json_value(value):
    if isinstance(value, UUID):
        return str(value)
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, Decimal):
        return float(value)
    return value


class Renderer:
    def __init__(self, request):
        self.request = request

    def scoped(self, table, queryset=None):
        viewset = make_viewset(table, self.request, 'list')
        base = viewset.get_queryset()
        return base if queryset is None else base.filter(pk__in=queryset.values('pk'))

    def render(self, table, objects, items):
        columns = table.column_map()
        rows = []
        for obj in objects:
            row = {}
            for item in items:
                if isinstance(item, Column):
                    if item.name == '*':
                        for col, attr in columns.items():
                            row[col] = json_value(getattr(obj, attr))
                    else:
                        if item.name not in columns:
                            raise PgError(400, '42703', f'column {table.name}.{item.name} does not exist')
                        row[item.alias] = json_value(getattr(obj, columns[item.name]))
            rows.append(row)
        keep = [True] * len(rows)
        for item in items:
            if isinstance(item, Embed):
                self.embed(table, objects, rows, item, keep)
        return [r for r, k in zip(rows, keep) if k]

    def relation(self, table, embed):
        """Trouve la relation d'un embed : FK vers la table nommée, FK nommée, ou relation inverse."""
        model = table.model
        target = TABLES.get(embed.name)
        hint = embed.hint
        for f in model._meta.concrete_fields:
            if not f.is_relation:
                continue
            related = TABLE_BY_MODEL.get(f.related_model)
            if hint and f.column != hint:
                continue
            if (target is not None and related is target) or (target is None and f.column == embed.name) \
                    or (hint and f.column == hint):
                return 'forward', f, TABLES.get(embed.name) or related
        if target is not None:
            for rel in model._meta.related_objects:
                if rel.related_model is target.model and (not hint or rel.field.column == hint):
                    return 'reverse', rel.field, target
        raise PgError(400, 'PGRST200', f"Could not find a relationship between '{table.name}' and '{embed.name}'")

    def embed(self, table, objects, rows, item, keep):
        kind, fk, target = self.relation(table, item)
        if kind == 'forward':
            ids = {getattr(o, fk.attname) for o in objects} - {None}
            children = self.scoped(target).filter(pk__in=ids)
            rendered = dict(zip([c.pk for c in children], self.render(target, list(children), item.children)))
            for i, obj in enumerate(objects):
                value = rendered.get(getattr(obj, fk.attname))
                rows[i][item.alias] = value
                if item.inner and value is None:
                    keep[i] = False
        else:
            parents = [o.pk for o in objects]
            children = list(self.scoped(target).filter(**{f'{fk.attname}__in': parents}))
            rendered = self.render(target, children, item.children)
            grouped = {}
            for child, row in zip(children, rendered):
                grouped.setdefault(getattr(child, fk.attname), []).append(row)
            for i, obj in enumerate(objects):
                rows[i][item.alias] = grouped.get(obj.pk, [])
                if item.inner and not rows[i][item.alias]:
                    keep[i] = False


# ====================================================================== vues

def make_viewset(table, request, action):
    viewset = table.viewset()
    viewset.request = request
    viewset.format_kwarg = None
    viewset.kwargs = {}
    viewset.args = ()
    viewset.action = action
    return viewset


def prefer(request, key):
    for part in request.headers.get('Prefer', '').replace(';', ',').split(','):
        name, _, value = part.strip().partition('=')
        if name == key:
            return value
    return None


def wants_object(request):
    return 'application/vnd.pgrst.object+json' in request.headers.get('Accept', '')


class AnyAccept(BaseContentNegotiation):
    """Accepte les types PostgREST (application/vnd.pgrst.object+json…) : réponse toujours en JSON."""

    def select_parser(self, request, parsers):
        return parsers[0] if parsers else None

    def select_renderer(self, request, renderers, format_suffix=None):
        return renderers[0], renderers[0].media_type


class PostgrestView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    renderer_classes = [JSONRenderer]
    content_negotiation_class = AnyAccept

    def handle_exception(self, exc):
        if isinstance(exc, PgError):
            return exc.response()
        if isinstance(exc, (exceptions.NotAuthenticated, exceptions.AuthenticationFailed)):
            return Response({'code': 'PGRST301', 'message': str(exc.detail), 'details': None, 'hint': None},
                            status=401)
        return super().handle_exception(exc)

    def table(self, name):
        table = TABLES.get(name)
        if table is None:
            raise PgError(404, '42P01', f'relation "public.{name}" does not exist')
        return table

    # -- lecture

    def get(self, request, table_name):
        table = self.table(table_name)
        renderer = Renderer(request)
        filters = Filters(table)
        queryset = filters.apply(renderer.scoped(table), request.query_params)
        queryset = filters.order(queryset, request.query_params.get('order'))
        total = queryset.count() if prefer(request, 'count') else None
        offset = int(request.query_params.get('offset') or 0)
        limit = request.query_params.get('limit')
        limit = min(int(limit), MAX_ROWS) if limit is not None else MAX_ROWS
        objects = list(queryset[offset:offset + limit])
        rows = renderer.render(table, objects, parse_select(request.query_params.get('select')))
        return self.respond(request, rows, total=total, offset=offset)

    def respond(self, request, rows, status=200, total=None, offset=0, representation=True):
        headers = {}
        if total is not None or rows is not None:
            count = len(rows or [])
            span = f'{offset}-{offset + count - 1}' if count else '*'
            headers['Content-Range'] = f'{span}/{total if total is not None else "*"}'
        if not representation:
            return Response(status=204 if status == 200 else status, headers=headers)
        if wants_object(request):
            if len(rows) != 1:
                return Response({
                    'code': 'PGRST116', 'details': f'The result contains {len(rows)} rows',
                    'hint': None, 'message': 'JSON object requested, multiple (or no) rows returned',
                }, status=406)
            return Response(rows[0], status=status, headers=headers)
        return Response(rows, status=status, headers=headers)

    # -- écriture

    def write_data(self, table, row):
        if not isinstance(row, dict):
            raise bad_request('Chaque ligne doit être un objet JSON.')
        data = {}
        for col, value in row.items():
            if col in table.ignored_on_write:
                continue
            data[col] = value
        return data

    def save(self, table, viewset, serializer):
        if not serializer.is_valid():
            raise validation_error(table.name, serializer.errors)
        try:
            with transaction.atomic():
                if serializer.instance is None:
                    viewset.perform_create(serializer)
                else:
                    viewset.perform_update(serializer)
        except exceptions.PermissionDenied:
            raise rls_error(table.name)
        except IntegrityError as exc:
            raise PgError(409, '23505', str(exc).split('\n')[0])
        except DjangoValidationError as exc:
            raise PgError(400, '22P02', '; '.join(exc.messages))
        return serializer.instance

    def post(self, request, table_name):
        table = self.table(table_name)
        if 'post' not in table.viewset.http_method_names:
            raise rls_error(table.name)
        body = request.data
        rows = body if isinstance(body, list) else [body]
        resolution = prefer(request, 'resolution')
        conflict = [c.strip() for c in (request.query_params.get('on_conflict') or '').split(',') if c.strip()]
        columns = table.column_map()
        created = []
        with transaction.atomic():
            for row in rows:
                data = self.write_data(table, row)
                existing = None
                if resolution:
                    keys = conflict or [table.model._meta.pk.column]
                    if all(k in row for k in keys):
                        lookup = {columns.get(k, k): row[k] for k in keys}
                        existing = table.model.objects.filter(**lookup).first()
                if existing is not None:
                    if resolution == 'ignore-duplicates':
                        continue
                    viewset = make_viewset(table, request, 'partial_update')
                    serializer = viewset.get_serializer(existing, data=data, partial=True)
                else:
                    viewset = make_viewset(table, request, 'create')
                    serializer = viewset.get_serializer(data=data)
                created.append(self.save(table, viewset, serializer))
            representation = prefer(request, 'return') == 'representation'
            rows_out = None
            if representation:
                renderer = Renderer(request)
                visible = renderer.scoped(table).filter(pk__in=[o.pk for o in created])
                by_pk = {o.pk: o for o in visible}
                ordered = [by_pk[o.pk] for o in created if o.pk in by_pk]
                rows_out = renderer.render(table, ordered, parse_select(request.query_params.get('select')))
        return self.respond(request, rows_out, status=201, representation=representation)

    def target_rows(self, request, table, action):
        renderer = Renderer(request)
        queryset = Filters(table).apply(renderer.scoped(table), request.query_params)
        viewset = make_viewset(table, request, action)
        return viewset, viewset.policy.scope(request.user, 'update' if action == 'partial_update' else 'delete',
                                             queryset)

    def patch(self, request, table_name):
        table = self.table(table_name)
        if not isinstance(request.data, dict):
            raise bad_request('Le corps d\'un PATCH doit être un objet JSON.')
        data = self.write_data(table, request.data)
        updated = []
        with transaction.atomic():
            if 'patch' in table.viewset.http_method_names:
                viewset, rows = self.target_rows(request, table, 'partial_update')
                for instance in list(rows):
                    serializer = viewset.get_serializer(instance, data=data, partial=True)
                    updated.append(self.save(table, viewset, serializer))
            return self.after_write(request, table, updated)

    def delete(self, request, table_name):
        table = self.table(table_name)
        deleted = []
        with transaction.atomic():
            if 'delete' in table.viewset.http_method_names:
                viewset, rows = self.target_rows(request, table, 'destroy')
                renderer = Renderer(request)
                items = parse_select(request.query_params.get('select'))
                for instance in list(rows):
                    rendered = renderer.render(table, [instance], items)
                    try:
                        viewset.perform_destroy(instance)
                    except exceptions.PermissionDenied:
                        raise rls_error(table.name)
                    deleted.extend(rendered)
        representation = prefer(request, 'return') == 'representation'
        return self.respond(request, deleted if representation else None, representation=representation)

    def after_write(self, request, table, instances):
        representation = prefer(request, 'return') == 'representation'
        rows_out = None
        if representation:
            renderer = Renderer(request)
            visible = {o.pk: o for o in renderer.scoped(table).filter(pk__in=[i.pk for i in instances])}
            rows_out = renderer.render(table, [visible[i.pk] for i in instances if i.pk in visible],
                                       parse_select(request.query_params.get('select')))
        return self.respond(request, rows_out, representation=representation)


# ====================================================================== RPC

def rpc_get_user_profile(request, args):
    from django.contrib.auth import get_user_model
    user = get_user_model().objects.filter(pk=args.get('_user_id')).first()
    if user is None:
        return []
    return [{'first_name': user.first_name, 'last_name': user.last_name, 'email': user.email,
             'pays_id': user.pays_id, 'is_active': user.is_active, 'phone': user.phone, 'localite': user.localite}]


def rpc_get_user_role(request, args):
    from django.contrib.auth import get_user_model
    return get_user_model().objects.filter(pk=args.get('_user_id')).values_list('role', flat=True).first()


def rpc_check_client_order_allowed(request, args):
    from apps.orders import services
    return services.check_client_order_allowed(request.user, args.get('_items') or [])


def rpc_update_order_with_items(request, args):
    from apps.orders import services
    try:
        total = services.update_order_with_items(request.user, args.get('_order_id'), args.get('_order'),
                                                 args.get('_items'))
    except services.OrderRpcError as exc:
        raise PgError(400, 'P0001', str(exc))
    return int(total) if total == total.to_integral_value() else float(total)


RPCS = {
    'get_user_profile': rpc_get_user_profile,
    'get_user_role': rpc_get_user_role,
    'check_client_order_allowed': rpc_check_client_order_allowed,
    'update_order_with_items': rpc_update_order_with_items,
}
# Fonctions existantes mais non exécutables par les utilisateurs (REVOKE EXECUTE côté Supabase)
REVOKED_RPCS = {'log_activity'}


class RpcView(PostgrestView):
    def post(self, request, function):
        if function in REVOKED_RPCS:
            raise PgError(403, '42501', f'permission denied for function {function}')
        handler = RPCS.get(function)
        if handler is None:
            raise PgError(404, 'PGRST202', f'Could not find the function public.{function} in the schema cache')
        args = request.data if isinstance(request.data, dict) else {}
        with transaction.atomic():
            return Response(handler(request, args))

    http_method_names = ['get', 'post', 'head', 'options']

    def get(self, request, function):
        return self.post(request, function)
