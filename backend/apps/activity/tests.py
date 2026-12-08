"""
Tests du bloc 1 : notifications et journal d'audit automatiques (effects.py).
La parité complète avec les triggers Supabase (35 scénarios) a été vérifiée jusqu'au bloc 6 par une
comparaison automatique avec la base Supabase rejouée, retirée avec le dossier supabase/ (2026-12-08).
"""
from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from apps.activity.models import ActivityLog, Notification
from apps.catalog.models import Pays, Product
from apps.inventory.models import Stock
from apps.orders.models import Order

User = get_user_model()


class AutomaticEffectsTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.tg = Pays.objects.create(id='tg', nom='Togo', code='TG')
        cls.ci = Pays.objects.create(id='ci', nom="Côte d'Ivoire", code='CI')
        cls.boutique = User.objects.create_user(email='b@test.dev', password='x-123456', role='boutique',
                                                pays=cls.tg, first_name='Bou', last_name='Tique')
        cls.manager = User.objects.create_user(email='m@test.dev', password='x-123456', role='manager_general')
        cls.rop_tg = User.objects.create_user(email='r-tg@test.dev', password='x-123456',
                                              role='responsable_operations_pays', pays=cls.tg)
        cls.rop_ci = User.objects.create_user(email='r-ci@test.dev', password='x-123456',
                                              role='responsable_operations_pays', pays=cls.ci)
        cls.ancien = User.objects.create_user(email='old@test.dev', password='x-123456', role='manager_general',
                                              is_active=False)

    def test_commande_creee_par_l_api(self):
        self.client.force_authenticate(self.boutique)
        response = self.client.post('/api/v1/orders/orders/', {
            'client': 'Ma boutique', 'client_type': 'boutique', 'pays_id': 'tg', 'total': 1500,
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        log = ActivityLog.objects.get(module='orders')
        # Auteur = utilisateur connecté (auth.uid())
        self.assertEqual((log.user_id, log.user_name, log.user_role, log.action),
                         (self.boutique.pk, 'Bou Tique', 'boutique', 'create'))
        recipients = set(Notification.objects.filter(title='Nouvelle commande à valider')
                         .values_list('user_id', flat=True))
        # Responsable pays du Togo seulement, et pas les comptes désactivés
        self.assertEqual(recipients, {self.manager.pk, self.rop_tg.pk})

    def test_validation_ventes_notifie_le_client(self):
        order = Order.objects.create(order_number='CMD-1', client='B', client_type='boutique', pays=self.tg,
                                     created_by=self.boutique.pk, total=900)
        order.status = 'validee_ventes'
        order.save()
        self.assertTrue(Notification.objects.filter(
            user=self.boutique, title='Votre commande est validée',
            message='Commande CMD-1 validée — vous pouvez procéder au paiement').exists())
        self.assertEqual(ActivityLog.objects.get(action='status_change').user_name, 'Système')

    def test_alerte_stock_bas_une_seule_fois(self):
        product = Product.objects.create(name='Kit', reference='KIT', category='Kit Parabole')
        stock = Stock.objects.create(product=product, pays=self.tg, quantite=20, seuil_min=10)
        for quantite in (8, 5):
            stock.quantite = quantite
            stock.save()
        alerts = Notification.objects.filter(title='Stock bas', user=self.manager)
        self.assertEqual(alerts.count(), 1)
        self.assertEqual(alerts.get().message, 'Le produit "Kit" au Togo est à 8 unités (seuil: 10)')

    def test_nouvel_utilisateur(self):
        User.objects.create_user(email='new@test.dev', password='x-123456')
        notifications = Notification.objects.filter(title='Nouvel utilisateur', message__endswith='new@test.dev')
        self.assertEqual([(n.user_id, n.message) for n in notifications],
                         [(self.manager.pk, 'Un nouveau compte a été créé : new@test.dev')])
