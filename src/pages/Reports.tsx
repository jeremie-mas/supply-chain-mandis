import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { PAYS_LIST } from '@/types/auth';
import { isGlobalRole } from '@/lib/roles';
import { useViewSettings } from '@/hooks/useModuleAccess';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  BarChart3, Download, FileText, Package, Wallet, ShoppingCart, Globe,
} from 'lucide-react';
import { exportCSV, exportPDF, formatCFA } from '@/lib/export-utils';

type ReportOrder = { id: string; client: string; statut: string; montant: number; date: string; paiement: string; paysId: string };
type ReportPayment = { id: string; orderId: string; client: string; amount: number; method: string; status: string; date: string; paysId: string };
type ReportStock = { reference: string; produit: string; categorie: string; quantite: number; seuil: number; entrepot: string; paysId: string };

const labelStatus = (value: string | null) => (value || 'en_attente').replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
const labelPayment = (value: string | null) => value === 'paye' ? 'Payé' : value === 'refuse' ? 'Refusé' : value === 'rembourse' ? 'Remboursé' : 'En attente';

const Reports = () => {
  const { selectedPaysId, user } = useAuth();
  const { isColumnVisible: v } = useViewSettings('reports');
  // Pour les rôles non-globaux avec un pays assigné, initialiser le filtre sur leur pays
  const initialPays = (!isGlobalRole(user?.role) && user?.paysId) ? user.paysId : selectedPaysId;
  const [paysFilter, setPaysFilter] = useState(initialPays);
  const [orders, setOrders] = useState<ReportOrder[]>([]);
  const [payments, setPayments] = useState<ReportPayment[]>([]);
  const [stock, setStock] = useState<ReportStock[]>([]);

  useEffect(() => {
    const loadReports = async () => {
      let ordersQuery = supabase.from('orders').select('id, order_number, client, total, status, payment_status, payment_method, payment_submitted_at, created_at, pays_id').order('created_at', { ascending: false });
      let stockQuery = supabase.from('stock').select('quantite, seuil_min, entrepot, pays_id, products(reference, name, category)');
      // Filtrer automatiquement par pays si l'utilisateur est un rôle pays et n'a pas accès global
      if (!isGlobalRole(user?.role) && user?.paysId) {
        ordersQuery = ordersQuery.eq('pays_id', user.paysId);
        stockQuery = stockQuery.eq('pays_id', user.paysId);
      }
      const [ordersResult, stockResult] = await Promise.all([ordersQuery, stockQuery]);
      const reportOrders = (ordersResult.data || []).map(o => ({
        id: o.order_number,
        client: o.client,
        statut: labelStatus(o.status),
        montant: o.total,
        date: new Date(o.created_at).toLocaleDateString('fr-FR'),
        paiement: labelPayment(o.payment_status),
        paysId: o.pays_id,
      }));
      setOrders(reportOrders);
      setPayments((ordersResult.data || [])
        .filter(o => o.payment_method || o.payment_status === 'paye' || o.payment_status === 'en_attente_validation' || o.payment_status === 'refuse' || o.payment_status === 'rembourse')
        .map(o => ({
          id: `PAY-${o.order_number}`,
          orderId: o.order_number,
          client: o.client,
          amount: o.total,
          method: o.payment_method === 'mobile_money' ? 'Mobile Money' : o.payment_method === 'bordereau' ? 'Bordereau' : 'Non renseignée',
          status: labelPayment(o.payment_status),
          date: new Date(o.payment_submitted_at || o.created_at).toLocaleDateString('fr-FR'),
          paysId: o.pays_id,
        })));
      setStock((stockResult.data || []).map(row => {
        const product = row.products as { reference: string; name: string; category: string } | null;
        return {
          reference: product?.reference || '—', produit: product?.name || 'Produit supprimé', categorie: product?.category || '—',
          quantite: row.quantite, seuil: row.seuil_min, entrepot: row.entrepot, paysId: row.pays_id,
        };
      }));
    };
    loadReports();
  }, [user?.role, user?.paysId]);

  const filterByPays = <T extends { paysId: string }>(data: T[]) =>
    paysFilter === 'all' ? data : data.filter(d => d.paysId === paysFilter);

  const filteredPayments = filterByPays(payments);
  const filteredStock = filterByPays(stock);
  const filteredOrders = filterByPays(orders);
  const countryConsolidated = useMemo(() => PAYS_LIST.map(pays => {
    const countryOrders = orders.filter(o => o.paysId === pays.id);
    const countryPayments = payments.filter(p => p.paysId === pays.id);
    const countryStock = stock.filter(s => s.paysId === pays.id);
    const ca = countryOrders.filter(o => o.statut !== 'Annulée').reduce((sum, o) => sum + o.montant, 0);
    return {
      pays: pays.nom, code: pays.code, commandes: countryOrders.length, ca, caFormatted: formatCFA(ca),
      paiementsValides: countryPayments.filter(p => p.status === 'Payé').length,
      paiementsEnAttente: countryPayments.filter(p => p.status === 'En attente').length,
      produits: countryStock.length, alertesStock: countryStock.filter(s => s.quantite < s.seuil).length,
    };
  }), [orders, payments, stock]);

  const paysLabel = paysFilter === 'all' ? 'Tous les pays' : PAYS_LIST.find(p => p.id === paysFilter)?.nom || '';

  // Export handlers
  const handleExportPayments = (format: 'pdf' | 'csv') => {
    const cols = [
      { header: 'N° Paiement', key: 'id' },
      { header: 'Commande', key: 'orderId' },
      { header: 'Client', key: 'client' },
      { header: 'Montant', key: 'montantFormatted' },
      { header: 'Méthode', key: 'method' },
      { header: 'Statut', key: 'status' },
      { header: 'Date', key: 'date' },
    ];
    const data = filteredPayments.map(p => ({ ...p, montantFormatted: formatCFA(p.amount) }));
    const total = filteredPayments.reduce((s, p) => s + p.amount, 0);

    if (format === 'csv') {
      exportCSV(data, cols, `bordereaux-paiements-${paysFilter}`);
    } else {
      exportPDF('Bordereaux de Paiement', paysLabel, data, cols, `bordereaux-paiements-${paysFilter}`, {
        totals: { 'Total paiements': formatCFA(total) },
      });
    }
  };

  const handleExportStock = (format: 'pdf' | 'csv') => {
    const cols = [
      { header: 'Référence', key: 'reference' },
      { header: 'Produit', key: 'produit' },
      { header: 'Catégorie', key: 'categorie' },
      { header: 'Quantité', key: 'quantite' },
      { header: 'Seuil min.', key: 'seuil' },
      { header: 'Statut', key: 'statut' },
      { header: 'Entrepôt', key: 'entrepot' },
    ];
    const data = filteredStock.map(s => ({
      ...s,
      statut: s.quantite < s.seuil ? '⚠ Stock bas' : 'En stock',
    }));
    if (format === 'csv') {
      exportCSV(data, cols, `etat-stock-${paysFilter}`);
    } else {
      exportPDF('État des Stocks', paysLabel, data, cols, `etat-stock-${paysFilter}`, {
        totals: {
          'Total produits': String(filteredStock.length),
          'Alertes stock bas': String(filteredStock.filter(s => s.quantite < s.seuil).length),
        },
      });
    }
  };

  const handleExportConsolidated = (format: 'pdf' | 'csv') => {
    const cols = [
      { header: 'Pays', key: 'pays' },
      { header: 'Code', key: 'code' },
      { header: 'Commandes', key: 'commandes' },
      { header: 'Chiffre d\'affaires', key: 'caFormatted' },
      { header: 'Paiements validés', key: 'paiementsValides' },
      { header: 'Paiements en attente', key: 'paiementsEnAttente' },
      { header: 'Produits', key: 'produits' },
      { header: 'Alertes stock', key: 'alertesStock' },
    ];
    if (format === 'csv') {
      exportCSV(countryConsolidated, cols, 'rapport-consolide-pays');
    } else {
      exportPDF('Rapport Consolidé par Pays', 'Tous les pays', countryConsolidated, cols, 'rapport-consolide-pays', {
        totals: {
          'Total commandes': String(countryConsolidated.reduce((s, c) => s + c.commandes, 0)),
          'CA global': formatCFA(countryConsolidated.reduce((s, c) => s + c.ca, 0)),
        },
      });
    }
  };

  const handleExportOrders = (format: 'pdf' | 'csv') => {
    const cols = [
      { header: 'N° Commande', key: 'id' },
      { header: 'Client', key: 'client' },
      { header: 'Statut', key: 'statut' },
      { header: 'Montant', key: 'montantFormatted' },
      { header: 'Paiement', key: 'paiement' },
      { header: 'Date', key: 'date' },
    ];
    const data = filteredOrders.map(o => ({ ...o, montantFormatted: formatCFA(o.montant) }));
    const total = filteredOrders.filter(o => o.statut !== 'Annulée').reduce((s, o) => s + o.montant, 0);
    if (format === 'csv') {
      exportCSV(data, cols, `rapport-commandes-${paysFilter}`);
    } else {
      exportPDF('Rapport des Commandes', paysLabel, data, cols, `rapport-commandes-${paysFilter}`, {
        totals: { 'CA total (hors annulées)': formatCFA(total) },
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Rapports & Exports</h1>
          <p className="text-muted-foreground">Bordereaux de paiement, états de stock et rapports consolidés</p>
        </div>
        <Select value={paysFilter} onValueChange={setPaysFilter}>
          <SelectTrigger className="w-[220px]">
            <Globe className="mr-2 h-4 w-4" />
            <SelectValue placeholder="Filtrer par pays" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous les pays</SelectItem>
            {PAYS_LIST.map(p => (
              <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-blue-500/10"><Wallet className="h-5 w-5 text-blue-500" /></div>
          <div><p className="text-2xl font-bold">{filteredPayments.length}</p><p className="text-sm text-muted-foreground">Paiements</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-emerald-500/10"><ShoppingCart className="h-5 w-5 text-emerald-500" /></div>
          <div><p className="text-2xl font-bold">{filteredOrders.length}</p><p className="text-sm text-muted-foreground">Commandes</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-amber-500/10"><Package className="h-5 w-5 text-amber-500" /></div>
          <div><p className="text-2xl font-bold">{filteredStock.length}</p><p className="text-sm text-muted-foreground">Produits en stock</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-purple-500/10"><BarChart3 className="h-5 w-5 text-purple-500" /></div>
          <div><p className="text-2xl font-bold">{formatCFA(filteredOrders.filter(o => o.statut !== 'Annulée').reduce((s, o) => s + o.montant, 0))}</p><p className="text-sm text-muted-foreground">CA total</p></div>
        </CardContent></Card>
      </div>

      <Tabs defaultValue="payments" className="space-y-4">
        <TabsList>
          {v('tab_paiements') && <TabsTrigger value="payments"><Wallet className="mr-1.5 h-4 w-4" />Bordereaux</TabsTrigger>}
          {v('tab_stocks') && <TabsTrigger value="stock"><Package className="mr-1.5 h-4 w-4" />Stocks</TabsTrigger>}
          {v('tab_commandes') && <TabsTrigger value="orders"><ShoppingCart className="mr-1.5 h-4 w-4" />Commandes</TabsTrigger>}
          {v('tab_consolidation') && <TabsTrigger value="consolidated"><Globe className="mr-1.5 h-4 w-4" />Consolidé</TabsTrigger>}
        </TabsList>

        {/* ─── Bordereaux Paiements ─── */}
        <TabsContent value="payments">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5 text-primary" />Bordereaux de Paiement</CardTitle>
                <CardDescription>Liste des paiements — {paysLabel}</CardDescription>
              </div>
              <div className="flex gap-2">
                {v('btn_export_csv') && (
                  <Button variant="outline" size="sm" onClick={() => handleExportPayments('csv')}><Download className="mr-1.5 h-4 w-4" />CSV</Button>
                )}
                {v('btn_export_pdf') && (
                  <Button size="sm" onClick={() => handleExportPayments('pdf')}><Download className="mr-1.5 h-4 w-4" />PDF</Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow>
                  <TableHead>N° Paiement</TableHead><TableHead>Commande</TableHead><TableHead>Client</TableHead>
                  <TableHead>Méthode</TableHead><TableHead>Statut</TableHead><TableHead className="text-right">Montant</TableHead><TableHead>Date</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {filteredPayments.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                        Aucun paiement enregistré pour {paysLabel}.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredPayments.map(p => (
                      <TableRow key={p.id}>
                        <TableCell className="font-mono">{p.id}</TableCell>
                        <TableCell className="font-mono text-muted-foreground">{p.orderId}</TableCell>
                        <TableCell className="font-medium">{p.client}</TableCell>
                        <TableCell>{p.method}</TableCell>
                        <TableCell><Badge variant={p.status === 'Validé' ? 'default' : p.status === 'En attente' ? 'secondary' : 'destructive'}>{p.status}</Badge></TableCell>
                        <TableCell className="text-right font-semibold">{formatCFA(p.amount)}</TableCell>
                        <TableCell className="text-muted-foreground">{p.date}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              </div>
              <div className="mt-4 pt-4 border-t flex justify-end">
                <p className="text-lg font-bold">Total : {formatCFA(filteredPayments.reduce((s, p) => s + p.amount, 0))}</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ─── État des Stocks ─── */}
        <TabsContent value="stock">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2"><Package className="h-5 w-5 text-primary" />État des Stocks</CardTitle>
                <CardDescription>Inventaire et alertes — {paysLabel}</CardDescription>
              </div>
              <div className="flex gap-2">
                {v('btn_export_csv') && <Button variant="outline" size="sm" onClick={() => handleExportStock('csv')}><Download className="mr-1.5 h-4 w-4" />CSV</Button>}
                {v('btn_export_pdf') && <Button size="sm" onClick={() => handleExportStock('pdf')}><Download className="mr-1.5 h-4 w-4" />PDF</Button>}
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Référence</TableHead><TableHead>Produit</TableHead><TableHead>Catégorie</TableHead>
                  <TableHead className="text-right">Quantité</TableHead><TableHead className="text-right">Seuil</TableHead>
                  <TableHead>Statut</TableHead><TableHead>Entrepôt</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {filteredStock.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                        Aucune ligne de stock pour {paysLabel}.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredStock.map(s => (
                      <TableRow key={s.reference}>
                        <TableCell className="font-mono">{s.reference}</TableCell>
                        <TableCell className="font-medium">{s.produit}</TableCell>
                        <TableCell>{s.categorie}</TableCell>
                        <TableCell className="text-right font-semibold">{s.quantite}</TableCell>
                        <TableCell className="text-right text-muted-foreground">{s.seuil}</TableCell>
                        <TableCell>
                          <Badge variant={s.quantite < s.seuil ? 'destructive' : 'default'}>
                            {s.quantite < s.seuil ? '⚠ Stock bas' : 'En stock'}
                          </Badge>
                        </TableCell>
                        <TableCell>{s.entrepot}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ─── Commandes ─── */}
        <TabsContent value="orders">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2"><ShoppingCart className="h-5 w-5 text-primary" />Rapport des Commandes</CardTitle>
                <CardDescription>Suivi des commandes — {paysLabel}</CardDescription>
              </div>
              <div className="flex gap-2">
                {v('btn_export_csv') && <Button variant="outline" size="sm" onClick={() => handleExportOrders('csv')}><Download className="mr-1.5 h-4 w-4" />CSV</Button>}
                {v('btn_export_pdf') && <Button size="sm" onClick={() => handleExportOrders('pdf')}><Download className="mr-1.5 h-4 w-4" />PDF</Button>}
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow>
                  <TableHead>N° Commande</TableHead><TableHead>Client</TableHead><TableHead>Statut</TableHead>
                  <TableHead>Paiement</TableHead><TableHead className="text-right">Montant</TableHead><TableHead>Date</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {filteredOrders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                        Aucune commande enregistrée pour {paysLabel}.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredOrders.map(o => (
                      <TableRow key={o.id}>
                        <TableCell className="font-mono">{o.id}</TableCell>
                        <TableCell className="font-medium">{o.client}</TableCell>
                        <TableCell><Badge variant="outline">{o.statut}</Badge></TableCell>
                        <TableCell><Badge variant={o.paiement === 'Payé' ? 'default' : 'secondary'}>{o.paiement}</Badge></TableCell>
                        <TableCell className="text-right font-semibold">{formatCFA(o.montant)}</TableCell>
                        <TableCell className="text-muted-foreground">{o.date}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              </div>
              <div className="mt-4 pt-4 border-t flex justify-end">
                <p className="text-lg font-bold">CA total : {formatCFA(filteredOrders.filter(o => o.statut !== 'Annulée').reduce((s, o) => s + o.montant, 0))}</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ─── Consolidé par pays ─── */}
        <TabsContent value="consolidated">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2"><Globe className="h-5 w-5 text-primary" />Rapport Consolidé par Pays</CardTitle>
                <CardDescription>Vue d'ensemble multi-pays</CardDescription>
              </div>
              <div className="flex gap-2">
                {v('btn_export_csv') && <Button variant="outline" size="sm" onClick={() => handleExportConsolidated('csv')}><Download className="mr-1.5 h-4 w-4" />CSV</Button>}
                {v('btn_export_pdf') && <Button size="sm" onClick={() => handleExportConsolidated('pdf')}><Download className="mr-1.5 h-4 w-4" />PDF</Button>}
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Pays</TableHead><TableHead>Code</TableHead><TableHead className="text-right">Commandes</TableHead>
                  <TableHead className="text-right">CA</TableHead><TableHead className="text-right">Paiem. validés</TableHead>
                  <TableHead className="text-right">Paiem. en attente</TableHead><TableHead className="text-right">Produits</TableHead>
                  <TableHead className="text-right">Alertes stock</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {countryConsolidated.map(c => (
                    <TableRow key={c.code}>
                      <TableCell className="font-medium">{c.pays}</TableCell>
                      <TableCell><Badge variant="outline">{c.code}</Badge></TableCell>
                      <TableCell className="text-right font-semibold">{c.commandes}</TableCell>
                      <TableCell className="text-right font-semibold">{c.caFormatted}</TableCell>
                      <TableCell className="text-right">{c.paiementsValides}</TableCell>
                      <TableCell className="text-right">{c.paiementsEnAttente}</TableCell>
                      <TableCell className="text-right">{c.produits}</TableCell>
                      <TableCell className="text-right">
                        {c.alertesStock > 0 ? <Badge variant="destructive">{c.alertesStock}</Badge> : '0'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              </div>
              <div className="mt-4 pt-4 border-t flex justify-between">
                <p className="font-bold">Total : {countryConsolidated.reduce((s, c) => s + c.commandes, 0)} commandes</p>
                <p className="text-lg font-bold">CA global : {formatCFA(countryConsolidated.reduce((s, c) => s + c.ca, 0))}</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Reports;
