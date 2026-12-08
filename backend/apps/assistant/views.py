"""POST /api/v1/assistant/ : assistant SCM (remplace la fonction Supabase `scm-assistant`).

Même comportement : rôles autorisés, périmètre pays, Gemini avec appels d'outils (5 tours
maximum), nouvel essai sur 429 (3 tentatives, attente 3 s puis 6 s). La clé GEMINI_API_KEY
se configure dans backend/.env (deploy/backend.env en production) ; elle part dans l'en-tête x-goog-api-key, pas dans l'URL.
"""
import logging
import time

import requests
from django.conf import settings
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from .tools import FUNCTION_DECLARATIONS, can_see_all_countries, execute_tool

logger = logging.getLogger(__name__)

ALLOWED_ROLES = {
    'administrateur', 'manager_general', 'directeur_operations',
    'responsable_operations_pays', 'responsable_ventes',
    'comptable', 'responsable_logistique', 'responsable_regional',
}
API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent'


def call_gemini(body):
    url = API_URL.format(model=settings.GEMINI_MODEL)
    headers = {'content-type': 'application/json', 'x-goog-api-key': settings.GEMINI_API_KEY}
    for attempt in range(3):
        resp = requests.post(url, json=body, headers=headers, timeout=60)
        if resp.status_code == 429:
            if attempt < 2:
                logger.warning('Gemini 429 — nouvel essai %s dans %ss', attempt + 1, (attempt + 1) * 3)
                time.sleep((attempt + 1) * 3)
                continue
            return 429, None, 'rate_limit'
        if not resp.ok:
            return resp.status_code, None, resp.text
        return 200, resp.json(), None
    return 429, None, 'rate_limit'


class AssistantView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        user = request.user
        ctx = {'user_id': str(user.pk), 'role': user.role or 'client_direct', 'pays_id': user.pays_id}
        if ctx['role'] not in ALLOWED_ROLES:
            return Response({'error': "Accès refusé à l'assistant"}, status=403)
        if not settings.GEMINI_API_KEY:
            return Response({'error': 'Clé Gemini non configurée. Ajoutez GEMINI_API_KEY à la configuration du '
                                      'serveur (backend/.env en local, deploy/backend.env en production), '
                                      'puis redémarrez Django.'}, status=500)

        messages = request.data.get('messages') if isinstance(request.data, dict) else None
        messages = messages if isinstance(messages, list) else []
        scope = 'tous les pays' if can_see_all_countries(ctx['role']) \
            else f"uniquement le pays {ctx['pays_id'] or '(non défini)'}"
        system = f"""Tu es l'assistant SCM Pro, intégré à un outil de gestion de chaîne d'approvisionnement multi-pays (Afrique de l'Ouest, devise F CFA).
L'utilisateur "{user.first_name or ''} {user.last_name or ''}" a le rôle "{ctx['role']}" et a accès à {scope}.
RÈGLES :
- Utilise TOUJOURS les outils disponibles pour obtenir des données réelles. Ne jamais inventer de chiffres.
- Si l'utilisateur demande des données hors de son périmètre pays, explique-lui poliment la restriction.
- Réponds en français, de façon concise et structurée (listes, tableaux markdown si pertinent).
- Affiche les montants en F CFA avec séparateurs de milliers (ex : 1 500 000 F CFA).
- Si le résultat est vide, dis-le clairement."""

        # Historique au format Gemini : user/model (pas user/assistant)
        contents = [
            {'role': 'model' if m.get('role') == 'assistant' else 'user', 'parts': [{'text': str(m.get('content'))}]}
            for m in messages if isinstance(m, dict) and m.get('role') in ('user', 'assistant')
        ]

        try:
            for _ in range(5):
                status, data, err = call_gemini({
                    'system_instruction': {'parts': [{'text': system}]},
                    'contents': contents,
                    'tools': [{'function_declarations': FUNCTION_DECLARATIONS}],
                    'generationConfig': {'maxOutputTokens': 2048, 'temperature': 0.2},
                })
                if status != 200:
                    logger.error('Gemini API error %s %s', status, err)
                    if status == 429:
                        return Response({'error': 'Le service IA est temporairement surchargé. Patientez quelques '
                                                  'secondes et réessayez.'}, status=429)
                    if status in (400, 403):
                        return Response({'error': 'Clé API Gemini invalide. Vérifiez GEMINI_API_KEY.'}, status=500)
                    return Response({'error': f'Erreur Gemini ({status})'}, status=500)

                candidates = data.get('candidates') or []
                if not candidates:
                    return Response({'reply': "Réponse vide de l'IA, reformulez svp."})
                parts = (candidates[0].get('content') or {}).get('parts') or []
                calls = [p for p in parts if p.get('functionCall')]
                texts = [p for p in parts if p.get('text')]

                if calls:
                    contents.append({'role': 'model', 'parts': parts})
                    contents.append({'role': 'user', 'parts': [{
                        'functionResponse': {
                            'name': c['functionCall']['name'],
                            'response': {'result': execute_tool(c['functionCall']['name'],
                                                                c['functionCall'].get('args') or {}, ctx)},
                        },
                    } for c in calls]})
                    continue
                if texts:
                    return Response({'reply': '\n'.join(p['text'] for p in texts)})
                break
        except requests.RequestException as exc:
            logger.exception('scm-assistant error')
            return Response({'error': str(exc) or 'Erreur interne'}, status=500)

        return Response({'reply': "Je n'ai pas pu finaliser la réponse. Pouvez-vous reformuler votre question ?"})
