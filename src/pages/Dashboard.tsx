import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { ROLES_CONFIG } from '@/types/auth';
import { supabase } from '@/integrations/supabase/client';
import { useViewSettings } from '@/hooks/useModuleAccess';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { 
  ShoppingCart, Package, Truck, Users, TrendingUp, DollarSign,
  AlertTriangle, CheckCircle, Clock, ArrowUpRight, ArrowDownRight
} from 'lucide-react';
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';

const formatCFA = (amount: number) => `${amount.toLocaleString()} F CFA`;

const COLORS = [
  'hsl(215, 70%, 55%)', 'hsl(150, 60%, 45%)', 'hsl(35, 90%, 55%)',
  'hsl(280, 60%, 55%)', 'hsl(0, 70%, 55%)', 'hsl(180, 50%, 45%)',
];

const Dashboard = () => {
  const { user, selectedPaysId } = useAuth();
  const roleConfig = user ? ROLES_CONFIG[user.role] : null;
  const { isColumnVisible: v } = useViewSettings('dashboard');

  const [stats, setStats] = useState({ orders: 0, products: 0, lowStock: 0, revenue: 0 });
  const [ordersByStatus, setOrdersByStatus] = useState<{ name: string; value: number }[]>([]);
  const [salesByCountry, setSalesByCountry] = useState<{ pays: string; total: number }[]>([]);
  const [stockAlerts, setStockAlerts] = useState<{ name: string; quantite: number; seuil_min: number; category: string }[]>([]);
  const [recentOrders, setRecentOrders] = useState<any[]>([]);

  const paysFilter = selectedPaysId !== 'all' ? selectedPaysId : null;

  useEffect(() => {
    const fetchData = async () => {
      let ordersQuery = supabase.from('orders').select('*');
      if (paysFilter) ordersQuery = ordersQuery.eq('pays_id', paysFilter);
      const { data: ordersData } = await ordersQuery;
      const orders = ordersData || [];

      setStats(prev => ({
        ...prev,
        orders: orders.filter(o => ['en_attente', 'en_cours', 'validee'].includes(o.status)).length,
        revenue: orders.reduce((sum, o) => sum + (o.total || 0), 0),
      }));

      const statusMap: Record<string, string> = {
        en_attente: 'En attente', en_cours: 'En cours', validee: 'Validée',
        livree: 'Livrée', annulee: 'Annulée',
      };
      const statusCounts = orders.reduce((acc, o) => {
        acc[o.status] = (acc[o.status] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);
      setOrdersByStatus(Object.entries(statusCounts).map(([k, v]) => ({ name: statusMap[k] || k, value: v })));

      setRecentOrders(orders.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 5));

      const { data: paysData } = await supabase.from('pays').select('*');
      const countryMap = (paysData || []).reduce((acc, p) => { acc[p.id] = p.nom; return acc; }, {} as Record<string, string>);
      const salesMap = orders.reduce((acc, o) => {
        acc[o.pays_id] = (acc[o.pays_id] || 0) + (o.total || 0);
        return acc;
      }, {} as Record<string, number>);
      setSalesByCountry(Object.entries(salesMap).map(([k, v]) => ({ pays: countryMap[k] || k, total: v })));

      let stockQuery = supabase.from('stock').select('*, products(name, category)');
      if (paysFilter) stockQuery = stockQuery.eq('pays_id', paysFilter);
      const { data: stockData } = await stockQuery;
      const alerts = (stockData || [])
        .filter((s: any) => s.quantite <= s.seuil_min)
        .map((s: any) => ({
          name: s.products?.name || 'Inconnu',
          quantite: s.quantite,
          seuil_min: s.seuil_min,
          category: s.products?.category || '',
        }));
      setStockAlerts(alerts);

      let productsQuery = supabase.from('products').select('id', { count: 'exact', head: true });
      if (paysFilter) productsQuery = productsQuery.eq('pays_id', paysFilter);
      const { count: productsCount } = await productsQuery;
      setStats(prev => ({ ...prev, products: productsCount || 0, lowStock: alerts.length }));
    };

    fetchData();
  }, [paysFilter]);

  const allStatCards = [
    { key: 'total_commandes', title: 'Commandes actives', value: stats.orders.toString(), icon: ShoppingCart, color: 'text-blue-500', bgColor: 'bg-blue-500/10' },
    { key: 'total_produits', title: 'Produits', value: stats.products.toString(), icon: Package, color: 'text-emerald-500', bgColor: 'bg-emerald-500/10' },
    { key: 'alertes_stock', title: 'Alertes stock', value: stats.lowStock.toString(), icon: AlertTriangle, color: 'text-amber-500', bgColor: 'bg-amber-500/10' },
    { key: 'chiffre_affaires', title: "Chiffre d'affaires", value: formatCFA(stats.revenue), icon: DollarSign, color: 'text-purple-500', bgColor: 'bg-purple-500/10' },
  ];

  const statCards = allStatCards.filter(c => v(c.key));

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'en_cours': return <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700"><Clock className="h-3 w-3" /> En cours</span>;
      case 'livree': return <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700"><CheckCircle className="h-3 w-3" /> Livrée</span>;
      case 'validee': return <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-teal-100 text-teal-700"><CheckCircle className="h-3 w-3" /> Validée</span>;
      case 'en_attente': return <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-700"><AlertTriangle className="h-3 w-3" /> En attente</span>;
      case 'annulee': return <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-700">Annulée</span>;
      default: return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Bonjour, {user?.firstName || 'Utilisateur'} 👋</h1>
          <p className="text-muted-foreground">Voici un aperçu de votre activité</p>
        </div>
        <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg ${roleConfig?.color} text-white`}>
          <Users className="h-4 w-4" />
          <span className="font-medium">{roleConfig?.label}</span>
        </div>
      </div>

      {/* Stats Grid */}
      {statCards.length > 0 && (
        <div className={`grid gap-4 md:grid-cols-2 lg:grid-cols-${Math.min(statCards.length, 4)}`}>
          {statCards.map((stat) => (
            <Card key={stat.key} className="border border-border/50 shadow-sm hover:shadow-md transition-shadow">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div className={`p-3 rounded-xl ${stat.bgColor}`}>
                    <stat.icon className={`h-6 w-6 ${stat.color}`} />
                  </div>
                </div>
                <div className="mt-4">
                  <p className="text-2xl font-bold text-foreground">{stat.value}</p>
                  <p className="text-sm text-muted-foreground">{stat.title}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-3">
        {v('chiffre_affaires') && (
          <Card className="border border-border/50 lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-primary" />
                Ventes par pays
              </CardTitle>
              <CardDescription>Chiffre d'affaires par pays</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={salesByCountry}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="pays" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickFormatter={(v) => `${(v/1000000).toFixed(1)}M`} />
                  <Tooltip formatter={(value: number) => formatCFA(value)} contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }} />
                  <Bar dataKey="total" name="Ventes" radius={[4, 4, 0, 0]}>
                    {salesByCountry.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {v('total_commandes') && (
          <Card className={`border border-border/50 ${!v('chiffre_affaires') ? 'lg:col-span-3' : ''}`}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShoppingCart className="h-5 w-5 text-primary" />
                Commandes par statut
              </CardTitle>
              <CardDescription>Répartition des commandes</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={ordersByStatus} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={4} dataKey="value">
                    {ordersByStatus.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2 mt-2">
                {ordersByStatus.map((item, i) => (
                  <div key={item.name} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                      <span className="text-muted-foreground">{item.name}</span>
                    </div>
                    <span className="font-medium text-foreground">{item.value}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Stock Alerts + Recent Orders */}
      <div className="grid gap-6 lg:grid-cols-2">
        {v('stock_value') && (
          <Card className="border border-border/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-500" />
                Alertes de stock critique
              </CardTitle>
              <CardDescription>{stockAlerts.length} produits en dessous du seuil</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {stockAlerts.length === 0 && <p className="text-sm text-muted-foreground">Aucune alerte de stock</p>}
                {stockAlerts.slice(0, 5).map((item) => {
                  const percentage = Math.round((item.quantite / item.seuil_min) * 100);
                  return (
                    <div key={item.name} className="p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors">
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <p className="font-medium text-foreground">{item.name}</p>
                          <p className="text-xs text-muted-foreground">{item.category}</p>
                        </div>
                        <span className={`text-sm font-bold ${percentage < 30 ? 'text-red-600' : 'text-amber-600'}`}>
                          {item.quantite} / {item.seuil_min}
                        </span>
                      </div>
                      <div className="w-full bg-muted rounded-full h-2">
                        <div className={`h-2 rounded-full transition-all ${percentage < 30 ? 'bg-red-500' : 'bg-amber-500'}`} style={{ width: `${Math.min(percentage, 100)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {v('total_commandes') && (
          <Card className="border border-border/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShoppingCart className="h-5 w-5 text-primary" />
                Commandes récentes
              </CardTitle>
              <CardDescription>Les 5 dernières commandes</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {recentOrders.length === 0 && <p className="text-sm text-muted-foreground">Aucune commande</p>}
                {recentOrders.map((order) => (
                  <div key={order.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors">
                    <div>
                      <p className="font-medium text-foreground">{order.order_number}</p>
                      <p className="text-sm text-muted-foreground">{order.client}</p>
                    </div>
                    <div className="flex items-center gap-4">
                      {getStatusBadge(order.status)}
                      <div className="text-right">
                        {v('chiffre_affaires') && <p className="font-semibold text-foreground">{formatCFA(order.total)}</p>}
                        <p className="text-xs text-muted-foreground">{new Date(order.created_at).toLocaleDateString('fr-FR')}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
