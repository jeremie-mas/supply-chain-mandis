import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { isFieldPartnerRole } from '@/lib/roles';
import { getStockAlert, StockAlertInfo } from '@/lib/stockAlerts';
import { backend } from '@/lib/backend';
import { useViewSettings } from '@/hooks/useModuleAccess';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  ShoppingCart, Package, Truck, DollarSign, AlertTriangle, Clock, BarChart3,
  ArrowUpRight, ArrowDownRight, ChevronsUpDown, SlidersHorizontal, MoreVertical, PencilLine, ArrowRight,
} from 'lucide-react';
import {
  BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line,
} from 'recharts';
import { format, subMonths, subDays, startOfMonth } from 'date-fns';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { fr } from 'date-fns/locale';
import AnomalyRecommendations from '@/components/AnomalyRecommendations';
import { PAYS_LIST } from '@/types/auth';

// Espace normale comme séparateur de milliers (l'espace fine de fr-FR n'existe pas dans la police)
const formatNumber = (n: number) => (n || 0).toLocaleString('fr-FR').replace(/[  ]/g, ' ');
const formatCFA = (amount: number) => `${formatNumber(amount)} F CFA`;
const formatShort = (val: number) =>
  val >= 1_000_000 ? `${(val / 1_000_000).toFixed(1)}M` : val >= 1_000 ? `${Math.round(val / 1_000)}k` : `${val}`;

const COLORS = [
  'hsl(var(--primary))', 'hsl(152, 60%, 42%)', 'hsl(38, 92%, 52%)',
  'hsl(262, 60%, 60%)', 'hsl(0, 72%, 58%)', 'hsl(190, 60%, 45%)',
];
const GREEN = 'hsl(152, 60%, 42%)';
const RED = 'hsl(0, 78%, 60%)';

const TOOLTIP_STYLE = {
  backgroundColor: 'hsl(var(--card))',
  border: '1px solid hsl(var(--border))',
  borderRadius: '12px',
  boxShadow: '0 8px 24px rgba(16,24,40,0.08)',
  fontSize: 12,
};

const ACTIVE_STATUSES = ['en_attente', 'validee_do', 'validee_ventes', 'en_preparation', 'en_livraison'];

type StockRow = {
  id: string; name: string; reference: string; category: string; entrepot: string;
  pays_id: string; quantite: number; alert: StockAlertInfo;
};
type StockState = 'in' | 'low' | 'out';
const stockState = (r: StockRow): StockState => (r.quantite <= 0 ? 'out' : r.alert.isAlert ? 'low' : 'in');
const STATE_BADGE: Record<StockState, { label: string; variant: 'success' | 'warning' | 'danger' }> = {
  in: { label: 'En stock', variant: 'success' },
  low: { label: 'Stock bas', variant: 'warning' },
  out: { label: 'Rupture', variant: 'danger' },
};
const STATE_ORDER: Record<StockState, number> = { out: 0, low: 1, in: 2 };
type SortKey = 'name' | 'reference' | 'category' | 'entrepot' | 'quantite' | 'state';

type StatCard = {
  key: string; title: string; value: string; icon: React.ElementType;
  cur?: number; prev?: number; invert?: boolean;
};

/** Pastille de variation par rapport à la période précédente. */
const Delta = ({ current, previous, invert = false }: { current: number; previous?: number; invert?: boolean }) => {
  if (previous === undefined) return null;
  if (previous === 0 && current === 0) return null;
  const pct = previous === 0 ? 100 : ((current - previous) / previous) * 100;
  const up = pct >= 0;
  const good = invert ? !up : up;
  return (
    <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold ${good ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400' : 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400'}`}>
      {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {Math.abs(pct).toFixed(1)}%
    </span>
  );
};

const Dashboard = () => {
  const { user, selectedPaysId } = useAuth();
  const navigate = useNavigate();
  const { isColumnVisible: v } = useViewSettings('dashboard');

  const isSelfOrderer = isFieldPartnerRole(user?.role);

  const [period, setPeriod] = useState<string>('6m');
  const [stats, setStats] = useState({ orders: 0, products: 0, lowStock: 0, revenue: 0, deliveries: 0, pendingPayments: 0 });
  const [prevStats, setPrevStats] = useState<{ orders: number; revenue: number; deliveries: number; pendingPayments: number } | null>(null);
  const [ordersByStatus, setOrdersByStatus] = useState<{ name: string; value: number }[]>([]);
  const [salesByCountry, setSalesByCountry] = useState<{ pays: string; total: number }[]>([]);
  const [countryNames, setCountryNames] = useState<Record<string, string>>({});
  const [stockAlertsCount, setStockAlertsCount] = useState(0);
  const [stockRows, setStockRows] = useState<StockRow[]>([]);
  const [recentOrders, setRecentOrders] = useState<any[]>([]);
  const [monthlySales, setMonthlySales] = useState<{ month: string; ventes: number; commandes: number; encaisse: number; attente: number }[]>([]);
  const [deliveriesByStatus, setDeliveriesByStatus] = useState<{ name: string; value: number }[]>([]);
  const [stockByCategory, setStockByCategory] = useState<{ category: string; quantite: number; valeur: number }[]>([]);

  // Graphique des ventes : barre mise en avant (survol, sinon dernier mois)
  const [hoverBar, setHoverBar] = useState<number | null>(null);
  // Tableau d'inventaire : tri et filtre
  const [sortKey, setSortKey] = useState<SortKey>('state');
  const [sortAsc, setSortAsc] = useState(true);
  const [stateFilter, setStateFilter] = useState<Record<StockState, boolean>>({ in: true, low: true, out: true });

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
      const startDate = getPeriodStart();
      const periodStart = startDate.toISOString();

      // Commandes de la période
      let ordersQuery = backend.from('orders').select('*').gte('created_at', periodStart);
      if (paysFilter) ordersQuery = ordersQuery.eq('pays_id', paysFilter);
      if (isSelfOrderer) ordersQuery = ordersQuery.eq('created_by', user.id);
      const { data: ordersData } = await ordersQuery;
      const orders = ordersData || [];

      // Période précédente de même durée, pour les pastilles de variation
      const prevStart = new Date(2 * startDate.getTime() - Date.now()).toISOString();
      let prevQuery = backend.from('orders').select('status, total, payment_status').gte('created_at', prevStart).lt('created_at', periodStart);
      if (paysFilter) prevQuery = prevQuery.eq('pays_id', paysFilter);
      if (isSelfOrderer) prevQuery = prevQuery.eq('created_by', user.id);
      const { data: prevData } = await prevQuery;
      const prev = prevData || [];
      setPrevStats({
        orders: prev.filter(o => ACTIVE_STATUSES.includes(o.status)).length,
        revenue: prev.reduce((sum, o) => sum + (o.total || 0), 0),
        deliveries: prev.filter(o => o.status === 'livree').length,
        pendingPayments: prev.filter(o => o.payment_status !== 'paye').length,
      });

      // Indicateurs
      const activeOrders = orders.filter(o => ACTIVE_STATUSES.includes(o.status)).length;
      const revenue = orders.reduce((sum, o) => sum + (o.total || 0), 0);
      const deliveredCount = orders.filter(o => o.status === 'livree').length;
      const pendingPayments = orders.filter(o => o.payment_status !== 'paye').length;

      // Commandes par statut
      const statusMap: Record<string, string> = {
        en_attente: 'En attente', en_cours: 'En cours', validee: 'Validée',
        livree: 'Livrée', annulee: 'Annulée',
      };
      const statusCounts = orders.reduce((acc, o) => {
        acc[o.status] = (acc[o.status] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);
      setOrdersByStatus(Object.entries(statusCounts).map(([k, val]) => ({ name: statusMap[k] || k, value: val })));

      // Livraisons par statut
      const deliveryStatusMap: Record<string, string> = {
        en_attente: 'En attente', en_cours: 'En transit', validee: 'Prête', livree: 'Livrée', annulee: 'Annulée',
      };
      setDeliveriesByStatus(Object.entries(statusCounts).map(([k, val]) => ({ name: deliveryStatusMap[k] || k, value: val })));

      // Commandes récentes
      setRecentOrders([...orders].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 5));

      // Ventes mensuelles, avec la part encaissée et la part en attente
      const monthsCount = getMonthsCount();
      const monthlyData: Record<string, { ventes: number; commandes: number; encaisse: number; attente: number }> = {};
      for (let i = monthsCount - 1; i >= 0; i--) {
        const d = subMonths(new Date(), i);
        const key = format(startOfMonth(d), 'yyyy-MM');
        monthlyData[key] = { ventes: 0, commandes: 0, encaisse: 0, attente: 0 };
      }
      orders.forEach(o => {
        const key = o.created_at.substring(0, 7);
        if (monthlyData[key]) {
          monthlyData[key].ventes += o.total || 0;
          monthlyData[key].commandes += 1;
          if (o.payment_status === 'paye') monthlyData[key].encaisse += o.total || 0;
          else monthlyData[key].attente += o.total || 0;
        }
      });
      setMonthlySales(Object.entries(monthlyData).map(([key, val]) => {
        const d = new Date(key + '-01');
        return { month: format(d, 'MMM yy', { locale: fr }), ...val };
      }));

      // Ventes par pays
      const { data: paysData } = await backend.from('pays').select('*');
      const countryMap = (paysData || []).reduce((acc, p) => { acc[p.id] = p.nom; return acc; }, {} as Record<string, string>);
      setCountryNames(countryMap);
      const salesMap = orders.reduce((acc, o) => {
        acc[o.pays_id] = (acc[o.pays_id] || 0) + (o.total || 0);
        return acc;
      }, {} as Record<string, number>);
      setSalesByCountry(Object.entries(salesMap).map(([k, val]) => ({ pays: countryMap[k] || k, total: val })));

      // Stock
      let stockItems: any[] = [];
      if (!isSelfOrderer) {
        let stockQuery = backend.from('stock').select('*, products(name, reference, category, prix_vente, voucher_formule)');
        if (paysFilter) stockQuery = stockQuery.eq('pays_id', paysFilter);
        const { data: stockData } = await stockQuery;
        stockItems = stockData || [];
      }

      const rows: StockRow[] = stockItems.map((s: any) => ({
        id: s.id,
        name: s.products?.name || 'Inconnu',
        reference: s.products?.reference || '—',
        category: s.products?.category || 'Autre',
        entrepot: s.entrepot || '',
        pays_id: s.pays_id,
        quantite: s.quantite,
        alert: getStockAlert(s.quantite, s.products?.category, s.products?.voucher_formule, s.seuil_min),
      }));
      setStockRows(rows);
      const alertsCount = rows.filter(r => r.alert.isAlert).length;
      setStockAlertsCount(alertsCount);

      // Stock par catégorie
      const catMap: Record<string, { quantite: number; valeur: number }> = {};
      stockItems.forEach((s: any) => {
        const cat = s.products?.category || 'Autre';
        if (!catMap[cat]) catMap[cat] = { quantite: 0, valeur: 0 };
        catMap[cat].quantite += s.quantite;
        catMap[cat].valeur += s.quantite * (s.products?.prix_vente || 0);
      });
      setStockByCategory(Object.entries(catMap).map(([category, val]) => ({ category, ...val })));

      // Nombre de produits (communs à tous les pays : pas de filtre par pays)
      let productsCount: number | null = 0;
      if (!isSelfOrderer) {
        const { count } = await backend.from('products').select('id', { count: 'exact', head: true });
        productsCount = count;
      }

      setStats({
        orders: activeOrders,
        products: productsCount || 0,
        lowStock: alertsCount,
        revenue,
        deliveries: deliveredCount,
        pendingPayments,
      });
    };

    fetchData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paysFilter, period, user?.id, isSelfOrderer]);

  const allStatCardsDefault: StatCard[] = [
    { key: 'total_commandes', title: 'Commandes actives', value: stats.orders.toString(), icon: ShoppingCart, cur: stats.orders, prev: prevStats?.orders },
    { key: 'total_produits', title: 'Produits', value: stats.products.toString(), icon: Package },
    { key: 'alertes_stock', title: 'Alertes stock', value: stats.lowStock.toString(), icon: AlertTriangle },
    { key: 'chiffre_affaires', title: "Chiffre d'affaires", value: formatCFA(stats.revenue), icon: DollarSign, cur: stats.revenue, prev: prevStats?.revenue },
    { key: 'total_livraisons', title: 'Livraisons effectuées', value: stats.deliveries.toString(), icon: Truck, cur: stats.deliveries, prev: prevStats?.deliveries },
    { key: 'paiements_en_attente', title: 'Paiements en attente', value: stats.pendingPayments.toString(), icon: Clock, cur: stats.pendingPayments, prev: prevStats?.pendingPayments, invert: true },
  ];

  const allStatCardsSelf: StatCard[] = [
    { key: 'total_commandes', title: 'Mes commandes', value: stats.orders.toString(), icon: ShoppingCart, cur: stats.orders, prev: prevStats?.orders },
    { key: 'chiffre_affaires', title: 'Total dépensé', value: formatCFA(stats.revenue), icon: DollarSign, cur: stats.revenue, prev: prevStats?.revenue },
    { key: 'paiements_en_attente', title: 'Paiements en attente', value: stats.pendingPayments.toString(), icon: Clock, cur: stats.pendingPayments, prev: prevStats?.pendingPayments, invert: true },
    { key: 'total_livraisons', title: 'Livraisons reçues', value: stats.deliveries.toString(), icon: Truck, cur: stats.deliveries, prev: prevStats?.deliveries },
  ];

  const statCards = (isSelfOrderer ? allStatCardsSelf : allStatCardsDefault).filter(c => v(c.key));

  // Donut des alertes : répartition des lignes de stock
  const stockSplit = useMemo(() => {
    const c = { in: 0, low: 0, out: 0 };
    stockRows.forEach(r => { c[stockState(r)] += 1; });
    const total = stockRows.length;
    const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
    return {
      total,
      data: [
        { key: 'in', name: 'En stock', value: c.in, pct: pct(c.in), fill: GREEN },
        { key: 'low', name: 'Stock bas', value: c.low, pct: pct(c.low), fill: RED },
        { key: 'out', name: 'Rupture', value: c.out, pct: pct(c.out), fill: 'url(#hatch)' },
      ],
    };
  }, [stockRows]);

  const visibleRows = useMemo(() => {
    const rows = stockRows.filter(r => stateFilter[stockState(r)]);
    const val = (r: StockRow): string | number => {
      switch (sortKey) {
        case 'quantite': return r.quantite;
        case 'state': return STATE_ORDER[stockState(r)] * 1e12 + r.quantite;
        case 'entrepot': return `${countryNames[r.pays_id] || ''} ${r.entrepot}`;
        default: return r[sortKey];
      }
    };
    return [...rows].sort((a, b) => {
      const x = val(a), y = val(b);
      const cmp = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr');
      return sortAsc ? cmp : -cmp;
    });
  }, [stockRows, stateFilter, sortKey, sortAsc, countryNames]);

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) setSortAsc(a => !a);
    else { setSortKey(key); setSortAsc(true); }
  };

  const sortHead = (k: SortKey, label: string) => (
    <TableHead>
      <button onClick={() => toggleSort(k)} className="inline-flex items-center gap-1 hover:text-foreground">
        {label}
        <ChevronsUpDown className={`h-3.5 w-3.5 ${sortKey === k ? 'text-foreground' : 'opacity-50'}`} />
      </button>
    </TableHead>
  );

  const getStatusBadge = (status: string) => {
    const map: Record<string, { label: string; variant: 'success' | 'warning' | 'danger' | 'muted' | 'secondary' }> = {
      en_attente: { label: 'En attente', variant: 'warning' },
      validee_do: { label: 'Validée DO', variant: 'secondary' },
      validee_ventes: { label: 'Validée Ventes', variant: 'secondary' },
      en_preparation: { label: 'En préparation', variant: 'secondary' },
      en_livraison: { label: 'En livraison', variant: 'secondary' },
      en_cours: { label: 'En cours', variant: 'secondary' },
      validee: { label: 'Validée', variant: 'success' },
      livree: { label: 'Livrée', variant: 'success' },
      annulee: { label: 'Annulée', variant: 'danger' },
    };
    const b = map[status];
    return b ? <Badge variant={b.variant}>{b.label}</Badge> : <Badge variant="muted">{status}</Badge>;
  };

  const activeBar = hoverBar ?? monthlySales.length - 1;
  const active = monthlySales[activeBar];
  const showStock = v('stock_value') && !isSelfOrderer;
  const showSales = v('chiffre_affaires');
  const paidLabel = isSelfOrderer ? 'Payé' : 'Encaissé';

  return (
    <div className="space-y-6">
      {/* Titre de page + période */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between animate-fade-in-up">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">Tableau de bord</h2>
          <p className="text-sm text-muted-foreground">Aperçu de votre activité{titleSuffix} · {periodLabel}</p>
        </div>
        <Select value={period} onValueChange={setPeriod}>
          <SelectTrigger className="w-[190px] rounded-full bg-card">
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
      </div>

      {/* Cartes KPI */}
      {statCards.length > 0 && (
        <div className={`grid gap-4 grid-cols-1 sm:grid-cols-2 ${statCards.length === 4 ? 'xl:grid-cols-4' : statCards.length <= 3 ? 'xl:grid-cols-3' : 'xl:grid-cols-3 2xl:grid-cols-6'}`}>
          {statCards.map((stat, i) => (
            <Card key={stat.key} className={`glass-card-premium animate-fade-in-up stagger-${i + 1}`}>
              <CardContent className="p-5">
                <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-muted/50">
                    <stat.icon className="h-4 w-4 text-foreground/70" strokeWidth={1.75} />
                  </span>
                  {stat.title}
                </div>
                <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
                  <p className="text-2xl font-bold tracking-tight text-foreground">{stat.value}</p>
                  {stat.cur !== undefined && <Delta current={stat.cur} previous={stat.prev} invert={stat.invert} />}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {stat.cur !== undefined ? 'vs période précédente' : stat.key === 'alertes_stock' ? 'lignes sous le seuil' : 'au catalogue'}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Flux des ventes + Alertes de stock */}
      {(showSales || showStock) && (
        <div className="grid gap-6 lg:grid-cols-3">
          {showSales && (
            <Card className={showStock ? 'lg:col-span-2' : 'lg:col-span-3'}>
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 space-y-0 pb-2">
                <div>
                  <CardTitle className="text-base font-semibold">{isSelfOrderer ? 'Flux des achats' : 'Flux des ventes'}</CardTitle>
                  <p className="mt-1 text-2xl font-bold tracking-tight">{formatCFA(stats.revenue)}</p>
                </div>
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-primary" />{paidLabel}</span>
                  <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: 'hsl(var(--chart-expense))' }} />En attente</span>
                </div>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart
                    data={monthlySales}
                    barCategoryGap="22%"
                    onMouseLeave={() => setHoverBar(null)}
                    onMouseMove={(st: any) => { if (st && typeof st.activeTooltipIndex === 'number') setHoverBar(st.activeTooltipIndex); }}
                  >
                    <defs>
                      <pattern id="barHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                        <rect width="6" height="6" fill="hsl(var(--muted))" />
                        <line x1="0" y1="0" x2="0" y2="6" stroke="hsl(var(--chart-neutral))" strokeWidth="3" />
                      </pattern>
                    </defs>
                    <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="hsl(var(--border))" />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} stroke="hsl(var(--muted-foreground))" fontSize={12} />
                    <YAxis axisLine={false} tickLine={false} stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={formatShort} width={44} />
                    <Tooltip cursor={false} contentStyle={TOOLTIP_STYLE} formatter={(value: number, name: string) => [formatCFA(value), name]} />
                    <Bar dataKey="encaisse" name={paidLabel} stackId="v" radius={[8, 8, 8, 8]}>
                      {monthlySales.map((_, idx) => (
                        <Cell key={idx} fill={idx === activeBar ? 'hsl(var(--primary))' : 'url(#barHatch)'} />
                      ))}
                    </Bar>
                    <Bar dataKey="attente" name="En attente" stackId="v" radius={[8, 8, 8, 8]}>
                      {monthlySales.map((_, idx) => (
                        <Cell key={idx} fill={idx === activeBar ? 'hsl(var(--chart-expense))' : 'url(#barHatch)'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
                {active && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    <span className="font-medium capitalize text-foreground">{active.month}</span> : {formatCFA(active.encaisse)} {isSelfOrderer ? 'payés' : 'encaissés'}, {formatCFA(active.attente)} en attente · {active.commandes} commande(s)
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {showStock && (
            <Card className={showSales ? '' : 'lg:col-span-3'}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-base font-semibold">Alertes de stock</CardTitle>
                <Button variant="ghost" size="sm" className="h-8 rounded-full text-xs" onClick={() => navigate('/dashboard/inventory')}>
                  Voir <ArrowRight className="ml-1 h-3.5 w-3.5" />
                </Button>
              </CardHeader>
              <CardContent>
                <div className="relative">
                  <ResponsiveContainer width="100%" height={210}>
                    <PieChart>
                      <defs>
                        <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                          <rect width="6" height="6" fill="hsl(var(--muted))" />
                          <line x1="0" y1="0" x2="0" y2="6" stroke="hsl(var(--muted-foreground) / 0.45)" strokeWidth="3" />
                        </pattern>
                      </defs>
                      <Pie
                        data={stockSplit.total ? stockSplit.data : [{ name: 'Aucun', value: 1, fill: 'hsl(var(--muted))' }]}
                        cx="50%" cy="50%" innerRadius={62} outerRadius={92}
                        paddingAngle={stockSplit.total ? 3 : 0} cornerRadius={6}
                        dataKey="value" stroke="none" startAngle={90} endAngle={-270}
                      >
                        {(stockSplit.total ? stockSplit.data : [{ fill: 'hsl(var(--muted))' }]).map((d, idx) => (
                          <Cell key={idx} fill={d.fill} />
                        ))}
                      </Pie>
                      {stockSplit.total > 0 && <Tooltip contentStyle={TOOLTIP_STYLE} />}
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-bold">{stockSplit.total}</span>
                    <span className="text-xs text-muted-foreground">lignes de stock</span>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  {stockSplit.data.map(d => (
                    <div key={d.key} className="rounded-xl border border-border p-2.5">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${d.key === 'out' ? 'bg-hatch border border-border' : ''}`}
                          style={d.key === 'out' ? undefined : { background: d.fill }}
                        />
                        <span className="truncate">{d.name}</span>
                      </div>
                      <p className="mt-1 text-lg font-bold">{d.value}</p>
                      <p className="text-[11px] text-muted-foreground">{d.pct}%</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Inventaire produits */}
      {showStock && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <div>
              <CardTitle className="text-base font-semibold">Inventaire produits{titleSuffix}</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">{visibleRows.length} ligne(s) · {stockAlertsCount} sous le seuil</p>
            </div>
            <div className="flex items-center gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-9 rounded-full">
                    <SlidersHorizontal className="mr-1.5 h-4 w-4" /> Filtrer
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuLabel>Statut</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {(Object.keys(STATE_BADGE) as StockState[]).map(k => (
                    <DropdownMenuCheckboxItem
                      key={k}
                      checked={stateFilter[k]}
                      onCheckedChange={(c) => setStateFilter(f => ({ ...f, [k]: !!c }))}
                    >
                      {STATE_BADGE[k].label}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <Button size="sm" className="h-9 rounded-full" onClick={() => navigate('/dashboard/inventory')}>Voir tout</Button>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  {sortHead('name', 'Nom')}
                  {sortHead('reference', 'Référence')}
                  {sortHead('category', 'Catégorie')}
                  {sortHead('entrepot', 'Emplacement')}
                  {sortHead('quantite', 'Unités')}
                  {sortHead('state', 'Statut')}
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleRows.length === 0 && (
                  <TableRow><TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">Aucune ligne de stock</TableCell></TableRow>
                )}
                {visibleRows.slice(0, 8).map(r => {
                  const st = STATE_BADGE[stockState(r)];
                  return (
                    <TableRow key={r.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/60">
                            <Package className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
                          </span>
                          <span className="font-medium text-foreground">{r.name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{r.reference}</TableCell>
                      <TableCell className="text-muted-foreground">{r.category}</TableCell>
                      <TableCell className="text-muted-foreground">{[countryNames[r.pays_id], r.entrepot].filter(Boolean).join(' · ') || '—'}</TableCell>
                      <TableCell className="font-medium">{formatNumber(r.quantite)}</TableCell>
                      <TableCell><Badge variant={st.variant}>{st.label}</Badge></TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button variant="outline" size="icon" className="h-8 w-8 rounded-lg" title="Gérer le stock" onClick={() => navigate('/dashboard/inventory')}>
                            <PencilLine className="h-4 w-4" />
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="outline" size="icon" className="h-8 w-8 rounded-lg" title="Plus d'actions">
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => navigate('/dashboard/inventory')}>Ouvrir dans Stocks</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => navigate('/dashboard/products')}>Voir les produits</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => navigate('/dashboard/orders')}>Voir les commandes</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {!isSelfOrderer && <AnomalyRecommendations />}

      {/* Commandes récentes */}
      {v('total_commandes') && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base font-semibold">Commandes récentes{titleSuffix}</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">Les 5 dernières commandes</p>
            </div>
            <Button variant="outline" size="sm" className="h-9 rounded-full" onClick={() => navigate('/dashboard/orders')}>Voir tout</Button>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>N°</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead>Date</TableHead>
                  {showSales && <TableHead className="text-right">Montant</TableHead>}
                  <TableHead>Statut</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentOrders.length === 0 && (
                  <TableRow><TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">Aucune commande</TableCell></TableRow>
                )}
                {recentOrders.map(order => (
                  <TableRow key={order.id}>
                    <TableCell className="font-medium">{order.order_number}</TableCell>
                    <TableCell className="text-muted-foreground">{order.client}</TableCell>
                    <TableCell className="text-muted-foreground">{new Date(order.created_at).toLocaleDateString('fr-FR')}</TableCell>
                    {showSales && <TableCell className="text-right font-medium">{formatCFA(order.total)}</TableCell>}
                    <TableCell>{getStatusBadge(order.status)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Analyses complémentaires */}
      <div className="grid gap-6 lg:grid-cols-3">
        {v('total_commandes') && (
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base font-semibold">Commandes par statut</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie data={ordersByStatus} cx="50%" cy="50%" innerRadius={48} outerRadius={76} paddingAngle={3} cornerRadius={5} dataKey="value" stroke="none">
                    {ordersByStatus.map((_, index) => <Cell key={index} fill={COLORS[index % COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                </PieChart>
              </ResponsiveContainer>
              <div className="mt-2 space-y-1.5">
                {ordersByStatus.map((item, i) => (
                  <div key={item.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-muted-foreground"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />{item.name}</span>
                    <span className="font-medium">{item.value}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {v('total_livraisons') && (
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base font-semibold">Livraisons par statut</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie data={deliveriesByStatus} cx="50%" cy="50%" innerRadius={48} outerRadius={76} paddingAngle={3} cornerRadius={5} dataKey="value" stroke="none">
                    {deliveriesByStatus.map((_, index) => <Cell key={index} fill={COLORS[(index + 1) % COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                </PieChart>
              </ResponsiveContainer>
              <div className="mt-2 space-y-1.5">
                {deliveriesByStatus.map((item, i) => (
                  <div key={item.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-muted-foreground"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: COLORS[(i + 1) % COLORS.length] }} />{item.name}</span>
                    <span className="font-medium">{item.value}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {showStock && (
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base font-semibold">Stock par catégorie</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={stockByCategory} layout="vertical">
                  <CartesianGrid horizontal={false} strokeDasharray="4 4" stroke="hsl(var(--border))" />
                  <XAxis type="number" axisLine={false} tickLine={false} stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={formatShort} />
                  <YAxis dataKey="category" type="category" axisLine={false} tickLine={false} stroke="hsl(var(--muted-foreground))" fontSize={11} width={84} />
                  <Tooltip cursor={{ fill: 'hsl(var(--muted))' }} contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="quantite" name="Quantité" fill="hsl(var(--primary))" radius={[0, 6, 6, 0]} barSize={14} />
                </BarChart>
              </ResponsiveContainer>
              {showSales && stockByCategory.length > 0 && (
                <div className="mt-3 rounded-xl border border-border p-3">
                  <p className="text-xs text-muted-foreground">Valeur totale du stock</p>
                  <p className="text-lg font-bold">{formatCFA(stockByCategory.reduce((sum, c) => sum + c.valeur, 0))}</p>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {showSales && !isSelfOrderer && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base font-semibold">
                <BarChart3 className="h-4 w-4 text-muted-foreground" />
                {paysFilter ? `Ventes ${paysNom}` : 'Ventes par pays'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={salesByCountry} barCategoryGap="30%">
                  <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="hsl(var(--border))" />
                  <XAxis dataKey="pays" axisLine={false} tickLine={false} stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis axisLine={false} tickLine={false} stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={formatShort} width={44} />
                  <Tooltip cursor={{ fill: 'hsl(var(--muted))' }} formatter={(value: number) => formatCFA(value)} contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="total" name="Ventes" fill="hsl(var(--primary))" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {v('total_commandes') && (
          <Card className={showSales && !isSelfOrderer ? '' : 'lg:col-span-2'}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-semibold">Volume de commandes mensuel</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={monthlySales}>
                  <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="hsl(var(--border))" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis axisLine={false} tickLine={false} stroke="hsl(var(--muted-foreground))" fontSize={11} allowDecimals={false} width={32} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Line type="monotone" dataKey="commandes" name="Commandes" stroke="hsl(var(--primary))" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
