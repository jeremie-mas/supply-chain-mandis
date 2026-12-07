"""
Tests de l'étape A1 : l'API expose les données avec les mêmes noms de champs que Supabase
et les règles d'accès provisoires restent en place.
"""
from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework.test import APITestCase

from apps.catalog.models import Pays, Product
from apps.orders.models import Order, OrderItem

User = get_user_model()

# Colonnes Supabase attendues par le front (types générés depuis la base réelle)
SUPABASE_COLUMNS = {
    'products': {
        'category', 'colisage', 'created_at', 'description', 'id', 'is_active', 'name', 'pays_id',
        'prix_achat', 'prix_vente', 'reference', 'sous_type', 'unite', 'updated_at', 'voucher_formule',
    },
    'order_items': {
        'created_at', 'id', 'order_id', 'product_id', 'product_name', 'quantity', 'unit_price', 'voucher_formule',
    },
    'orders': {
        'client', 'client_type', 'created_at', 'created_by', 'created_by_role', 'delivery_confirmation_note',
        'delivery_confirmation_status', 'delivery_confirmed_at', 'delivery_date', 'delivery_photo_url', 'id',
        'locality_canton', 'locality_commune', 'locality_name', 'locality_prefecture', 'locality_region', 'notes',
        'order_number', 'payment_method', 'payment_operator', 'payment_phone', 'payment_reference',
        'payment_status', 'payment_submitted_at', 'payment_validated_at', 'payment_validated_by', 'pays_id',
        'shipment_transporter', 'shipped_at', 'shipped_by', 'status', 'total', 'updated_at', 'validation_do_at',
        'validation_do_by', 'validation_do_by_name', 'validation_ventes_at', 'validation_ventes_by',
        'validation_ventes_by_name',
    },
}


class SupabaseParityApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.tg = Pays.objects.create(id='tg', nom='Togo', code='TG')
        cls.ci = Pays.objects.create(id='ci', nom="Côte d'Ivoire", code='CI')
        cls.product = Product.objects.create(
            name='Décodeur STB', reference='STB-B29H', category='Décodeur', unite='carton', prix_vente=5000,
        )
        cls.admin = User.objects.create_user(email='admin@test.dev', password='pass-12345', role='administrateur')
        cls.manager_tg = User.objects.create_user(
            email='rop@test.dev', password='pass-12345', role='responsable_operations_pays', pays=cls.tg,
        )
        cls.boutique = User.objects.create_user(
            email='boutique@test.dev', password='pass-12345', role='boutique', pays=cls.tg,
        )
        cls.other_boutique = User.objects.create_user(
            email='autre@test.dev', password='pass-12345', role='boutique', pays=cls.tg,
        )

    def _order(self, user, pays, client='Client'):
        order = Order.objects.create(
            client=client, client_type='boutique', pays=pays, total=5000, created_by=user.id, created_by_role=user.role,
        )
        OrderItem.objects.create(order=order, product=self.product, product_name=self.product.name, quantity=1, unit_price=5000)
        return order

    def test_login_par_email_et_profil(self):
        response = self.client.post(reverse('token_obtain_pair'), {'email': 'boutique@test.dev', 'password': 'pass-12345'})
        self.assertEqual(response.status_code, 200, response.data)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
        me = self.client.get(reverse('me')).data
        self.assertEqual(me['email'], 'boutique@test.dev')
        self.assertEqual(me['role'], 'boutique')
        self.assertEqual(me['pays_id'], 'tg')

    def test_produits_exposent_les_colonnes_supabase(self):
        self.client.force_authenticate(self.boutique)
        data = self.client.get('/api/v1/catalog/products/').data
        self.assertEqual(set(data[0]), SUPABASE_COLUMNS['products'])

    def test_commande_avec_lignes_comme_supabase(self):
        self._order(self.boutique, self.tg)
        self.client.force_authenticate(self.boutique)
        order = self.client.get('/api/v1/orders/orders/').data['results'][0]
        self.assertEqual(set(order) - {'order_items'}, SUPABASE_COLUMNS['orders'])
        self.assertEqual(set(order['order_items'][0]), SUPABASE_COLUMNS['order_items'])
        self.assertEqual(order['pays_id'], 'tg')
        self.assertTrue(order['order_number'].startswith('CMD-TG-'))

    def test_creation_commande_renseigne_le_createur(self):
        self.client.force_authenticate(self.boutique)
        response = self.client.post('/api/v1/orders/orders/', {
            'client': 'Ma boutique', 'client_type': 'boutique', 'pays_id': 'tg', 'total': 5000,
        })
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data['created_by'], str(self.boutique.id))
        self.assertEqual(response.data['created_by_role'], 'boutique')

    def test_portee_des_commandes_par_role(self):
        mine = self._order(self.boutique, self.tg)
        self._order(self.other_boutique, self.tg)
        self._order(self.admin, self.ci)

        def visible(user):
            self.client.force_authenticate(user)
            return {o['id'] for o in self.client.get('/api/v1/orders/orders/').data['results']}

        self.assertEqual(visible(self.boutique), {str(mine.id)})
        self.assertEqual(len(visible(self.manager_tg)), 2)
        self.assertEqual(len(visible(self.admin)), 3)

    def test_lecture_anonyme_refusee(self):
        self.assertEqual(self.client.get('/api/v1/catalog/products/').status_code, 401)
