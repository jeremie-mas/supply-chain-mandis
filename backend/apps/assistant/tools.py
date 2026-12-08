"""Outils de l'assistant SCM (équivalent de executeTool dans supabase/functions/scm-assistant).

Comme la fonction Supabase (clé service_role), les requêtes ne passent pas par les règles
d'accès : le périmètre est appliqué ici, par pays selon le rôle.
"""
from datetime import timedelta

from django.utils import timezone

from apps.common.postgrest import json_value
from apps.inventory.models import Stock
from apps.orders.models import Order, OrderItem

ALL_COUNTRIES_ROLES = {'administrateur', 'manager_general', 'directeur_operations', 'comptable'}

# Déclarations des outils au format Gemini (types en MAJUSCULES)
FUNCTION_DECLARATIONS = [
    {
        'name': 'query_orders',
        'description': 'Liste les commandes filtrées par statut, statut de paiement, pays ou client.',
        'parameters': {
            'type': 'OBJECT',
            'properties': {
                'status': {'type': 'STRING', 'description': 'Statut : en_attente | validee | annulee'},
                'payment_status': {'type': 'STRING', 'description': 'Paiement : en_attente | paye | partiel'},
                'pays_id': {'type': 'STRING', 'description': 'Code pays : ci, sn, ml, bf, tg, bj'},
                'client': {'type': 'STRING', 'description': 'Filtre partiel sur le nom du client'},
                'limit': {'type': 'NUMBER', 'description': 'Nombre max de résultats (défaut 20, max 50)'},
            },
        },
    },
    {
        'name': 'query_low_stock',
        'description': "Liste les produits dont le stock est en dessous du seuil minimum d'alerte.",
        'parameters': {
            'type': 'OBJECT',
            'properties': {'pays_id': {'type': 'STRING', 'description': 'Code pays (optionnel)'}},
        },
    },
    {
        'name': 'query_top_products',
        'description': 'Top produits les plus vendus (par quantité commandée) sur une période donnée.',
        'parameters': {
            'type': 'OBJECT',
            'properties': {
                'days': {'type': 'NUMBER', 'description': 'Nombre de jours à analyser (défaut 30)'},
                'pays_id': {'type': 'STRING'},
                'limit': {'type': 'NUMBER', 'description': 'Top N résultats (défaut 5)'},
            },
        },
    },
    {
        'name': 'get_kpis',
        'description': "Retourne les KPIs globaux : commandes, chiffre d'affaires, paiements en attente, alertes stock.",
        'parameters': {
            'type': 'OBJECT',
            'properties': {
                'days': {'type': 'NUMBER', 'description': 'Période en jours (défaut 30)'},
                'pays_id': {'type': 'STRING'},
            },
        },
    },
    {
        'name': 'query_pending_payments',
        'description': 'Commandes validées dont le paiement est encore en attente.',
        'parameters': {'type': 'OBJECT', 'properties': {'pays_id': {'type': 'STRING'}}},
    },
]


def can_see_all_countries(role):
    return role in ALL_COUNTRIES_ROLES


def country_filter(queryset, ctx, requested):
    if can_see_all_countries(ctx['role']):
        if requested:
            queryset = queryset.filter(pays_id=requested)
    elif ctx['pays_id']:
        queryset = queryset.filter(pays_id=ctx['pays_id'])
    return queryset


def rows(queryset, *fields):
    return [{k: json_value(v) for k, v in row.items()} for row in queryset.values(*fields)]


def number(value, default):
    try:
        return int(value) if value is not None else default
    except (TypeError, ValueError):
        return default


def since(days):
    return timezone.now() - timedelta(days=days)


def low_stock_items(ctx, requested):
    stocks = country_filter(Stock.objects.select_related('product'), ctx, requested)
    items = []
    for s in stocks:
        if s.quantite <= s.seuil_min:
            items.append({
                'quantite': s.quantite, 'seuil_min': s.seuil_min, 'entrepot': s.entrepot, 'pays_id': s.pays_id,
                'products': {'name': s.product.name, 'reference': s.product.reference, 'unite': s.product.unite},
            })
    return items


def execute_tool(name, args, ctx):
    args = args or {}
    requested = args.get('pays_id')

    if name == 'query_orders':
        qs = Order.objects.order_by('-created_at')
        if args.get('status'):
            qs = qs.filter(status=args['status'])
        if args.get('payment_status'):
            qs = qs.filter(payment_status=args['payment_status'])
        if args.get('client'):
            qs = qs.filter(client__icontains=args['client'])
        qs = country_filter(qs, ctx, requested)[:min(number(args.get('limit'), 20), 50)]
        data = rows(qs, 'order_number', 'client', 'client_type', 'status', 'payment_status', 'total', 'pays_id',
                    'created_at')
        return {'count': len(data), 'orders': data}

    if name == 'query_low_stock':
        items = low_stock_items(ctx, requested)
        return {'count': len(items), 'items': items}

    if name == 'query_top_products':
        days = number(args.get('days'), 30)
        orders = country_filter(Order.objects.filter(status='validee', created_at__gte=since(days)), ctx, requested)
        ids = list(orders.values_list('id', flat=True))
        if not ids:
            return {'items': [], 'period_days': days}
        totals = {}
        for item in OrderItem.objects.filter(order_id__in=ids).values('product_name', 'quantity', 'unit_price'):
            cur = totals.setdefault(item['product_name'], {'quantity': 0, 'revenue': 0})
            cur['quantity'] += item['quantity']
            cur['revenue'] += item['quantity'] * float(item['unit_price'])
        top = sorted(({'name': n, **v} for n, v in totals.items()), key=lambda x: -x['quantity'])
        return {'period_days': days, 'items': top[:number(args.get('limit'), 5)]}

    if name == 'get_kpis':
        days = number(args.get('days'), 30)
        orders = rows(country_filter(Order.objects.filter(created_at__gte=since(days)), ctx, requested),
                      'status', 'payment_status', 'total', 'pays_id')
        validated = [o for o in orders if o['status'] == 'validee']
        pending = [o for o in validated if o['payment_status'] != 'paye']
        stocks = country_filter(Stock.objects.all(), ctx, requested).values('quantite', 'seuil_min')
        return {
            'period_days': days,
            'total_orders': len(orders),
            'validated_orders': len(validated),
            'revenue_fcfa': sum(o['total'] or 0 for o in validated),
            'pending_payments_count': len(pending),
            'pending_payments_amount': sum(o['total'] or 0 for o in pending),
            'low_stock_items': sum(1 for s in stocks if s['quantite'] <= s['seuil_min']),
        }

    if name == 'query_pending_payments':
        qs = Order.objects.filter(status='validee').exclude(payment_status='paye').order_by('-created_at')
        data = rows(country_filter(qs, ctx, requested)[:50], 'order_number', 'client', 'total', 'pays_id',
                    'payment_status')
        return {'count': len(data), 'orders': data}

    return {'error': f'Outil inconnu : {name}'}
