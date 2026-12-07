"""
Tests de l'étape A4 : effets automatiques des commandes (triggers Supabase), fonctions RPC
check_client_order_allowed / update_order_with_items et opérations groupées.
"""
from datetime import date, timedelta

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from apps.activity.models import Notification
from apps.catalog.models import ClientProductAccess, Pays, Product
from apps.inventory.models import Decoder, Stock, StockMovement

from .models import Order, OrderItem, Voucher

User = get_user_model()


class OrderFlowTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.tg = Pays.objects.create(id='tg', nom='Togo', code='TG')
        cls.ci = Pays.objects.create(id='ci', nom="Côte d'Ivoire", code='CI')
        cls.decoder = Product.objects.create(name='Décodeur', reference='STB', category='Décodeur', unite='carton')
        cls.voucher_product = Product.objects.create(
            name='Abonnement', reference='ABO', category='Voucher', voucher_formule='queen',
        )
        cls.boutique = User.objects.create_user(email='b@test.dev', password='x-123456', role='boutique', pays=cls.tg)
        cls.ventes = User.objects.create_user(email='v@test.dev', password='x-123456', role='responsable_ventes', pays=cls.tg)
        cls.manager = User.objects.create_user(email='m@test.dev', password='x-123456', role='manager_general', pays=cls.tg)

    def setUp(self):
        self.order = Order.objects.create(
            order_number='CMD-1', client='B', client_type='boutique', pays=self.tg, created_by=self.boutique.pk,
        )
        OrderItem.objects.create(order=self.order, product=self.decoder, product_name='Décodeur', quantity=2, unit_price=100)
        OrderItem.objects.create(order=self.order, product=self.voucher_product, product_name='Abo', quantity=3, unit_price=10)
        Stock.objects.create(product=self.decoder, pays=self.tg, quantite=5)
        Stock.objects.create(product=self.voucher_product, pays=self.tg, quantite=1)

    def as_(self, user):
        self.client.force_authenticate(user)
        return self.client

    def patch_order(self, user, data):
        return self.as_(user).patch(f'/api/v1/orders/orders/{self.order.pk}/', data, format='json')

    # ---- triggers

    def test_paiement_valide_fait_passer_en_preparation(self):
        response = self.patch_order(self.ventes, {'status': 'validee_do', 'payment_status': 'paye'})
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['status'], 'en_preparation')
        self.assertIsNotNone(response.data['payment_validated_at'])

    def test_validation_ventes_sort_le_stock(self):
        self.patch_order(self.ventes, {'status': 'validee_ventes'})
        self.assertEqual(Stock.objects.get(product=self.decoder).quantite, 3)
        self.assertEqual(Stock.objects.get(product=self.voucher_product).quantite, 0)  # GREATEST(0, …)
        movement = StockMovement.objects.get(product=self.decoder)
        self.assertEqual(
            (movement.type, movement.quantite, movement.unite, movement.raison, movement.user_name),
            ('sortie', 2, 'carton', 'Commande validée CMD-1', 'Système'),
        )
        # Pas de nouvel effet si le statut ne change pas
        self.patch_order(self.ventes, {'status': 'validee_ventes', 'notes': 'x'})
        self.assertEqual(StockMovement.objects.count(), 2)

    def test_expedition_vend_les_cartons_et_attribue_les_vouchers(self):
        for carton, statuses in (('C1', ['en_stock', 'en_stock']), ('C2', ['en_stock', 'vendu']),
                                 ('C3', ['en_stock']), ('C4', ['en_stock'])):
            for n, status_ in enumerate(statuses):
                Decoder.objects.create(serial_number=f'{carton}-{n}', carton_no=carton, product=self.decoder,
                                       pays=self.tg, status=status_)
        Decoder.objects.create(serial_number='CI-1', carton_no='C0', product=self.decoder, pays=self.ci)
        future = date.today() + timedelta(days=30)
        for n, (pays, expiration) in enumerate([(None, future + timedelta(days=1)), (self.tg, future),
                                                 (self.ci, future), (self.tg, date.today() - timedelta(days=1)),
                                                 (None, future + timedelta(days=5)), (None, future + timedelta(days=9))]):
            Voucher.objects.create(voucher_number=f'V{n}', secret_number='s', expiration_date=expiration,
                                   formule='queen', pays=pays)

        response = self.patch_order(self.ventes, {'status': 'en_livraison'})
        self.assertEqual(response.status_code, 200, response.data)

        # 2 cartons complets en stock, par ordre de numéro : C1 et C3 (C2 est entamé)
        sold = set(Decoder.objects.filter(status='vendu', assigned_order=self.order).values_list('carton_no', flat=True))
        self.assertEqual(sold, {'C1', 'C3'})
        # 3 vouchers du pays ou sans pays, non expirés, les plus proches de l'expiration
        assigned = set(Voucher.objects.filter(assigned_order=self.order).values_list('voucher_number', flat=True))
        self.assertEqual(assigned, {'V1', 'V0', 'V4'})
        self.assertTrue(all(v.assigned_to_user_id == self.boutique.pk and v.status == 'attribue'
                            for v in Voucher.objects.filter(assigned_order=self.order)))
        notification = Notification.objects.get(user=self.boutique)
        self.assertEqual(notification.message, '3 voucher(s) ont été attribués à votre commande CMD-1.')
        self.assertEqual((notification.type, notification.link), ('voucher', '/dashboard/products'))
        # Sortie de stock à l'expédition
        self.assertEqual(StockMovement.objects.get(product=self.decoder).raison, 'Commande expédiée CMD-1')
        self.assertEqual(Stock.objects.get(product=self.decoder).quantite, 3)

    # ---- check_client_order_allowed

    def check(self, user, items):
        return self.as_(user).post('/api/v1/orders/orders/check-allowed/', {'items': items}, format='json').data

    def test_quota_et_produits_autorises(self):
        items = [{'product_id': str(self.decoder.pk), 'product_name': 'Décodeur', 'quantity': 4}]
        self.assertEqual(self.check(self.manager, items), {'allowed': True, 'errors': []})
        self.assertEqual(self.check(self.boutique, items)['errors'][0]['reason'], 'not_allowed')
        ClientProductAccess.objects.create(user=self.boutique, product=self.decoder, monthly_quota=5)
        result = self.check(self.boutique, items)  # 2 déjà commandés ce mois-ci
        self.assertEqual(result['errors'], [{
            'product_id': str(self.decoder.pk), 'product_name': 'Décodeur', 'reason': 'quota_exceeded',
            'quota': 5, 'used': 2, 'requested': 4,
        }])
        Order.objects.filter(pk=self.order.pk).update(status='annulee')
        self.assertEqual(self.check(self.boutique, items), {'allowed': True, 'errors': []})

    # ---- update_order_with_items

    def update(self, user, order=None, items=None):
        return self.as_(user).post(f'/api/v1/orders/orders/{self.order.pk}/update-with-items/', {
            'order': order or {}, 'items': items,
        }, format='json')

    def test_modification_atomique(self):
        response = self.update(self.boutique, {'client': 'Nouveau', 'notes': '  ', 'locality_commune': ''}, [
            {'product_id': str(self.decoder.pk), 'product_name': 'Décodeur', 'quantity': 3, 'unit_price': 100},
            {'product_id': '', 'product_name': 'Libre', 'quantity': 1, 'unit_price': 50, 'voucher_formule': ''},
        ])
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data, {'total': 350})
        self.order.refresh_from_db()
        self.assertEqual((self.order.client, self.order.notes, self.order.total), ('Nouveau', None, 350))
        self.assertEqual(self.order.order_items.count(), 2)

    def test_modification_refusee(self):
        item = [{'product_id': None, 'product_name': 'X', 'quantity': 1, 'unit_price': 1}]
        self.assertEqual(self.update(self.boutique, items=[]).data['message'],
                         'La commande doit contenir au moins un article.')
        self.assertEqual(self.update(self.boutique, items=[{**item[0], 'quantity': 0}]).data['message'],
                         'Quantité ou prix unitaire invalide.')
        other = User.objects.create_user(email='o@test.dev', password='x-123456', role='boutique', pays=self.tg)
        self.assertEqual(self.update(other, items=item).data['message'], 'Commande introuvable ou non autorisée.')
        Order.objects.filter(pk=self.order.pk).update(status='en_livraison')
        self.assertEqual(self.update(self.boutique, items=item).data['message'],
                         'Cette commande ne peut plus être modifiée (statut : en_livraison).')
        self.assertEqual(self.order.order_items.count(), 2)


class BulkOperationTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.tg = Pays.objects.create(id='tg', nom='Togo', code='TG')
        cls.manager = User.objects.create_user(email='m@test.dev', password='x-123456', role='manager_general', pays=cls.tg)
        cls.boutique = User.objects.create_user(email='b@test.dev', password='x-123456', role='boutique', pays=cls.tg)

    def test_upsert_vouchers_sur_le_numero(self):
        self.client.force_authenticate(self.manager)
        Voucher.objects.create(voucher_number='V1', secret_number='old', expiration_date=date(2030, 1, 1), formule='queen')
        response = self.client.post('/api/v1/orders/vouchers/upsert/', [
            {'voucher_number': 'V1', 'secret_number': 'new', 'expiration_date': '2030-01-01', 'formule': 'queen'},
            {'voucher_number': 'V2', 'secret_number': 's2', 'expiration_date': '2030-01-01', 'formule': 'king'},
        ], format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(Voucher.objects.get(voucher_number='V1').secret_number, 'new')
        self.assertEqual(Voucher.objects.count(), 2)
        # Refusé à un rôle non gestionnaire, sans rien écrire
        self.client.force_authenticate(self.boutique)
        denied = self.client.post('/api/v1/orders/vouchers/upsert/', [
            {'voucher_number': 'V3', 'secret_number': 's', 'expiration_date': '2030-01-01', 'formule': 'queen'},
        ], format='json')
        self.assertEqual(denied.status_code, 403)
        self.assertEqual(Voucher.objects.count(), 2)

    def test_insertion_multiple_tout_ou_rien(self):
        order = Order.objects.create(order_number='CMD-B', client='B', client_type='boutique', pays=self.tg,
                                     created_by=self.boutique.pk)
        self.client.force_authenticate(self.boutique)
        rows = [{'order_id': str(order.pk), 'product_name': 'A', 'quantity': 1, 'unit_price': 1},
                {'order_id': str(order.pk), 'product_name': 'B', 'quantity': 2, 'unit_price': 1}]
        self.assertEqual(self.client.post('/api/v1/orders/order-items/', rows, format='json').status_code, 201)
        self.assertEqual(order.order_items.count(), 2)
        bad = rows + [{'order_id': str(order.pk), 'product_name': 'C'}]
        self.assertEqual(self.client.post('/api/v1/orders/order-items/', bad, format='json').status_code, 400)
        self.assertEqual(order.order_items.count(), 2)

    def test_notifications_marquees_lues_en_groupe(self):
        mine = [Notification.objects.create(user=self.boutique, title='T', message='M') for _ in range(2)]
        other = Notification.objects.create(user=self.manager, title='T', message='M')
        self.client.force_authenticate(self.boutique)
        response = self.client.patch('/api/v1/activity/notifications/bulk/', {
            'ids': [str(n.pk) for n in mine + [other]], 'values': {'is_read': True},
        }, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(len(response.data), 2)
        other.refresh_from_db()
        self.assertFalse(other.is_read)
        self.assertEqual(Notification.objects.filter(is_read=True).count(), 2)
