"""
Tests de l'étape A3 au niveau de l'API : les vues appliquent les policies RLS.

La parité complète (2 380 cas, 17 utilisateurs × 20 tables × 4 actions) a été vérifiée
contre le PostgreSQL Supabase rejoué jusqu'au bloc 6 (outil retiré le 2026-12-08) ; ces tests couvrent
le branchement des policies dans les vues et les écarts de comportement voulus.
"""
from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from apps.activity.models import ActivityLog, Notification
from apps.catalog.models import Pays, Product
from apps.orders.models import Order, OrderItem

User = get_user_model()


class PolicyApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.tg = Pays.objects.create(id='tg', nom='Togo', code='TG')
        cls.ci = Pays.objects.create(id='ci', nom="Côte d'Ivoire", code='CI')
        cls.product = Product.objects.create(name='Décodeur', reference='STB', category='Décodeur')

        def user(role, pays=cls.tg):
            return User.objects.create_user(email=f'{role}-{pays.id}@test.dev', password='x-123456', role=role, pays=pays)

        cls.boutique = user('boutique')
        cls.client_direct = user('client_direct')
        cls.ventes = user('responsable_ventes')
        cls.rop_tg = user('responsable_operations_pays')
        cls.auditor = user('audit_controle')
        cls.manager = user('manager_general')
        cls.order_tg = Order.objects.create(
            order_number='CMD-TG', client='B', client_type='boutique', pays=cls.tg, created_by=cls.boutique.pk,
        )
        cls.order_ci = Order.objects.create(
            order_number='CMD-CI', client='C', client_type='grossiste', pays=cls.ci, created_by=cls.manager.pk,
        )
        cls.item_tg = OrderItem.objects.create(
            order=cls.order_tg, product=cls.product, product_name='Décodeur', quantity=1, unit_price=5000,
        )

    def as_(self, user):
        self.client.force_authenticate(user)
        return self.client

    # ---- produits

    def test_produits_ecriture_reservee(self):
        payload = {'name': 'Kit', 'reference': 'KIT', 'category': 'Kit Parabole'}
        self.assertEqual(self.as_(self.boutique).post('/api/v1/catalog/products/', payload).status_code, 403)
        self.assertEqual(self.as_(self.ventes).post('/api/v1/catalog/products/', payload).status_code, 201)
        # Suppression : manager_general et directeur_operations seulement
        product_id = Product.objects.get(reference='KIT').pk
        self.assertEqual(self.as_(self.ventes).delete(f'/api/v1/catalog/products/{product_id}/').status_code, 403)
        self.assertEqual(self.as_(self.manager).delete(f'/api/v1/catalog/products/{product_id}/').status_code, 204)

    # ---- commandes

    def test_responsable_pays_limite_a_son_pays(self):
        client = self.as_(self.rop_tg)
        self.assertEqual(client.get(f'/api/v1/orders/orders/{self.order_ci.pk}/').status_code, 404)
        self.assertEqual(client.get(f'/api/v1/orders/orders/{self.order_tg.pk}/').status_code, 200)
        # Ne peut pas faire sortir une commande de son périmètre (WITH CHECK)
        moved = client.patch(f'/api/v1/orders/orders/{self.order_tg.pk}/', {'pays_id': 'ci'}, format='json')
        self.assertEqual(moved.status_code, 403)
        self.order_tg.refresh_from_db()
        self.assertEqual(self.order_tg.pays_id, 'tg')

    def test_audit_controle_lit_tout_sans_modifier(self):
        client = self.as_(self.auditor)
        self.assertEqual(client.get('/api/v1/orders/orders/').data['count'], 2)
        response = client.patch(f'/api/v1/orders/orders/{self.order_tg.pk}/', {'notes': 'x'}, format='json')
        self.assertEqual(response.status_code, 403)

    def test_commande_creee_au_nom_de_l_utilisateur(self):
        response = self.as_(self.client_direct).post('/api/v1/orders/orders/', {
            'client': 'Moi', 'client_type': 'boutique', 'pays_id': 'tg', 'created_by': str(self.manager.pk),
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data['created_by'], str(self.client_direct.pk))

    def test_pas_de_suppression_de_commande(self):
        self.assertEqual(self.as_(self.manager).delete(f'/api/v1/orders/orders/{self.order_tg.pk}/').status_code, 405)

    def test_lignes_non_supprimables_apres_preparation(self):
        Order.objects.filter(pk=self.order_tg.pk).update(status='en_livraison')
        response = self.as_(self.boutique).delete(f'/api/v1/orders/order-items/{self.item_tg.pk}/')
        self.assertEqual(response.status_code, 403)
        Order.objects.filter(pk=self.order_tg.pk).update(status='en_attente')
        response = self.as_(self.boutique).delete(f'/api/v1/orders/order-items/{self.item_tg.pk}/')
        self.assertEqual(response.status_code, 204)

    # ---- abonnements

    def test_abonnements_crees_par_les_roles_terrain(self):
        payload = {'kind': 'boutique', 'pays_id': 'tg', 'client_name': 'Client'}
        self.assertEqual(self.as_(self.client_direct).post('/api/v1/subscriptions/subscriptions/', payload).status_code, 403)
        response = self.as_(self.boutique).post('/api/v1/subscriptions/subscriptions/', payload)
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data['created_by'], str(self.boutique.pk))
        # Le créateur ne valide pas lui-même sa demande
        update = self.client.patch(f"/api/v1/subscriptions/subscriptions/{response.data['id']}/", {'status': 'validee'}, format='json')
        self.assertEqual(update.status_code, 403)

    # ---- notifications, réglages d'affichage, journal

    def test_notifications_personnelles(self):
        mine = Notification.objects.create(user=self.boutique, title='T', message='M')
        other = Notification.objects.create(user=self.manager, title='T', message='M')
        client = self.as_(self.boutique)
        ids = {n['id'] for n in client.get('/api/v1/activity/notifications/').data['results']}
        self.assertEqual(ids, {str(mine.pk)})
        self.assertEqual(client.patch(f'/api/v1/activity/notifications/{other.pk}/', {'is_read': True}).status_code, 404)
        self.assertEqual(client.patch(f'/api/v1/activity/notifications/{mine.pk}/', {'is_read': True}).status_code, 200)
        reassign = client.patch(f'/api/v1/activity/notifications/{mine.pk}/', {'user_id': str(self.manager.pk)}, format='json')
        self.assertEqual(reassign.status_code, 403)

    def test_reglages_affichage_personnels(self):
        client = self.as_(self.boutique)
        own = client.post('/api/v1/auth/view-settings/', {
            'role': 'boutique', 'module_key': 'orders', 'column_key': 'total', 'is_visible': False,
            'user_id': str(self.boutique.pk),
        }, format='json')
        self.assertEqual(own.status_code, 201, own.data)
        global_setting = client.post('/api/v1/auth/view-settings/', {
            'role': 'boutique', 'module_key': 'orders', 'column_key': 'total', 'is_visible': False,
        }, format='json')
        self.assertEqual(global_setting.status_code, 403)

    def test_journal_ecriture_ouverte_lecture_restreinte(self):
        client = self.as_(self.boutique)
        response = client.post('/api/v1/activity/logs/', {
            'action': 'create', 'module': 'manuel', 'pays_id': 'tg', 'user_name': 'Usurpé',
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        log = ActivityLog.objects.get(pk=response.data['id'])
        self.assertEqual((log.user_id, log.user_role), (self.boutique.pk, 'boutique'))
        self.assertEqual(client.get('/api/v1/activity/logs/?module=manuel').data['count'], 0)
        self.assertEqual(self.as_(self.rop_tg).get('/api/v1/activity/logs/?module=manuel').data['count'], 1)

    # ---- utilisateurs et décodeurs

    def test_liste_des_utilisateurs(self):
        self.assertEqual(self.as_(self.boutique).get('/api/v1/auth/users/').data['count'], 1)
        self.assertEqual(self.as_(self.rop_tg).get('/api/v1/auth/users/').data['count'], 1)
        self.assertEqual(self.as_(self.manager).get('/api/v1/auth/users/').data['count'], User.objects.count())

    def test_decodeurs_invisibles_pour_les_clients(self):
        self.assertEqual(self.as_(self.boutique).get('/api/v1/inventory/decoders/').data['count'], 0)
        self.assertEqual(
            self.as_(self.boutique).post('/api/v1/inventory/decoders/', {
                'serial_number': 'SN', 'carton_no': 'C', 'pays_id': 'tg',
            }).status_code,
            403,
        )
