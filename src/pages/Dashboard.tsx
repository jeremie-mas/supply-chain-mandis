import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { ROLES_CONFIG } from '@/types/auth';
import { isFieldPartnerRole } from '@/lib/roles';
import { getStockAlert } from '@/lib/stockAlerts';
import { supabase } from '@/integrations/supabase/client';
import { useViewSettings } from '@/hooks/useModuleAccess';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { 
  ShoppingCart, Package, Truck, Users, TrendingUp, DollarSign,
  AlertTriangle, CheckCircle, Clock, BarChart3
} from 'lucide-react';
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LineChart, Line,
} from 'recharts';
import { format, subMonths, subDays, startOfMonth } from 'date-fns';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { fr } from 'date-fns/locale';
import AnomalyRecommendations from '@/components/AnomalyRecommendations';
import { PAYS_LIST } from '@/types/auth';

const formatCFA = (amount: number) => `${amount.toLocaleString()} F CFA`;

const COLORS = [
  'hsl(215, 70%, 55%)', 'hsl(150, 60%, 45%)', 'hsl(35, 90%, 55%)',
  'hsl(280, 60%, 55%)', 'hsl(0, 70%, 55%)', 'hsl(180, 50%, 45%)',
];

const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Bonjour';
  if (h < 18) return 'Bon après-midi';
  return 'Bonsoir';
};

const Dashboard = () => {
  const { user, selectedPaysId } = useAuth();
  const roleConfig = user ? ROLES_CONFIG[user.role] : null;
  const { isColumnVisible: v } = useViewSettings('dashboard');

  const isSelfOrderer = isFieldPartnerRole(user?.role);

  const [period, setPeriod] = useState<string>('6m');
  const [stats, setStats] = useState({ orders: 0, products: 0, lowStock: 0, revenue: 0, deliveries: 0, pendingPayments: 0 });
  const [ordersByStatus, setOrdersByStatus] = useState<{ name: string; value: number }[]>([]);
  const [salesByCountry, setSalesByCountry] = useState<{ pays: string; total: number }[]>([]);
  const [stockAlerts, setStockAlerts] = useState<{ name: string; quantite: number; seuil_min: number; category: string; voucher_formule: string | null }[]>([]);
  const [recentOrders, setRecentOrders] = useState<any[]>([]);
  const [monthlySales, setMonthlySales] = useState<{ month: string; ventes: number; commandes: number }[]>([]);
  const [deliveriesByStatus, setDeliveriesByStatus] = useState<{ name: string; value: number }[]>([]);
  const [stockByCategory, setStockByCategory] = useState<{ category: string; quantite: number; valeur: number }[]>([]);

  const paysFilter = selectedPaysId !== 'all' ? selectedPaysId : null;
  const paysNom = paysFilter ? (PAYS_LIST.find(p => p.id === paysFilter)?.nom || '') : '';
  const scopeLabel = isSelfOrderer ? '' : (paysFilter ? paysNom : 'tous les pays');
  const titleSuffix = scopeLabel ? ` — ${scopeLabel}` : '';

  const getPeriodStart = () => {
    const now = new Date();
    switch (period) {
      case '7d': return subDays(now, 7);
      case '30d': return subDays(now, 30);
      case '3m': return subMonths(now, 3);
      case '1y': return subMonths(now, 12);
      default: return subMonths(now, 6);
    }
  };

  const getMonthsCount = () => {
    switch (period) {
      case '7d': return 1;
      case '30d': return 1;
      case '3m': return 3;
      case '1y': return 12;
      default: return 6;
    }
  };

  const periodLabel = { '7d': '7 derniers jours', '30d': '30 derniers jours', '3m': '3 derniers mois', '6m': '6 derniers mois', '1y': '12 derniers mois' }[period] || '';

  useEffect(() => {
    const fetchData = async () => {
      if (!user) return;
      const periodStart = getPeriodStart().toISOString();

      // Orders filtered by period
      let ordersQuery = supabase.from('orders').select('*').gte('created_at', periodStart);
      if (paysFilter) ordersQuery = ordersQuery.eq('pays_id', paysFilter);
      if (isSelfOrderer) ordersQuery = ordersQuery.eq('created_by', user.id);
      const { data: ordersData } = await ordersQuery;
      const orders = ordersData || [];

      // Stats
      const activeOrders = orders.filter(o => ['en_attente','validee_do','validee_ventes','en_preparation','en_livraison'].includes(o.status)).length;
      const revenue = orders.reduce((sum, o) => sum + (o.total || 0), 0);
      const deliveredCount = orders.filter(o => o.status === 'livree').length;
      const pendingPayments = orders.filter(o => o.payment_status !== 'paye').length;

      // Orders by status
      const statusMap: Record<string, string> = {
        en_attente: 'En attente', en_cours: 'En cours', validee: 'Validée',
        livree: 'Livrée', annulee: 'Annulée',
      };
      const statusCounts = orders.reduce((acc, o) => {
        acc[o.status] = (acc[o.status] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);
      setOrdersByStatus(Object.entries(statusCounts).map(([k, val]) => ({ name: statusMap[k] || k, value: val })));

      // Deliveries by status
      const deliveryStatusMap: Record<string, string> = {
        en_attente: 'En attente', en_cours: 'En transit', validee: 'Prête', livree: 'Livrée', annulee: 'Annulée',
      };
      setDeliveriesByStatus(Object.entries(statusCounts).map(([k, val]) => ({ name: deliveryStatusMap[k] || k, value: val })));

      // Recent orders
      setRecentOrders(orders.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 5));

      // Monthly sales (based on period)
      const monthsCount = getMonthsCount();
      const monthlyData: Record<string, { ventes: number; commandes: number }> = {};
      for (let i = monthsCount - 1; i >= 0; i--) {
        const d = subMonths(new Date(), i);
        const key = format(startOfMonth(d), 'yyyy-MM');
        monthlyData[key] = { ventes: 0, commandes: 0 };
      }
      orders.forEach(o => {
        const key = o.created_at.substring(0, 7);
        if (monthlyData[key]) {
          monthlyData[key].ventes += o.total || 0;
          monthlyData[key].commandes += 1;
        }
      });
      setMonthlySales(Object.entries(monthlyData).map(([key, val]) => {
        const d = new Date(key + '-01');
        return { month: format(d, 'MMM yy', { locale: fr }), ...val };
      }));

      // Sales by country
      const { data: paysData } = await supabase.from('pays').select('*');
      const countryMap = (paysData || []).reduce((acc, p) => { acc[p.id] = p.nom; return acc; }, {} as Record<string, string>);
      const salesMap = orders.reduce((acc, o) => {
        acc[o.pays_id] = (acc[o.pays_id] || 0) + (o.total || 0);
        return acc;
      }, {} as Record<string, number>);
      setSalesByCountry(Object.entries(salesMap).map(([k, val]) => ({ pays: countryMap[k] || k, total: val })));

      // Stock data
      let stockItems: any[] = [];
      if (!isSelfOrderer) {
        let stockQuery = supabase.from('stock').select('*, products(name, category, prix_vente, voucher_formule)');
        if (paysFilter) stockQuery = stockQuery.eq('pays_id', paysFilter);
        const { data: stockData } = await stockQuery;
        stockItems = stockData || [];
      }

      const alerts = stockItems
        .filter((s: any) => getStockAlert(s.quantite, s.products?.category, s.products?.voucher_formule, s.seuil_min).isAlert)
        .map((s: any) => ({
          name: s.products?.name || 'Inconnu',
          quantite: s.quantite,
          seuil_min: s.seuil_min,
          category: s.products?.category || '',
          voucher_formule: s.products?.voucher_formule || null,
        }));
      setStockAlerts(alerts);

      // Stock by category
      const catMap: Record<string, { quantite: number; valeur: number }> = {};
      stockItems.forEach((s: any) => {
        const cat = s.products?.category || 'Autre';
        if (!catMap[cat]) catMap[cat] = { quantite: 0, valeur: 0 };
        catMap[cat].quantite += s.quantite;
        catMap[cat].valeur += s.quantite * (s.products?.prix_vente || 0);
      });
      setStockByCategory(Object.entries(catMap).map(([category, val]) => ({ category, ...val })));

      // Products count
      let productsCount: number | null = 0;
      if (!isSelfOrderer) {
        // Produits communs à tous les pays : pas de filtre par pays.
        const productsQuery = supabase.from('products').select('id', { count: 'exact', head: true });
        const { count } = await productsQuery;
        productsCount = count;
      }

      setStats({
        orders: activeOrders,
        products: productsCount || 0,
        lowStock: alerts.length,
        revenue,
        deliveries: deliveredCount,
        pendingPayments,
      });
    };

    fetchData();
  }, [paysFilter, period, user?.id, isSelfOrderer]);

  const allStatCardsDefault = [
    { key: 'total_commandes', title: 'Commandes actives', value: stats.orders.toString(), icon: ShoppingCart, color: 'text-blue-500', bgColor: 'bg-blue-500/10' },
    { key: 'total_produits', title: 'Produits', value: stats.products.toString(), icon: Package, color: 'text-emerald-500', bgColor: 'bg-emerald-500/10' },
    { key: 'alertes_stock', title: 'Alertes stock', value: stats.lowStock.toString(), icon: AlertTriangle, color: 'text-amber-500', bgColor: 'bg-amber-500/10' },
    { key: 'chiffre_affaires', title: "Chiffre d'affaires", value: formatCFA(stats.revenue), icon: DollarSign, color: 'text-purple-500', bgColor: 'bg-purple-500/10' },
    { key: 'total_livraisons', title: 'Livraisons effectuées', value: stats.deliveries.toString(), icon: Truck, color: 'text-teal-500', bgColor: 'bg-teal-500/10' },
    { key: 'paiements_en_attente', title: 'Paiements en attente', value: stats.pendingPayments.toString(), icon: Clock, color: 'text-orange-500', bgColor: 'bg-orange-500/10' },
  ];

  const allStatCardsSelf = [
    { key: 'total_commandes', title: 'Mes commandes', value: stats.orders.toString(), icon: ShoppingCart, color: 'text-blue-500', bgColor: 'bg-blue-500/10' },
    { key: 'chiffre_affaires', title: 'Total dépensé', value: formatCFA(stats.revenue), icon: DollarSign, color: 'text-purple-500', bgColor: 'bg-purple-500/10' },
    { key: 'paiements_en_attente', title: 'Paiements en attente', value: stats.pendingPayments.toString(), icon: Clock, color: 'text-orange-500', bgColor: 'bg-orange-500/10' },
    { key: 'total_livraisons', title: 'Livraisons reçues', value: stats.deliveries.toString(), icon: Truck, color: 'text-teal-500', bgColor: 'bg-teal-500/10' },
  ];

  const statCards = (isSelfOrderer ? allStatCardsSelf : allStatCardsDefault).filter(c => v(c.key));

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'en_cours': return <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700"><Clock className="h-3 w-3" /> En cours</span>;
      case 'livree': return <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700"><CheckCircle className="h-3 w-3" /> Livrée</span>;
      case 'validee': return <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-teal-100 text-teal-700"><CheckCircle className="h-3 w-3" /> Validée</span>;
      case 'validee_do': return <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-indigo-100 text-indigo-700"><CheckCircle className="h-3 w-3" /> Validée DO</span>;
      case 'validee_ventes': return <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700"><CheckCircle className="h-3 w-3" /> Validée Ventes</span>;
      case 'en_attente': return <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-700"><AlertTriangle className="h-3 w-3" /> En attente</span>;
      case 'annulee': return <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-700">Annulée</span>;
      default: return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 animate-fade-in-up">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            {getGreeting()}, {user?.firstName || 'Utilisateur'} 👋
          </h1>
          <p className="text-muted-foreground">Voici un aperçu de votre activité</p>
        </div>
        <div className="flex items-center gap-3">
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger className="w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7d">7 derniers jours</SelectItem>
              <SelectItem value="30d">30 derniers jours</SelectItem>
              <SelectItem value="3m">3 derniers mois</SelectItem>
              <SelectItem value="6m">6 derniers mois</SelectItem>
              <SelectItem value="1y">12 derniers mois</SelectItem>
            </SelectContent>
          </Select>
          <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg ${roleConfig?.color} text-white`}>
            <Users className="h-4 w-4" />
            <span className="font-medium">{roleConfig?.label}</span>
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      {statCards.length > 0 && (
        <div className="grid gap-4 grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
          {statCards.map((stat, i) => (
            <Card key={stat.key} className={`glass-card-premium card-hover animate-fade-in-up stagger-${i + 1}`}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className={`p-2.5 rounded-xl ${stat.bgColor} transition-transform duration-200 group-hover:scale-110`}>
                    <stat.icon className={`h-5 w-5 ${stat.color}`} />
                  </div>
                </div>
                <div className="mt-3">
                  <p className="text-xl font-bold text-foreground tracking-tight">{stat.value}</p>
                  <p className="text-xs text-muted-foreground font-medium mt-0.5">{stat.title}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Row 1: Monthly Sales Trend + Sales by Country */}
      <div className="grid gap-6 lg:grid-cols-2">
        {v('chiffre_affaires') && (
          <Card className="border border-border/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <TrendingUp className="h-5 w-5 text-primary" />
                Tendance des ventes{titleSuffix}
              </CardTitle>
              <CardDescription>Évolution du CA — {periodLabel}</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={monthlySales}>
                  <defs>
                    <linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(215, 70%, 55%)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="hsl(215, 70%, 55%)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={(val) => `${(val / 1000000).toFixed(1)}M`} />
                  <Tooltip formatter={(value: number) => formatCFA(value)} contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }} />
                  <Area type="monotone" dataKey="ventes" name="Ventes" stroke="hsl(215, 70%, 55%)" fill="url(#salesGradient)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {v('chiffre_affaires') && !isSelfOrderer && (
          <Card className="border border-border/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <BarChart3 className="h-5 w-5 text-primary" />
                {paysFilter ? `Ventes ${paysNom}` : 'Ventes par pays'}
              </CardTitle>
              <CardDescription>{paysFilter ? `Chiffre d'affaires — ${paysNom}` : "Chiffre d'affaires par pays"}</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={salesByCountry}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="pays" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={(val) => `${(val / 1000000).toFixed(1)}M`} />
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
      </div>

      {/* Row 2: Orders by Status + Deliveries + Stock by Category */}
      <div className="grid gap-6 lg:grid-cols-3">
        {v('total_commandes') && (
          <Card className="border border-border/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShoppingCart className="h-5 w-5 text-primary" />
                Commandes par statut{titleSuffix}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={ordersByStatus} cx="50%" cy="50%" innerRadius={45} outerRadius={75} paddingAngle={4} dataKey="value">
                    {ordersByStatus.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-1.5 mt-2">
                {ordersByStatus.map((item, i) => (
                  <div key={item.name} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                      <span className="text-muted-foreground text-xs">{item.name}</span>
                    </div>
                    <span className="font-medium text-foreground text-xs">{item.value}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {v('total_livraisons') && (
          <Card className="border border-border/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Truck className="h-5 w-5 text-teal-500" />
                Livraisons par statut{titleSuffix}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={deliveriesByStatus} cx="50%" cy="50%" innerRadius={45} outerRadius={75} paddingAngle={4} dataKey="value">
                    {deliveriesByStatus.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[(index + 2) % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-1.5 mt-2">
                {deliveriesByStatus.map((item, i) => (
                  <div key={item.name} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[(i + 2) % COLORS.length] }} />
                      <span className="text-muted-foreground text-xs">{item.name}</span>
                    </div>
                    <span className="font-medium text-foreground text-xs">{item.value}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {v('stock_value') && !isSelfOrderer && (
          <Card className="border border-border/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Package className="h-5 w-5 text-emerald-500" />
                Stock par catégorie{titleSuffix}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={stockByCategory} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                  <YAxis dataKey="category" type="category" stroke="hsl(var(--muted-foreground))" fontSize={11} width={80} />
                  <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }} />
                  <Bar dataKey="quantite" name="Quantité" fill="hsl(150, 60%, 45%)" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
              {v('chiffre_affaires') && stockByCategory.length > 0 && (
                <div className="mt-3 p-3 rounded-lg bg-muted/30">
                  <p className="text-xs text-muted-foreground">Valeur totale du stock</p>
                  <p className="text-lg font-bold text-foreground">
                    {formatCFA(stockByCategory.reduce((sum, c) => sum + c.valeur, 0))}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Row 3: Volume de commandes mensuel */}
      {v('total_commandes') && (
        <Card className="border border-border/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="h-5 w-5 text-primary" />
                Volume de commandes mensuel{titleSuffix}
            </CardTitle>
            <CardDescription>Nombre de commandes — {periodLabel}</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={monthlySales}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }} />
                <Line type="monotone" dataKey="commandes" name="Commandes" stroke="hsl(280, 60%, 55%)" strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Row 4: Stock Alerts + Recent Orders */}
      {!isSelfOrderer && <AnomalyRecommendations />}

      <div className="grid gap-6 lg:grid-cols-2">
        {v('stock_value') && !isSelfOrderer && (
          <Card className="border border-border/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="h-5 w-5 text-amber-500" />
                Alertes de stock critique{titleSuffix}
              </CardTitle>
              <CardDescription>{stockAlerts.length} produit(s) en dessous du seuil</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {stockAlerts.length === 0 && <p className="text-sm text-muted-foreground">Aucune alerte de stock</p>}
                {stockAlerts.slice(0, 5).map((item) => {
                  const alert = getStockAlert(item.quantite, item.category, item.voucher_formule, item.seuil_min);
                  return (
                    <div key={item.name} className="p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-foreground text-sm truncate">{item.name}</p>
                          <p className="text-xs text-muted-foreground">{item.category} • Seuil: {item.seuil_min}</p>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className="text-sm font-bold text-foreground">{item.quantite}</span>
                          <Badge className={`border-transparent ${alert.className}`}>{alert.label}</Badge>
                        </div>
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
              <CardTitle className="flex items-center gap-2 text-base">
                <ShoppingCart className="h-5 w-5 text-primary" />
                Commandes récentes{titleSuffix}
              </CardTitle>
              <CardDescription>Les 5 dernières commandes</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {recentOrders.length === 0 && <p className="text-sm text-muted-foreground">Aucune commande</p>}
                {recentOrders.map((order) => (
                  <div key={order.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors">
                    <div>
                      <p className="font-medium text-foreground text-sm">{order.order_number}</p>
                      <p className="text-xs text-muted-foreground">{order.client}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      {getStatusBadge(order.status)}
                      <div className="text-right">
                        {v('chiffre_affaires') && <p className="font-semibold text-foreground text-sm">{formatCFA(order.total)}</p>}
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
