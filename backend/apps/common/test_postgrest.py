"""
Tests de l'API au format PostgREST (/rest/v1), telle que l'appelle @supabase/postgrest-js.
"""
from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from apps.catalog.models import Pays, Product
from apps.inventory.models import Stock
from apps.orders.models import Order, OrderItem

User = get_user_model()
OBJECT = 'application/vnd.pgrst.object+json'


class PostgrestApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.tg = Pays.objects.create(id='tg', nom='Togo', code='TG')
        cls.ci = Pays.objects.create(id='ci', nom="Côte d'Ivoire", code='CI')
        cls.stb = Product.objects.create(name='Décodeur STB', reference='STB', category='Décodeur')
        cls.kit = Product.objects.create(name='Kit parabole', reference='KIT', category='Kit Parabole', pays=cls.ci)
        cls.boutique = User.objects.create_user(email='b@test.dev', password='x-123456', role='boutique',
                                                pays=cls.tg, first_name='Bou', last_name='Tique')
        cls.other = User.objects.create_user(email='o@test.dev', password='x-123456', role='boutique', pays=cls.tg)
        cls.manager = User.objects.create_user(email='m@test.dev', password='x-123456', role='manager_general')
        cls.order = Order.objects.create(order_number='CMD-A', client='Alpha', client_type='boutique', pays=cls.tg,
                                         created_by=cls.boutique.pk, total=300)
        cls.other_order = Order.objects.create(order_number='CMD-B', client='Beta', client_type='boutique',
                                               pays=cls.tg, created_by=cls.other.pk, total=50)
        OrderItem.objects.create(order=cls.order, product=cls.stb, product_name='STB', quantity=3, unit_price=100)
        Stock.objects.create(product=cls.stb, pays=cls.tg, quantite=8)

    def as_(self, user):
        self.client.force_authenticate(user)
        return self.client

    def test_lecture_filtres_tri_et_rls(self):
        response = self.as_(self.boutique).get('/rest/v1/orders?select=order_number,total&order=total.desc')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [{'order_number': 'CMD-A', 'total': 300}])  # RLS : ses commandes
        response = self.as_(self.manager).get('/rest/v1/orders?select=order_number&total=gte.100')
        self.assertEqual(response.json(), [{'order_number': 'CMD-A'}])
        response = self.client.get('/rest/v1/orders?select=order_number&or=(client.ilike.*bet*,total.eq.999)')
        self.assertEqual(response.json(), [{'order_number': 'CMD-B'}])
        response = self.client.get('/rest/v1/products?select=reference&pays_id=not.is.null')
        self.assertEqual(response.json(), [{'reference': 'KIT'}])
        response = self.client.get('/rest/v1/products?select=reference&reference=in.(STB,"KIT")&order=reference.asc')
        self.assertEqual(response.json(), [{'reference': 'KIT'}, {'reference': 'STB'}])

    def test_ressources_imbriquees(self):
        response = self.as_(self.boutique).get(
            '/rest/v1/orders?select=id,order_number,order_items(product_name,quantity,products(name,category))')
        self.assertEqual(response.json()[0]['order_items'], [
            {'product_name': 'STB', 'quantity': 3, 'products': {'name': 'Décodeur STB', 'category': 'Décodeur'}},
        ])
        response = self.client.get('/rest/v1/stock?select=quantite,products(reference)')
        self.assertEqual(response.json(), [{'quantite': 8, 'products': {'reference': 'STB'}}])

    def test_single_count_et_plage(self):
        client = self.as_(self.manager)
        single = client.get(f'/rest/v1/orders?select=client&id=eq.{self.order.pk}', HTTP_ACCEPT=OBJECT)
        self.assertEqual(single.json(), {'client': 'Alpha'})
        none = client.get('/rest/v1/orders?select=client&client=eq.Zed', HTTP_ACCEPT=OBJECT)
        self.assertEqual((none.status_code, none.json()['code']), (406, 'PGRST116'))
        page = client.get('/rest/v1/orders?select=id&order=order_number.asc&offset=1&limit=1', HTTP_PREFER='count=exact')
        self.assertEqual(page['Content-Range'], '1-1/2')
        self.assertEqual(len(page.json()), 1)

    def test_insertion_avec_representation_et_rls(self):
        client = self.as_(self.boutique)
        response = client.post('/rest/v1/orders?select=order_number,created_by', {
            'client': 'Gamma', 'client_type': 'boutique', 'pays_id': 'tg',
        }, format='json', HTTP_PREFER='return=representation', HTTP_ACCEPT=OBJECT)
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json()['created_by'], str(self.boutique.pk))
        denied = client.post('/rest/v1/products', {'name': 'X', 'reference': 'X', 'category': 'Voucher'},
                             format='json')
        self.assertEqual((denied.status_code, denied.json()['code']), (403, '42501'))
        missing = client.post('/rest/v1/orders', {'client_type': 'boutique', 'pays_id': 'tg'}, format='json')
        self.assertEqual((missing.status_code, missing.json()['code']), (400, '23502'))

    def test_modification_silencieuse_hors_perimetre(self):
        client = self.as_(self.boutique)
        response = client.patch(f'/rest/v1/orders?id=eq.{self.other_order.pk}', {'notes': 'x'}, format='json',
                                HTTP_PREFER='return=representation')
        self.assertEqual((response.status_code, response.json()), (200, []))  # 0 ligne, pas d'erreur
        response = client.patch(f'/rest/v1/orders?id=eq.{self.order.pk}', {'notes': 'ok'}, format='json')
        self.assertEqual(response.status_code, 204)
        self.order.refresh_from_db()
        self.assertEqual(self.order.notes, 'ok')
        # Sortir la ligne de son périmètre (WITH CHECK) : erreur
        moved = client.patch(f'/rest/v1/orders?id=eq.{self.order.pk}', {'created_by': str(self.other.pk)},
                             format='json')
        self.assertEqual(moved.status_code, 403)

    def test_upsert_et_suppression(self):
        client = self.as_(self.manager)
        response = client.post('/rest/v1/products?on_conflict=reference', [
            {'reference': 'STB', 'name': 'STB renommé', 'category': 'Décodeur'},
            {'reference': 'NEW', 'name': 'Nouveau', 'category': 'Voucher'},
        ], format='json', HTTP_PREFER='resolution=merge-duplicates')
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(Product.objects.get(reference='STB').name, 'STB renommé')
        deleted = client.delete('/rest/v1/products?reference=eq.NEW')
        self.assertEqual(deleted.status_code, 204)
        self.assertFalse(Product.objects.filter(reference='NEW').exists())

    def test_profils_et_roles(self):
        client = self.as_(self.boutique)
        me = client.get(f'/rest/v1/profiles?select=avatar_url,first_name&user_id=eq.{self.boutique.pk}',
                        HTTP_ACCEPT=OBJECT)
        self.assertEqual(me.json(), {'avatar_url': None, 'first_name': 'Bou'})
        self.assertNotIn('password', client.get('/rest/v1/profiles').json()[0])
        self.assertEqual(client.get('/rest/v1/user_roles?select=user_id,role').json(),
                         [{'user_id': str(self.boutique.pk), 'role': 'boutique'}])
        self.assertEqual(len(self.as_(self.manager).get('/rest/v1/user_roles').json()), 3)

    def test_rpc(self):
        client = self.as_(self.boutique)
        role = client.post('/rest/v1/rpc/get_user_role', {'_user_id': str(self.boutique.pk)}, format='json')
        self.assertEqual(role.json(), 'boutique')
        profile = client.post('/rest/v1/rpc/get_user_profile', {'_user_id': str(self.boutique.pk)}, format='json')
        self.assertEqual(profile.json()[0]['last_name'], 'Tique')
        error = client.post('/rest/v1/rpc/update_order_with_items', {
            '_order_id': str(self.order.pk), '_order': {}, '_items': []}, format='json')
        self.assertEqual(error.json()['message'], 'La commande doit contenir au moins un article.')
        self.assertEqual(client.post('/rest/v1/rpc/log_activity', {}, format='json').status_code, 403)

    def test_non_authentifie(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get('/rest/v1/orders').status_code, 401)
