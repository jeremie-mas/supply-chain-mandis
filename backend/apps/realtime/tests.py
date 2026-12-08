"""Tests du temps réel (journal `realtime_changes` et GET /realtime/v1/changes)."""
from django.contrib.auth import get_user_model
from django.db import transaction
from rest_framework.test import APITestCase

from apps.activity import effects
from apps.activity.models import Notification
from apps.catalog.models import Pays, Product
from apps.inventory.models import Stock
from apps.orders.models import Order, OrderItem
from apps.realtime.models import Change

User = get_user_model()


class RealtimeChangesTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.tg = Pays.objects.create(id='tg', nom='Togo', code='TG')
        cls.ci = Pays.objects.create(id='ci', nom="Côte d'Ivoire", code='CI')
        cls.boutique = User.objects.create_user(email='b@test.dev', password='x-123456', role='boutique', pays=cls.tg)
        cls.other = User.objects.create_user(email='o@test.dev', password='x-123456', role='boutique', pays=cls.tg)
        cls.manager = User.objects.create_user(email='m@test.dev', password='x-123456', role='manager_general')

    def cursor(self, user):
        self.client.force_authenticate(user)
        response = self.client.get('/realtime/v1/changes', {'tables': 'notifications,orders,stock_movements'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['events'], [])
        return response.data['cursor']

    def poll(self, user, since, tables='notifications,orders,stock_movements'):
        self.client.force_authenticate(user)
        response = self.client.get('/realtime/v1/changes', {'since': since, 'tables': tables})
        self.assertEqual(response.status_code, 200)
        return response.data

    def test_authentification_requise(self):
        self.assertEqual(self.client.get('/realtime/v1/changes').status_code, 401)

    def test_notification_visible_par_son_destinataire_seulement(self):
        start = self.cursor(self.boutique)
        with self.captureOnCommitCallbacks(execute=True):
            effects.notify(User.objects.filter(pk=self.boutique.pk), 'Titre', 'Message', 'info', None)
        data = self.poll(self.boutique, start)
        self.assertEqual([(e['table'], e['eventType']) for e in data['events']], [('notifications', 'INSERT')])
        self.assertEqual(data['events'][0]['new']['user_id'], str(self.boutique.pk))
        self.assertEqual(data['events'][0]['new']['message'], 'Message')
        self.assertEqual(self.poll(self.other, start)['events'], [])
        # le curseur avance : rien de nouveau au tour suivant
        self.assertEqual(self.poll(self.boutique, data['cursor'])['events'], [])

    def test_mise_a_jour_et_suppression(self):
        notification = Notification.objects.create(user=self.boutique, title='T', message='M', type='info')
        start = self.cursor(self.boutique)
        with self.captureOnCommitCallbacks(execute=True):
            notification.is_read = True
            notification.save()
        update = self.poll(self.boutique, start)
        self.assertEqual([e['eventType'] for e in update['events']], ['UPDATE'])
        self.assertTrue(update['events'][0]['new']['is_read'])
        with self.captureOnCommitCallbacks(execute=True):
            pk = notification.pk
            notification.delete()
        events = self.poll(self.boutique, update['cursor'])['events']
        self.assertEqual([e['eventType'] for e in events], ['DELETE'])
        self.assertEqual(events[0]['old'], {'id': str(pk)})

    def test_transaction_annulee_ne_publie_rien(self):
        start = self.cursor(self.manager)
        with self.captureOnCommitCallbacks(execute=True):
            try:
                with transaction.atomic():
                    Notification.objects.create(user=self.manager, title='T', message='M', type='info')
                    raise RuntimeError
            except RuntimeError:
                pass
        self.assertEqual(self.poll(self.manager, start)['events'], [])

    def test_seules_les_tables_demandees(self):
        start = self.cursor(self.manager)
        with self.captureOnCommitCallbacks(execute=True):
            Notification.objects.create(user=self.manager, title='T', message='M', type='info')
        self.assertEqual(self.poll(self.manager, start, tables='orders')['events'], [])

    def test_expedition_publie_les_mouvements_de_stock(self):
        product = Product.objects.create(name='Kit', reference='KIT', category='Kit Parabole')
        Stock.objects.create(product=product, pays=self.tg, quantite=20, seuil_min=1)
        order = Order.objects.create(order_number='CMD-9', client='B', client_type='boutique', pays=self.tg,
                                     created_by=self.boutique.pk, total=900, payment_status='paye',
                                     status='validee_ventes')
        OrderItem.objects.create(order=order, product=product, product_name='Kit', quantity=2, unit_price=450)
        start = self.cursor(self.manager)
        with self.captureOnCommitCallbacks(execute=True):
            order.status = 'en_livraison'
            order.save()
        events = self.poll(self.manager, start)['events']
        tables = [(e['table'], e['eventType']) for e in events]
        self.assertIn(('orders', 'UPDATE'), tables)
        self.assertIn(('stock_movements', 'INSERT'), tables)
        # une boutique d'un autre périmètre ne voit pas la commande
        self.assertNotIn('orders', {e['table'] for e in self.poll(self.other, start)['events']})
