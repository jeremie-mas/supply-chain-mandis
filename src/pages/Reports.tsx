import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { PAYS_LIST } from '@/types/auth';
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

// ─── Mock data (same sources as other pages) ───

const mockPayments = [
  { id: 'PAY-001', orderId: 'CMD-001', client: 'Entreprise ABC', amount: 2175000, method: 'Virement', status: 'Validé', date: '15 Fév 2026', paysId: 'ci' },
  { id: 'PAY-002', orderId: 'CMD-002', client: 'Boutique Centre', amount: 455000, method: 'Mobile Money', status: 'Validé', date: '14 Fév 2026', paysId: 'sn' },
  { id: 'PAY-003', orderId: 'CMD-003', client: 'Société XYZ', amount: 3168750, method: 'Virement', status: 'En attente', date: '14 Fév 2026', paysId: 'ci' },
  { id: 'PAY-004', orderId: 'CMD-004', client: 'Distribution Pro', amount: 390000, method: 'Chèque', status: 'En attente', date: '13 Fév 2026', paysId: 'ml' },
  { id: 'PAY-005', orderId: 'CMD-005', client: 'Boutique Nord', amount: 390000, method: 'Espèces', status: 'Validé', date: '12 Fév 2026', paysId: 'bf' },
  { id: 'PAY-006', orderId: 'CMD-006', client: 'Commerce 123', amount: 812500, method: 'Virement', status: 'Remboursé', date: '11 Fév 2026', paysId: 'sn' },
  { id: 'PAY-007', orderId: 'CMD-007', client: 'Retail Plus', amount: 828750, method: 'Chèque', status: 'Rejeté', date: '10 Fév 2026', paysId: 'ci' },
];

const mockStock = [
  { reference: 'PRD-001', produit: 'Écran LCD 24"', categorie: 'Électronique', quantite: 45, seuil: 20, entrepot: 'Entrepôt A', paysId: 'ci' },
  { reference: 'PRD-002', produit: 'Clavier mécanique', categorie: 'Accessoires', quantite: 120, seuil: 30, entrepot: 'Entrepôt A', paysId: 'ci' },
  { reference: 'PRD-003', produit: 'Souris sans fil', categorie: 'Accessoires', quantite: 8, seuil: 25, entrepot: 'Entrepôt B', paysId: 'sn' },
  { reference: 'PRD-004', produit: 'Câble HDMI 2m', categorie: 'Câblage', quantite: 200, seuil: 50, entrepot: 'Entrepôt A', paysId: 'ml' },
  { reference: 'PRD-005', produit: 'Disque SSD 500Go', categorie: 'Stockage', quantite: 12, seuil: 15, entrepot: 'Entrepôt B', paysId: 'ci' },
  { reference: 'PRD-006', produit: 'Webcam HD', categorie: 'Électronique', quantite: 35, seuil: 10, entrepot: 'Entrepôt A', paysId: 'bf' },
  { reference: 'PRD-007', produit: 'Casque audio', categorie: 'Accessoires', quantite: 3, seuil: 10, entrepot: 'Entrepôt B', paysId: 'sn' },
  { reference: 'PRD-008', produit: 'Hub USB-C', categorie: 'Accessoires', quantite: 67, seuil: 20, entrepot: 'Entrepôt A', paysId: 'ci' },
];

const mockOrders = [
  { id: 'CMD-001', client: 'Entreprise ABC', statut: 'En livraison', montant: 2177500, date: '15 Fév 2026', paiement: 'Payé', paysId: 'ci' },
  { id: 'CMD-002', client: 'Boutique Centre', statut: 'Validée', montant: 455000, date: '14 Fév 2026', paiement: 'Payé', paysId: 'sn' },
  { id: 'CMD-003', client: 'Société XYZ', statut: 'En attente', montant: 3168750, date: '14 Fév 2026', paiement: 'En attente', paysId: 'ci' },
  { id: 'CMD-004', client: 'Distribution Pro', statut: 'En préparation', montant: 780000, date: '13 Fév 2026', paiement: 'Partiel', paysId: 'ml' },
  { id: 'CMD-005', client: 'Boutique Nord', statut: 'Livrée', montant: 390000, date: '12 Fév 2026', paiement: 'Payé', paysId: 'bf' },
  { id: 'CMD-006', client: 'Commerce 123', statut: 'Annulée', montant: 812500, date: '11 Fév 2026', paiement: 'En attente', paysId: 'sn' },
  { id: 'CMD-007', client: 'Retail Plus', statut: 'En attente', montant: 828750, date: '10 Fév 2026', paiement: 'En attente', paysId: 'ci' },
];

const countryConsolidated = PAYS_LIST.map(pays => {
  const orders = mockOrders.filter(o => o.paysId === pays.id);
  const payments = mockPayments.filter(p => p.paysId === pays.id);
  const stock = mockStock.filter(s => s.paysId === pays.id);
  return {
    pays: pays.nom,
    code: pays.code,
    commandes: orders.length,
    ca: orders.filter(o => o.statut !== 'Annulée').reduce((s, o) => s + o.montant, 0),
    caFormatted: formatCFA(orders.filter(o => o.statut !== 'Annulée').reduce((s, o) => s + o.montant, 0)),
    paiementsValides: payments.filter(p => p.status === 'Validé').length,
    paiementsEnAttente: payments.filter(p => p.status === 'En attente').length,
    produits: stock.length,
    alertesStock: stock.filter(s => s.quantite < s.seuil).length,
  };
});

// ─── Component ───

const Reports = () => {
  const { selectedPaysId } = useAuth();
  const [paysFilter, setPaysFilter] = useState(selectedPaysId);

  const filterByPays = <T extends { paysId: string }>(data: T[]) =>
    paysFilter === 'all' ? data : data.filter(d => d.paysId === paysFilter);

  const filteredPayments = filterByPays(mockPayments);
  const filteredStock = filterByPays(mockStock);
  const filteredOrders = filterByPays(mockOrders);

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
          <TabsTrigger value="payments"><Wallet className="mr-1.5 h-4 w-4" />Bordereaux</TabsTrigger>
          <TabsTrigger value="stock"><Package className="mr-1.5 h-4 w-4" />Stocks</TabsTrigger>
          <TabsTrigger value="orders"><ShoppingCart className="mr-1.5 h-4 w-4" />Commandes</TabsTrigger>
          <TabsTrigger value="consolidated"><Globe className="mr-1.5 h-4 w-4" />Consolidé</TabsTrigger>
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
                <Button variant="outline" size="sm" onClick={() => handleExportPayments('csv')}><Download className="mr-1.5 h-4 w-4" />CSV</Button>
                <Button size="sm" onClick={() => handleExportPayments('pdf')}><Download className="mr-1.5 h-4 w-4" />PDF</Button>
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
                  {filteredPayments.map(p => (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono">{p.id}</TableCell>
                      <TableCell className="font-mono text-muted-foreground">{p.orderId}</TableCell>
                      <TableCell className="font-medium">{p.client}</TableCell>
                      <TableCell>{p.method}</TableCell>
                      <TableCell><Badge variant={p.status === 'Validé' ? 'default' : p.status === 'En attente' ? 'secondary' : 'destructive'}>{p.status}</Badge></TableCell>
                      <TableCell className="text-right font-semibold">{formatCFA(p.amount)}</TableCell>
                      <TableCell className="text-muted-foreground">{p.date}</TableCell>
                    </TableRow>
                  ))}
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
                <Button variant="outline" size="sm" onClick={() => handleExportStock('csv')}><Download className="mr-1.5 h-4 w-4" />CSV</Button>
                <Button size="sm" onClick={() => handleExportStock('pdf')}><Download className="mr-1.5 h-4 w-4" />PDF</Button>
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
                  {filteredStock.map(s => (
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
                  ))}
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
                <Button variant="outline" size="sm" onClick={() => handleExportOrders('csv')}><Download className="mr-1.5 h-4 w-4" />CSV</Button>
                <Button size="sm" onClick={() => handleExportOrders('pdf')}><Download className="mr-1.5 h-4 w-4" />PDF</Button>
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
                  {filteredOrders.map(o => (
                    <TableRow key={o.id}>
                      <TableCell className="font-mono">{o.id}</TableCell>
                      <TableCell className="font-medium">{o.client}</TableCell>
                      <TableCell><Badge variant="outline">{o.statut}</Badge></TableCell>
                      <TableCell><Badge variant={o.paiement === 'Payé' ? 'default' : 'secondary'}>{o.paiement}</Badge></TableCell>
                      <TableCell className="text-right font-semibold">{formatCFA(o.montant)}</TableCell>
                      <TableCell className="text-muted-foreground">{o.date}</TableCell>
                    </TableRow>
                  ))}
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
                <Button variant="outline" size="sm" onClick={() => handleExportConsolidated('csv')}><Download className="mr-1.5 h-4 w-4" />CSV</Button>
                <Button size="sm" onClick={() => handleExportConsolidated('pdf')}><Download className="mr-1.5 h-4 w-4" />PDF</Button>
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
