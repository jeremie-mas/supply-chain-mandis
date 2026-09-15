import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useViewSettings } from '@/hooks/useModuleAccess';
import { PAYS_LIST } from '@/types/auth';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import {
  Store, ShoppingCart, Package, DollarSign, MapPin, Search, Phone, Mail,
  CheckCircle2, Clock, AlertTriangle, ChevronRight, BoxIcon, Tv, Download,
  TrendingUp, CreditCard, RefreshCw, Truck, ArrowUpRight
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import * as XLSX from 'xlsx';

interface BoutiqueData {
  id: string;
  name: string;
  manager_name: string;
  email: string;
  phone: string;
  pays_id: string;
  locality_region: string | null;
  locality_prefecture: string | null;
  locality_name: string | null;
  created_at: string;
  total_orders: number;
  delivered_orders: number;
  pending_orders: number;
  total_revenue: number;
  paid_revenue: number;
  pending_revenue: number;
  cartons_decodeurs: number;
  kits_paraboles: number;
  vouchers_count: number;
  subscriptions_count: number;
  subscriptions_revenue: number;
  last_activity: string | null;
  status: 'active' | 'en_attente' | 'inactive';
  orders: any[];
  subscriptions: any[];
}

const formatCFA = (n: number) => `${n.toLocaleString('fr-FR')} F CFA`;

const ShopsTracking = () => {
  const { selectedPaysId } = useAuth();
  const { isColumnVisible: v } = useViewSettings('shops');
  const { toast } = useToast();

  const [boutiques, setBoutiques] = useState<BoutiqueData[]>([]);
  const [loading, setLoading] = useState(true);
  const [rlsBlocked, setRlsBlocked] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'en_attente' | 'inactive'>('all');
  const [selectedBoutique, setSelectedBoutique] = useState<BoutiqueData | null>(null);

  const getPaysName = (id: string) => PAYS_LIST.find(p => p.id === id)?.nom || id;

  const fetchData = async () => {
    setLoading(true);
    setRlsBlocked(false);
    try {
      // 1. Récupérer les utilisateurs ayant le rôle "boutique"
      const { data: userRoles, error: userRolesErr } = await supabase
        .from('user_roles')
        .select('user_id, role')
        .eq('role', 'boutique');

      const boutiqueUserIds = (userRoles || []).map(r => r.user_id);

      // 2. Récupérer les profils correspondants
      let profilesQuery = supabase.from('profiles').select('*');
      if (selectedPaysId !== 'all') {
        profilesQuery = profilesQuery.eq('pays_id', selectedPaysId);
      }
      const { data: profiles, error: profilesErr } = await profilesQuery;

      const boutiqueProfiles = (profiles || []).filter(p => boutiqueUserIds.includes(p.user_id));

      // 3. Récupérer toutes les commandes liées aux boutiques
      let ordersQuery = supabase
        .from('orders')
        .select('*, order_items(*, products(name, category, sous_type, unite))')
        .order('created_at', { ascending: false });

      if (selectedPaysId !== 'all') {
        ordersQuery = ordersQuery.eq('pays_id', selectedPaysId);
      }
      const { data: allOrders, error: ordersErr } = await ordersQuery;

      // 4. Récupérer les abonnements réalisés par les boutiques
      let subsQuery = supabase
        .from('subscriptions')
        .select('*')
        .order('created_at', { ascending: false });

      if (selectedPaysId !== 'all') {
        subsQuery = subsQuery.eq('pays_id', selectedPaysId);
      }
      const { data: allSubs, error: subsErr } = await subsQuery;

      // Détection des restrictions d'accès RLS Supabase
      const isRlsError = (err: any) => err && (err.code === '42501' || err.message?.includes('permission') || err.message?.includes('policy'));
      if (isRlsError(profilesErr) || isRlsError(ordersErr) || isRlsError(userRolesErr)) {
        setRlsBlocked(true);
      }

      // 5. Agrégation par boutique
      const boutiqueMap = new Map<string, BoutiqueData>();

      // Initialiser avec les profils boutique
      for (const p of boutiqueProfiles) {
        const fullName = `${p.first_name || ''} ${p.last_name || ''}`.trim() || 'Boutique';
        boutiqueMap.set(p.user_id, {
          id: p.user_id,
          name: fullName,
          manager_name: fullName,
          email: p.email || '',
          phone: p.phone || '',
          pays_id: p.pays_id || 'ci',
          locality_region: (p as any).locality_region || null,
          locality_prefecture: (p as any).locality_prefecture || null,
          locality_name: (p as any).locality_name || null,
          created_at: p.created_at,
          total_orders: 0,
          delivered_orders: 0,
          pending_orders: 0,
          total_revenue: 0,
          paid_revenue: 0,
          pending_revenue: 0,
          cartons_decodeurs: 0,
          kits_paraboles: 0,
          vouchers_count: 0,
          subscriptions_count: 0,
          subscriptions_revenue: 0,
          last_activity: null,
          status: 'inactive',
          orders: [],
          subscriptions: [],
        });
      }

      // Associer les commandes aux boutiques
      for (const order of (allOrders || [])) {
        const isBoutiqueOrder = order.client_type === 'boutique' || order.created_by_role === 'boutique' || (order.created_by && boutiqueMap.has(order.created_by));
        if (!isBoutiqueOrder) continue;

        let bData: BoutiqueData | undefined;
        if (order.created_by && boutiqueMap.has(order.created_by)) {
          bData = boutiqueMap.get(order.created_by);
        } else {
          const key = `client-${order.client}`;
          if (!boutiqueMap.has(key)) {
            boutiqueMap.set(key, {
              id: key,
              name: order.client,
              manager_name: order.client,
              email: '',
              phone: '',
              pays_id: order.pays_id || 'ci',
              locality_region: order.locality_region,
              locality_prefecture: order.locality_prefecture,
              locality_name: order.locality_name,
              created_at: order.created_at,
              total_orders: 0,
              delivered_orders: 0,
              pending_orders: 0,
              total_revenue: 0,
              paid_revenue: 0,
              pending_revenue: 0,
              cartons_decodeurs: 0,
              kits_paraboles: 0,
              vouchers_count: 0,
              subscriptions_count: 0,
              subscriptions_revenue: 0,
              last_activity: null,
              status: 'inactive',
              orders: [],
              subscriptions: [],
            });
          }
          bData = boutiqueMap.get(key);
        }

        if (bData) {
          bData.orders.push(order);
          bData.total_orders += 1;
          bData.total_revenue += order.total || 0;

          if (order.status === 'livree') {
            bData.delivered_orders += 1;
          } else if (order.status !== 'annulee') {
            bData.pending_orders += 1;
          }

          if (order.payment_status === 'paye') {
            bData.paid_revenue += order.total || 0;
          } else if (order.status !== 'annulee') {
            bData.pending_revenue += order.total || 0;
          }

          if (order.status === 'livree' && order.order_items) {
            for (const item of order.order_items) {
              const cat = (item.products?.category || item.product_name || '').toLowerCase();
              if (cat.includes('décodeur') || cat.includes('decodeur')) {
                bData.cartons_decodeurs += item.quantity || 0;
              } else if (cat.includes('parabole') || cat.includes('kit')) {
                bData.kits_paraboles += item.quantity || 0;
              } else if (cat.includes('voucher')) {
                bData.vouchers_count += item.quantity || 0;
              }
            }
          }

          if (!bData.last_activity || new Date(order.created_at) > new Date(bData.last_activity)) {
            bData.last_activity = order.created_at;
          }
        }
      }

      // Associer les abonnements
      for (const sub of (allSubs || [])) {
        let bData: BoutiqueData | undefined;
        if (sub.created_by && boutiqueMap.has(sub.created_by)) {
          bData = boutiqueMap.get(sub.created_by);
        } else if (sub.shop_name) {
          bData = Array.from(boutiqueMap.values()).find(b => b.name.toLowerCase() === sub.shop_name.toLowerCase());
        }

        if (!bData && (sub.shop_name || sub.kind === 'boutique')) {
          const shopName = sub.shop_name || 'Boutique';
          const key = `shop-${shopName}`;
          if (!boutiqueMap.has(key)) {
            boutiqueMap.set(key, {
              id: key,
              name: shopName,
              manager_name: shopName,
              email: '',
              phone: '',
              pays_id: sub.pays_id || 'ci',
              locality_region: sub.locality_region || null,
              locality_prefecture: sub.locality_prefecture || null,
              locality_name: sub.locality_name || null,
              created_at: sub.created_at,
              total_orders: 0,
              delivered_orders: 0,
              pending_orders: 0,
              total_revenue: 0,
              paid_revenue: 0,
              pending_revenue: 0,
              cartons_decodeurs: 0,
              kits_paraboles: 0,
              vouchers_count: 0,
              subscriptions_count: 0,
              subscriptions_revenue: 0,
              last_activity: null,
              status: 'inactive',
              orders: [],
              subscriptions: [],
            });
          }
          bData = boutiqueMap.get(key);
        }

        if (bData) {
          bData.subscriptions.push(sub);
          bData.subscriptions_count += 1;
          bData.subscriptions_revenue += sub.montant || 0;
          if (!bData.last_activity || new Date(sub.created_at) > new Date(bData.last_activity)) {
            bData.last_activity = sub.created_at;
          }
        }
      }

      // Déterminer le statut d'activité
      const result = Array.from(boutiqueMap.values()).map(b => {
        let status: 'active' | 'en_attente' | 'inactive' = 'inactive';
        if (b.total_orders > 0 || b.subscriptions_count > 0) {
          const daysSinceLastActivity = b.last_activity
            ? (Date.now() - new Date(b.last_activity).getTime()) / (1000 * 3600 * 24)
            : 999;
          if (daysSinceLastActivity <= 30) {
            status = 'active';
          } else {
            status = 'en_attente';
          }
        }
        return { ...b, status };
      });

      result.sort((a, b) => b.total_revenue - a.total_revenue);

      setBoutiques(result);
    } catch (err: any) {
      toast({ title: 'Erreur', description: 'Impossible de charger les données des boutiques.', variant: 'destructive' });
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, [selectedPaysId]);

  const filteredBoutiques = useMemo(() => {
    return boutiques.filter(b => {
      const matchSearch =
        b.name.toLowerCase().includes(search.toLowerCase()) ||
        b.manager_name.toLowerCase().includes(search.toLowerCase()) ||
        (b.locality_name || '').toLowerCase().includes(search.toLowerCase()) ||
        (b.locality_region || '').toLowerCase().includes(search.toLowerCase()) ||
        (b.email || '').toLowerCase().includes(search.toLowerCase());

      const matchStatus = statusFilter === 'all' || b.status === statusFilter;

      return matchSearch && matchStatus;
    });
  }, [boutiques, search, statusFilter]);

  const totalBoutiquesCount = boutiques.length;
  const activeBoutiquesCount = boutiques.filter(b => b.status === 'active').length;
  const totalGlobalCA = boutiques.reduce((acc, b) => acc + b.total_revenue, 0);
  const totalGlobalDecodeurs = boutiques.reduce((acc, b) => acc + b.cartons_decodeurs, 0);
  const totalGlobalKits = boutiques.reduce((acc, b) => acc + b.kits_paraboles, 0);
  const totalGlobalSubs = boutiques.reduce((acc, b) => acc + b.subscriptions_count, 0);

  const handleExport = () => {
    const exportData = filteredBoutiques.map(b => ({
      'Boutique': b.name,
      'Gérant / Contact': b.manager_name,
      'Téléphone': b.phone || '—',
      'Email': b.email || '—',
      'Pays': getPaysName(b.pays_id),
      'Région': b.locality_region || '—',
      'Ville / Préfecture': [b.locality_prefecture, b.locality_name].filter(Boolean).join(' - ') || '—',
      'Commandes Totales': b.total_orders,
      'Commandes Livrées': b.delivered_orders,
      'CA Matériel (F CFA)': b.total_revenue,
      'Montant Payé (F CFA)': b.paid_revenue,
      'Encours Restant (F CFA)': b.pending_revenue,
      'Cartons Décodeurs': b.cartons_decodeurs,
      'Kits Paraboles': b.kits_paraboles,
      'Abonnements Réalisés': b.subscriptions_count,
      'CA Abonnements (F CFA)': b.subscriptions_revenue,
      'Statut': b.status === 'active' ? 'Active' : b.status === 'en_attente' ? 'En veille' : 'Inactive',
      'Dernière Activité': b.last_activity ? new Date(b.last_activity).toLocaleDateString('fr-FR') : '—',
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Suivi Boutiques');
    XLSX.writeFile(wb, `suivi-boutiques-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Store className="h-6 w-6 text-primary" /> Suivi des Boutiques
          </h1>
          <p className="text-muted-foreground text-sm">
            Pilotage de l'activité, des ventes, du stock reçu et des abonnements des boutiques
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={fetchData} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} /> Actualiser
          </Button>
          <Button variant="outline" size="sm" onClick={handleExport} disabled={filteredBoutiques.length === 0}>
            <Download className="h-4 w-4 mr-2" /> Exporter Excel
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {v('kpi_total_boutiques') && (
          <Card className="border border-border/60 shadow-sm">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="p-3 rounded-xl bg-primary/10 text-primary">
                <Store className="h-6 w-6" />
              </div>
              <div>
                <p className="text-2xl font-bold">{totalBoutiquesCount}</p>
                <p className="text-xs text-muted-foreground">
                  <span className="text-emerald-600 font-semibold">{activeBoutiquesCount} actives</span> sur les 30 derniers jours
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {v('kpi_ca_total') && (
          <Card className="border border-border/60 shadow-sm">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-600">
                <DollarSign className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xl font-bold">{formatCFA(totalGlobalCA)}</p>
                <p className="text-xs text-muted-foreground">Chiffre d'affaires global boutiques</p>
              </div>
            </CardContent>
          </Card>
        )}

        {v('kpi_stock_total') && (
          <Card className="border border-border/60 shadow-sm">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="p-3 rounded-xl bg-blue-500/10 text-blue-600">
                <BoxIcon className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xl font-bold">
                  {totalGlobalDecodeurs} <span className="text-xs font-normal text-muted-foreground">cartons</span> / {totalGlobalKits} <span className="text-xs font-normal text-muted-foreground">kits</span>
                </p>
                <p className="text-xs text-muted-foreground">Matériel total livré aux boutiques</p>
              </div>
            </CardContent>
          </Card>
        )}

        {v('kpi_abonnements') && (
          <Card className="border border-border/60 shadow-sm">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="p-3 rounded-xl bg-purple-500/10 text-purple-600">
                <Tv className="h-6 w-6" />
              </div>
              <div>
                <p className="text-2xl font-bold">{totalGlobalSubs}</p>
                <p className="text-xs text-muted-foreground">Abonnements souscrits en boutique</p>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      <Card className="border border-border/60 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-lg">Liste des Boutiques & Performance</CardTitle>
              <CardDescription>{filteredBoutiques.length} boutique(s) répertoriée(s)</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Rechercher une boutique, ville..."
                  className="pl-9 h-9"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
              </div>
              <Select value={statusFilter} onValueChange={(val: any) => setStatusFilter(val)}>
                <SelectTrigger className="w-[140px] h-9">
                  <SelectValue placeholder="Statut" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les statuts</SelectItem>
                  <SelectItem value="active">🟢 Active</SelectItem>
                  <SelectItem value="en_attente">🟡 En veille</SelectItem>
                  <SelectItem value="inactive">⚪ Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {loading ? (
            <div className="text-center py-12 text-muted-foreground">Chargement des données boutiques...</div>
          ) : rlsBlocked ? (
            <div className="text-center py-12 text-muted-foreground">
              <Store className="h-10 w-10 mx-auto mb-3 opacity-30 text-amber-500" />
              <p className="font-medium text-foreground">Accès aux données boutiques restreint par la base de données</p>
              <p className="text-sm mt-1 opacity-70">
                Votre profil nécessite les autorisations de lecture sur les profils et commandes dans Supabase.<br />
                Veuillez exécuter le script SQL de mise à jour des autorisations dans votre tableau de bord Supabase.
              </p>
            </div>
          ) : filteredBoutiques.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Store className="h-12 w-12 mx-auto mb-3 opacity-30" />
              <p className="font-medium">Aucune boutique trouvée.</p>
              <p className="text-xs text-muted-foreground mt-1">
                {selectedPaysId !== 'all'
                  ? `Aucune boutique enregistrée ou active pour ${getPaysName(selectedPaysId)}. Vous pouvez basculer sur « Tous les pays ».`
                  : 'Aucun utilisateur avec le rôle boutique ou commande de type boutique pour le moment.'}
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {v('shop_name') && <TableHead>Boutique</TableHead>}
                  {v('manager') && <TableHead>Gérant / Contact</TableHead>}
                  {v('locality') && <TableHead>Localisation</TableHead>}
                  {v('pays_id') && selectedPaysId === 'all' && <TableHead>Pays</TableHead>}
                  {v('orders_count') && <TableHead className="text-right">Commandes</TableHead>}
                  {v('total_ca') && <TableHead className="text-right">Chiffre d'Affaires</TableHead>}
                  {v('stock_received') && <TableHead className="text-right">Stock Livré</TableHead>}
                  {v('subscriptions_count') && <TableHead className="text-right">Abonnements</TableHead>}
                  {v('payment_balance') && <TableHead className="text-right">Encours Restant</TableHead>}
                  {v('status') && <TableHead>Statut</TableHead>}
                  {v('btn_details') && <TableHead className="w-[50px]"></TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredBoutiques.map(b => (
                  <TableRow
                    key={b.id}
                    className={v('btn_details') ? "cursor-pointer hover:bg-muted/50 transition-colors" : ""}
                    onClick={() => { if (v('btn_details')) setSelectedBoutique(b); }}
                  >
                    {v('shop_name') && (
                      <TableCell className="font-semibold text-foreground">
                        <div className="flex items-center gap-2">
                          <Store className="h-4 w-4 text-primary shrink-0" />
                          <span>{b.name}</span>
                        </div>
                      </TableCell>
                    )}
                    {v('manager') && (
                      <TableCell className="text-sm">
                        <p>{b.manager_name}</p>
                        {b.phone && <p className="text-xs text-muted-foreground">{b.phone}</p>}
                      </TableCell>
                    )}
                    {v('locality') && (
                      <TableCell className="text-sm text-muted-foreground">
                        <div className="flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-muted-foreground shrink-0" />
                          <span>{[b.locality_region, b.locality_name || b.locality_prefecture].filter(Boolean).join(' › ') || '—'}</span>
                        </div>
                      </TableCell>
                    )}
                    {v('pays_id') && selectedPaysId === 'all' && (
                      <TableCell>
                        <Badge variant="outline">{getPaysName(b.pays_id)}</Badge>
                      </TableCell>
                    )}
                    {v('orders_count') && (
                      <TableCell className="text-right font-medium">
                        <span>{b.total_orders}</span>
                        <span className="text-xs text-muted-foreground ml-1">({b.delivered_orders} livrées)</span>
                      </TableCell>
                    )}
                    {v('total_ca') && (
                      <TableCell className="text-right font-bold text-foreground">
                        {formatCFA(b.total_revenue)}
                      </TableCell>
                    )}
                    {v('stock_received') && (
                      <TableCell className="text-right text-xs">
                        <span className="font-semibold text-blue-600">{b.cartons_decodeurs} cart.</span>
                        {b.kits_paraboles > 0 && <span className="text-muted-foreground ml-1">/ {b.kits_paraboles} kits</span>}
                      </TableCell>
                    )}
                    {v('subscriptions_count') && (
                      <TableCell className="text-right font-semibold text-purple-600">
                        {b.subscriptions_count}
                      </TableCell>
                    )}
                    {v('payment_balance') && (
                      <TableCell className="text-right font-semibold">
                        {b.pending_revenue > 0 ? (
                          <span className="text-amber-600">{formatCFA(b.pending_revenue)}</span>
                        ) : (
                          <span className="text-emerald-600 text-xs">À jour</span>
                        )}
                      </TableCell>
                    )}
                    {v('status') && (
                      <TableCell>
                        {b.status === 'active' ? (
                          <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-200">Active</Badge>
                        ) : b.status === 'en_attente' ? (
                          <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-200">En veille</Badge>
                        ) : (
                          <Badge variant="outline" className="text-muted-foreground">Inactive</Badge>
                        )}
                      </TableCell>
                    )}
                    {v('btn_details') && (
                      <TableCell>
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Sheet open={!!selectedBoutique} onOpenChange={open => !open && setSelectedBoutique(null)}>
        <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
          {selectedBoutique && (
            <div className="space-y-6 py-2">
              <SheetHeader>
                <div className="flex items-center justify-between">
                  <Badge className={selectedBoutique.status === 'active' ? 'bg-emerald-500/10 text-emerald-600 border-emerald-200' : 'bg-muted'}>
                    {selectedBoutique.status === 'active' ? 'Boutique Active' : selectedBoutique.status === 'en_attente' ? 'En veille' : 'Inactive'}
                  </Badge>
                  <span className="text-xs text-muted-foreground">Pays : {getPaysName(selectedBoutique.pays_id)}</span>
                </div>
                <SheetTitle className="text-xl font-bold flex items-center gap-2 pt-2">
                  <Store className="h-5 w-5 text-primary" /> {selectedBoutique.name}
                </SheetTitle>
                <SheetDescription>
                  Gérant : {selectedBoutique.manager_name}
                  {selectedBoutique.phone && ` • Tél : ${selectedBoutique.phone}`}
                </SheetDescription>
              </SheetHeader>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-muted/40 p-3 rounded-lg border">
                <div>
                  <p className="text-xs text-muted-foreground">Chiffre d'Affaires</p>
                  <p className="text-sm font-bold">{formatCFA(selectedBoutique.total_revenue)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Commandes</p>
                  <p className="text-sm font-bold">{selectedBoutique.total_orders} ({selectedBoutique.delivered_orders} livrées)</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Décodeurs livrés</p>
                  <p className="text-sm font-bold text-blue-600">{selectedBoutique.cartons_decodeurs} cartons</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Abonnements</p>
                  <p className="text-sm font-bold text-purple-600">{selectedBoutique.subscriptions_count}</p>
                </div>
              </div>

              <Tabs defaultValue="orders" className="space-y-4">
                <TabsList className="grid grid-cols-3 w-full">
                  <TabsTrigger value="orders">Commandes ({selectedBoutique.orders.length})</TabsTrigger>
                  <TabsTrigger value="subscriptions">Abonnements ({selectedBoutique.subscriptions.length})</TabsTrigger>
                  <TabsTrigger value="finances">Finances & Encours</TabsTrigger>
                </TabsList>

                <TabsContent value="orders" className="space-y-3">
                  {selectedBoutique.orders.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-6">Aucune commande enregistrée pour cette boutique.</p>
                  ) : (
                    selectedBoutique.orders.map(o => (
                      <div key={o.id} className="p-3 rounded-lg border bg-card space-y-1.5 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold">{o.order_number}</span>
                          <span className="font-semibold">{formatCFA(o.total)}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>{new Date(o.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                          <div className="flex items-center gap-1.5">
                            <Badge variant="outline" className="text-[10px]">
                              {o.status === 'livree' ? 'Livrée' : o.status === 'en_livraison' ? 'En livraison' : o.status}
                            </Badge>
                            <Badge className={o.payment_status === 'paye' ? 'bg-emerald-500/10 text-emerald-600 border-emerald-200 text-[10px]' : 'bg-amber-500/10 text-amber-600 border-amber-200 text-[10px]'}>
                              {o.payment_status === 'paye' ? 'Payé' : 'En attente'}
                            </Badge>
                          </div>
                        </div>
                        {o.order_items && o.order_items.length > 0 && (
                          <p className="text-xs text-muted-foreground border-t pt-1 mt-1">
                            {o.order_items.map((it: any) => `${it.product_name} (x${it.quantity})`).join(', ')}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </TabsContent>

                <TabsContent value="subscriptions" className="space-y-3">
                  {selectedBoutique.subscriptions.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-6">Aucun abonnement TV vendu par cette boutique.</p>
                  ) : (
                    selectedBoutique.subscriptions.map(s => (
                      <div key={s.id} className="p-3 rounded-lg border bg-card space-y-1 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{s.client_name || 'Client'}</span>
                          <span className="font-bold text-purple-600">{formatCFA(s.montant || 0)}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>Formule : <strong>{s.formule}</strong></span>
                          <span>{new Date(s.created_at).toLocaleDateString('fr-FR')}</span>
                        </div>
                        {s.voucher_number && (
                          <p className="text-xs text-muted-foreground font-mono">Voucher : {s.voucher_number}</p>
                        )}
                      </div>
                    ))
                  )}
                </TabsContent>

                <TabsContent value="finances" className="space-y-4">
                  <div className="space-y-2 border p-3 rounded-lg bg-muted/20">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Total Commandé :</span>
                      <span className="font-semibold">{formatCFA(selectedBoutique.total_revenue)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Total Réglé :</span>
                      <span className="font-semibold text-emerald-600">{formatCFA(selectedBoutique.paid_revenue)}</span>
                    </div>
                    <Separator />
                    <div className="flex justify-between text-sm">
                      <span className="font-medium text-foreground">Encours Restant :</span>
                      <span className={`font-bold ${selectedBoutique.pending_revenue > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                        {formatCFA(selectedBoutique.pending_revenue)}
                      </span>
                    </div>
                  </div>
                </TabsContent>
              </Tabs>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default ShopsTracking;
