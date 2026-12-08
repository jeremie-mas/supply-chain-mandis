"""GET /healthz : contrôle de santé pour Docker (sans authentification, sans données)."""
from django.db import connection
from django.http import JsonResponse


def healthz(request):
    try:
        with connection.cursor() as cursor:
            cursor.execute('SELECT 1')
    except Exception:  # base indisponible : le conteneur est déclaré en mauvaise santé
        return JsonResponse({'status': 'error', 'database': False}, status=503)
    return JsonResponse({'status': 'ok', 'database': True})
