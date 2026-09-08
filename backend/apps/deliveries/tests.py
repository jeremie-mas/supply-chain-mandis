import uuid
from django.test import TestCase
from django.utils import timezone
from apps.accounts.models import User
from apps.catalog.models import Country, Product
from apps.orders.models import Order, OrderItem
from apps.orders.services import process_order_expedition, process_delivery_confirmation
from apps.deliveries.models import Expedition, Delivery, DeliveryIssue

class DeliveryBusinessRulesTests(TestCase):
    def setUp(self):
        self.pays = Country.objects.create(name='Cote d Ivoire', code='CI', currency='XOF')
        self.grossiste = User.objects.create(
            email='grossiste@test.com',
            role='client_grossiste',
            full_name='Grossiste Abidjan',
            pays_id=self.pays.id
        )
        self.product = Product.objects.create(
            name='Decodeur HD Mandis',
            reference='DEC-HD-001',
            category='Decodeur',
            prix_vente=12000,
            pays=self.pays
        )

    def test_payment_required_before_expedition(self):
        order = Order.objects.create(
            user=self.grossiste,
            pays=self.pays,
            client_name=self.grossiste.full_name,
            client_type='client_grossiste',
            status='en_attente',
            payment_status='non_paye',
            total_amount=12000
        )
        OrderItem.objects.create(order=order, product=self.product, quantity=1, unit_price=12000)
        with self.assertRaises(ValueError):
            process_order_expedition(order)

    def test_expedition_and_conforme_delivery_cycle(self):
        order = Order.objects.create(
            user=self.grossiste,
            pays=self.pays,
            client_name=self.grossiste.full_name,
            client_type='client_grossiste',
            status='en_attente',
            payment_status='paye',
            total_amount=12000
        )
        OrderItem.objects.create(order=order, product=self.product, quantity=1, unit_price=12000)
        process_order_expedition(order)

        expedition = Expedition.objects.get(order=order)
        delivery = Delivery.objects.get(expedition=expedition)
        self.assertEqual(expedition.status, 'expediee')
        self.assertEqual(delivery.status, 'en_cours')

        # Confirmation conforme
        process_delivery_confirmation(delivery, status='conforme', notes='Colis intact', operator_user=self.grossiste)
        delivery.refresh_from_db()
        expedition.refresh_from_db()
        order.refresh_from_db()

        self.assertEqual(delivery.status, 'livree')
        self.assertEqual(delivery.confirmation_status, 'conforme')
        self.assertEqual(expedition.status, 'recue')
        self.assertEqual(order.status, 'livree')
        self.assertEqual(order.delivery_confirmation_status, 'conforme')

    def test_delivery_litige_and_issue_recording(self):
        order = Order.objects.create(
            user=self.grossiste,
            pays=self.pays,
            client_name=self.grossiste.full_name,
            client_type='client_grossiste',
            status='en_attente',
            payment_status='paye',
            total_amount=12000
        )
        OrderItem.objects.create(order=order, product=self.product, quantity=1, unit_price=12000)
        process_order_expedition(order)

        delivery = Delivery.objects.get(expedition__order=order)
        process_delivery_confirmation(delivery, status='litige', notes='Ecran fendu', operator_user=self.grossiste)
        delivery.refresh_from_db()
        order.refresh_from_db()

        self.assertEqual(delivery.status, 'litige')
        self.assertEqual(delivery.confirmation_status, 'litige')
        self.assertEqual(order.delivery_confirmation_status, 'litige')
        issue = DeliveryIssue.objects.filter(delivery=delivery).first()
        self.assertIsNotNone(issue)
        self.assertEqual(issue.reported_by, self.grossiste)
