"""Tests de l'assistant SCM (Gemini simulé)."""
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import override_settings
from rest_framework.test import APITestCase

from apps.catalog.models import Pays, Product
from apps.inventory.models import Stock
from apps.orders.models import Order

User = get_user_model()


def gemini(*payloads):
    """Réponses successives de l'API Gemini."""
    responses = []
    for status, body in payloads:
        resp = mock.Mock(status_code=status, ok=status < 400, text=str(body))
        resp.json.return_value = body
        responses.append(resp)
    return mock.patch('apps.assistant.views.requests.post', side_effect=responses)


def call(name, **args):
    return 200, {'candidates': [{'content': {'parts': [{'functionCall': {'name': name, 'args': args}}]}}]}


def text(reply):
    return 200, {'candidates': [{'content': {'parts': [{'text': reply}]}}]}


@override_settings(GEMINI_API_KEY='cle-de-test')
class AssistantTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.tg = Pays.objects.create(id='tg', nom='Togo', code='TG')
        cls.ci = Pays.objects.create(id='ci', nom="Côte d'Ivoire", code='CI')
        cls.manager = User.objects.create_user(email='m@test.dev', password='x-123456', role='manager_general')
        cls.rop_tg = User.objects.create_user(email='r@test.dev', password='x-123456',
                                              role='responsable_operations_pays', pays=cls.tg)
        cls.boutique = User.objects.create_user(email='b@test.dev', password='x-123456', role='boutique', pays=cls.tg)
        for n, pays in (('CMD-TG', cls.tg), ('CMD-CI', cls.ci)):
            Order.objects.create(order_number=n, client='Client ' + n, client_type='boutique', pays=pays,
                                 created_by=cls.manager.pk, total=1000, status='validee')
        product = Product.objects.create(name='Kit', reference='KIT', category='Kit Parabole')
        Stock.objects.create(product=product, pays=cls.tg, quantite=2, seuil_min=10)

    def ask(self, user, question='Bonjour'):
        self.client.force_authenticate(user)
        return self.client.post('/api/v1/assistant/', {'messages': [{'role': 'user', 'content': question}]},
                                format='json')

    def test_role_non_autorise(self):
        response = self.ask(self.boutique)
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data['error'], "Accès refusé à l'assistant")

    @override_settings(GEMINI_API_KEY='')
    def test_cle_absente(self):
        response = self.ask(self.manager)
        self.assertEqual(response.status_code, 500)
        self.assertIn('GEMINI_API_KEY', response.data['error'])

    def test_appel_d_outil_puis_reponse(self):
        with gemini(call('query_orders'), text('Deux commandes.')) as post:
            response = self.ask(self.manager, 'Mes commandes ?')
        self.assertEqual(response.data, {'reply': 'Deux commandes.'})
        second = post.call_args_list[1].kwargs
        self.assertEqual(second['headers']['x-goog-api-key'], 'cle-de-test')
        self.assertNotIn('key=', post.call_args_list[1].args[0])
        result = second['json']['contents'][-1]['parts'][0]['functionResponse']['response']['result']
        self.assertEqual(result['count'], 2)

    def test_perimetre_pays(self):
        with gemini(call('query_orders', pays_id='ci'), text('ok')) as post:
            self.ask(self.rop_tg)
        result = post.call_args_list[1].kwargs['json']['contents'][-1]['parts'][0]['functionResponse']['response']['result']
        # un responsable pays ne voit que son pays, même s'il en demande un autre
        self.assertEqual([o['order_number'] for o in result['orders']], ['CMD-TG'])

    def test_kpis_et_stock_bas(self):
        with gemini(call('get_kpis'), call('query_low_stock'), text('ok')) as post:
            self.ask(self.manager)
        contents = post.call_args_list[2].kwargs['json']['contents']
        kpis = contents[-3]['parts'][0]['functionResponse']['response']['result']
        low = contents[-1]['parts'][0]['functionResponse']['response']['result']
        self.assertEqual((kpis['total_orders'], kpis['validated_orders'], kpis['revenue_fcfa'],
                          kpis['low_stock_items']), (2, 2, 2000, 1))
        self.assertEqual(low['items'][0]['products']['reference'], 'KIT')

    @mock.patch('apps.assistant.views.time.sleep')
    def test_surcharge(self, sleep):
        with gemini((429, {}), (429, {}), (429, {})):
            response = self.ask(self.manager)
        self.assertEqual(response.status_code, 429)
        self.assertEqual(sleep.call_count, 2)

    def test_cle_invalide(self):
        with gemini((400, {'error': 'bad key'})):
            response = self.ask(self.manager)
        self.assertEqual(response.status_code, 500)
        self.assertIn('invalide', response.data['error'])
