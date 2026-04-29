import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from '@/components/ui/dialog';
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle,
} from '@/components/ui/sheet';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  Wallet, Search, CheckCircle, Clock, XCircle, AlertTriangle, Eye, FileText, Download, CreditCard, Receipt, Banknote,
} from 'lucide-react';
import { useViewSettings } from '@/hooks/useModuleAccess';
import { exportPDF } from '@/lib/export-utils';
import { useToast } from '@/hooks/use-toast';

const formatCFA = (amount: number) => `${amount.toLocaleString()} F CFA`;

type PaymentStatus = 'en_attente' | 'valide' | 'rejete' | 'rembourse';
type PaymentMethod = 'virement' | 'cheque' | 'especes' | 'mobile_money';

interface Payment {
  id: string;
  orderId: string;
  client: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  date: string;
  validatedBy?: string;
  validatedAt?: string;
  reference?: string;
  bordereau?: string;
  notes?: string;
}

const mockPayments: Payment[] = [
  { id: 'PAY-001', orderId: 'CMD-001', client: 'Entreprise ABC', amount: 2175000, method: 'virement', status: 'valide', date: '15 Fév 2026', validatedBy: 'Marie Comptable', validatedAt: '15 Fév 2026 14:30', reference: 'VIR-2026-0215-001', bordereau: 'BRD-001' },
  { id: 'PAY-002', orderId: 'CMD-002', client: 'Boutique Centre', amount: 455000, method: 'mobile_money', status: 'valide', date: '14 Fév 2026', validatedBy: 'Marie Comptable', validatedAt: '14 Fév 2026 10:15', reference: 'MM-2026-0214-003', bordereau: 'BRD-002' },
  { id: 'PAY-003', orderId: 'CMD-003', client: 'Société XYZ', amount: 3168750, method: 'virement', status: 'en_attente', date: '14 Fév 2026', reference: 'VIR-2026-0214-007' },
  { id: 'PAY-004', orderId: 'CMD-004', client: 'Distribution Pro', amount: 390000, method: 'cheque', status: 'en_attente', date: '13 Fév 2026', reference: 'CHQ-445566', notes: 'Paiement partiel – solde restant 390 000 F CFA' },
  { id: 'PAY-005', orderId: 'CMD-005', client: 'Boutique Nord', amount: 390000, method: 'especes', status: 'valide', date: '12 Fév 2026', validatedBy: 'Marie Comptable', validatedAt: '12 Fév 2026 16:00', bordereau: 'BRD-003' },
  { id: 'PAY-006', orderId: 'CMD-006', client: 'Commerce 123', amount: 812500, method: 'virement', status: 'rembourse', date: '11 Fév 2026', validatedBy: 'Marie Comptable', validatedAt: '12 Fév 2026 09:00', reference: 'VIR-2026-0211-002', notes: 'Remboursé suite à annulation commande' },
  { id: 'PAY-007', orderId: 'CMD-007', client: 'Retail Plus', amount: 828750, method: 'cheque', status: 'rejete', date: '10 Fév 2026', reference: 'CHQ-112233', notes: 'Chèque sans provision' },
  { id: 'PAY-008', orderId: 'CMD-003', client: 'Société XYZ', amount: 1300000, method: 'mobile_money', status: 'en_attente', date: '15 Fév 2026', reference: 'MM-2026-0215-009', notes: 'Acompte sur commande CMD-003' },
];

const statusConfig: Record<PaymentStatus, { label: string; icon: React.ElementType; className: string }> = {
  en_attente: { label: 'En attente', icon: Clock, className: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400' },
  valide: { label: 'Validé', icon: CheckCircle, className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400' },
  rejete: { label: 'Rejeté', icon: XCircle, className: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400' },
  rembourse: { label: 'Remboursé', icon: AlertTriangle, className: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-400' },
};

const methodConfig: Record<PaymentMethod, { label: string; icon: React.ElementType }> = {
  virement: { label: 'Virement', icon: Banknote },
  cheque: { label: 'Chèque', icon: Receipt },
  especes: { label: 'Espèces', icon: Wallet },
  mobile_money: { label: 'Mobile Money', icon: CreditCard },
};

interface Bordereau {
  id: string;
  date: string;
  payments: string[];
  total: number;
  status: 'brouillon' | 'valide';
  createdBy: string;
}

const mockBordereaux: Bordereau[] = [
  { id: 'BRD-001', date: '15 Fév 2026', payments: ['PAY-001'], total: 2175000, status: 'valide', createdBy: 'Marie Comptable' },
  { id: 'BRD-002', date: '14 Fév 2026', payments: ['PAY-002'], total: 455000, status: 'valide', createdBy: 'Marie Comptable' },
  { id: 'BRD-003', date: '12 Fév 2026', payments: ['PAY-005'], total: 390000, status: 'valide', createdBy: 'Marie Comptable' },
];

const Payments = () => {
  const { isColumnVisible: v } = useViewSettings('payments');
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);
  const [validateDialog, setValidateDialog] = useState<Payment | null>(null);

  const handleDownloadBordereau = (brd: Bordereau) => {
    const brdPayments = mockPayments.filter(p => brd.payments.includes(p.id));
    const columns = [
      { header: 'N° Paiement', key: 'id' },
      { header: 'Commande', key: 'orderId' },
      { header: 'Client', key: 'client' },
      { header: 'Méthode', key: 'methodLabel' },
      { header: 'Montant', key: 'amountLabel' },
      { header: 'Date', key: 'date' },
      { header: 'Référence', key: 'reference' },
    ];
    const data = brdPayments.map(p => ({
      ...p,
      methodLabel: methodConfig[p.method].label,
      amountLabel: `${p.amount.toLocaleString()} F CFA`,
    }));
    exportPDF(
      `Bordereau ${brd.id}`,
      `Date: ${brd.date} — Créé par: ${brd.createdBy}`,
      data,
      columns,
      `bordereau-${brd.id}`,
      { totals: { 'Total bordereau': `${brd.total.toLocaleString()} F CFA` } }
    );
    toast({ title: 'Bordereau téléchargé', description: `${brd.id} exporté en PDF` });
  };

  const handleDownloadPaymentBordereau = (payment: Payment) => {
    if (!payment.bordereau) return;
    const brd = mockBordereaux.find(b => b.id === payment.bordereau);
    if (brd) handleDownloadBordereau(brd);
  };

  const filteredPayments = mockPayments.filter(p => {
    const matchSearch = p.id.toLowerCase().includes(search.toLowerCase()) || p.client.toLowerCase().includes(search.toLowerCase()) || p.orderId.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'all' || p.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const stats = {
    total: mockPayments.reduce((s, p) => s + p.amount, 0),
    valides: mockPayments.filter(p => p.status === 'valide').reduce((s, p) => s + p.amount, 0),
    enAttente: mockPayments.filter(p => p.status === 'en_attente').reduce((s, p) => s + p.amount, 0),
    rejetes: mockPayments.filter(p => p.status === 'rejete').length,
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Gestion des Paiements</h1>
        <p className="text-muted-foreground">Validation comptable, suivi et bordereaux</p>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-4">
        {v('kpi_total_paiements') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-blue-500/10"><Wallet className="h-5 w-5 text-blue-500" /></div>
          <div><p className="text-2xl font-bold">{formatCFA(stats.total)}</p><p className="text-sm text-muted-foreground">Total paiements</p></div>
        </CardContent></Card>}
        {v('kpi_valides') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-emerald-500/10"><CheckCircle className="h-5 w-5 text-emerald-500" /></div>
          <div><p className="text-2xl font-bold">{formatCFA(stats.valides)}</p><p className="text-sm text-muted-foreground">Validés</p></div>
        </CardContent></Card>}
        {v('kpi_en_attente') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-amber-500/10"><Clock className="h-5 w-5 text-amber-500" /></div>
          <div><p className="text-2xl font-bold">{formatCFA(stats.enAttente)}</p><p className="text-sm text-muted-foreground">En attente</p></div>
        </CardContent></Card>}
        {v('kpi_rejetes') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-red-500/10"><XCircle className="h-5 w-5 text-red-500" /></div>
          <div><p className="text-2xl font-bold">{stats.rejetes}</p><p className="text-sm text-muted-foreground">Rejetés</p></div>
        </CardContent></Card>}
      </div>

      {/* Tabs */}
      <Tabs defaultValue="payments" className="space-y-4">
        <TabsList>
          <TabsTrigger value="payments">Paiements</TabsTrigger>
          <TabsTrigger value="bordereaux">Bordereaux</TabsTrigger>
        </TabsList>

        <TabsContent value="payments" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col md:flex-row md:items-center gap-4">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input placeholder="Rechercher un paiement..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[200px]"><SelectValue placeholder="Statut" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tous les statuts</SelectItem>
                    {Object.entries(statusConfig).map(([key, val]) => (
                      <SelectItem key={key} value={key}>{val.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    {v('numero') && <TableHead>N° Paiement</TableHead>}
                    {v('commande') && <TableHead>Commande</TableHead>}
                    {v('client') && <TableHead>Client</TableHead>}
                    {v('methode') && <TableHead>Méthode</TableHead>}
                    {v('statut') && <TableHead>Statut</TableHead>}
                    {v('montant') && <TableHead className="text-right">Montant</TableHead>}
                    {v('date') && <TableHead>Date</TableHead>}
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPayments.map(payment => {
                    const sc = statusConfig[payment.status];
                    const mc = methodConfig[payment.method];
                    return (
                      <TableRow key={payment.id} className="cursor-pointer" onClick={() => setSelectedPayment(payment)}>
                        {v('numero') && <TableCell className="font-mono font-medium">{payment.id}</TableCell>}
                        {v('commande') && <TableCell className="font-mono text-muted-foreground">{payment.orderId}</TableCell>}
                        {v('client') && <TableCell className="font-medium">{payment.client}</TableCell>}
                        {v('methode') && <TableCell>
                          <span className="inline-flex items-center gap-1.5 text-sm">
                            <mc.icon className="h-3.5 w-3.5 text-muted-foreground" />{mc.label}
                          </span>
                        </TableCell>}
                        {v('statut') && <TableCell>
                          <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${sc.className}`}>
                            <sc.icon className="h-3 w-3" />{sc.label}
                          </span>
                        </TableCell>}
                        {v('montant') && <TableCell className="text-right font-semibold">{formatCFA(payment.amount)}</TableCell>}
                        {v('date') && <TableCell className="text-muted-foreground text-sm">{payment.date}</TableCell>}
                        <TableCell>
                          <div className="flex items-center gap-1">
                            {payment.status === 'en_attente' && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                                onClick={(e) => { e.stopPropagation(); setValidateDialog(payment); }}
                              >
                                <CheckCircle className="h-4 w-4" />
                              </Button>
                            )}
                            <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); setSelectedPayment(payment); }}>
                              <Eye className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="bordereaux" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                Bordereaux de versement
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>N° Bordereau</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Paiements inclus</TableHead>
                    <TableHead className="text-right">Montant total</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead>Créé par</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mockBordereaux.map(brd => (
                    <TableRow key={brd.id}>
                      <TableCell className="font-mono font-medium">{brd.id}</TableCell>
                      <TableCell className="text-sm">{brd.date}</TableCell>
                      <TableCell>
                        <div className="flex gap-1 flex-wrap">
                          {brd.payments.map(p => (
                            <Badge key={p} variant="outline" className="text-xs">{p}</Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-semibold">{formatCFA(brd.total)}</TableCell>
                      <TableCell>
                        <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${brd.status === 'valide' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400' : 'bg-muted text-muted-foreground'}`}>
                          {brd.status === 'valide' ? <CheckCircle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                          {brd.status === 'valide' ? 'Validé' : 'Brouillon'}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{brd.createdBy}</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" onClick={() => handleDownloadBordereau(brd)}><Download className="h-4 w-4" /></Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Validate Dialog */}
      <Dialog open={!!validateDialog} onOpenChange={() => setValidateDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Valider le paiement</DialogTitle>
            <DialogDescription>
              Confirmez la validation comptable du paiement {validateDialog?.id} de {validateDialog ? formatCFA(validateDialog.amount) : ''} ({validateDialog?.client}).
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <Label>Référence de validation</Label>
              <Input placeholder="Référence comptable..." />
            </div>
            <div className="space-y-2">
              <Label>Notes de validation</Label>
              <Textarea placeholder="Observations comptables..." />
            </div>
            <div className="space-y-2">
              <Label>Attacher à un bordereau</Label>
              <Select>
                <SelectTrigger><SelectValue placeholder="Sélectionner ou créer" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="new">+ Nouveau bordereau</SelectItem>
                  {mockBordereaux.filter(b => b.status === 'brouillon').map(b => (
                    <SelectItem key={b.id} value={b.id}>{b.id}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setValidateDialog(null)}>Annuler</Button>
            <Button className="gradient-primary" onClick={() => setValidateDialog(null)}>
              <CheckCircle className="mr-2 h-4 w-4" /> Valider le paiement
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Payment Detail Sheet */}
      <Sheet open={!!selectedPayment} onOpenChange={() => setSelectedPayment(null)}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          {selectedPayment && (() => {
            const sc = statusConfig[selectedPayment.status];
            const mc = methodConfig[selectedPayment.method];
            return (
              <>
                <SheetHeader>
                  <SheetTitle className="flex items-center gap-2">
                    <Wallet className="h-5 w-5 text-primary" />
                    Paiement {selectedPayment.id}
                  </SheetTitle>
                  <SheetDescription>Détails du paiement et validation comptable</SheetDescription>
                </SheetHeader>
                <div className="mt-6 space-y-6">
                  <div className="grid grid-cols-2 gap-4">
                    <div><p className="text-sm text-muted-foreground">Commande</p><p className="font-mono font-medium">{selectedPayment.orderId}</p></div>
                    <div><p className="text-sm text-muted-foreground">Client</p><p className="font-medium">{selectedPayment.client}</p></div>
                    <div><p className="text-sm text-muted-foreground">Date</p><p className="font-medium">{selectedPayment.date}</p></div>
                    <div><p className="text-sm text-muted-foreground">Méthode</p><p className="font-medium flex items-center gap-1.5"><mc.icon className="h-4 w-4" />{mc.label}</p></div>
                  </div>
                  <Separator />
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">Montant</p>
                      <p className="text-2xl font-bold">{formatCFA(selectedPayment.amount)}</p>
                    </div>
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium ${sc.className}`}>
                      <sc.icon className="h-4 w-4" />{sc.label}
                    </span>
                  </div>
                  {selectedPayment.reference && (
                    <>
                      <Separator />
                      <div><p className="text-sm text-muted-foreground">Référence</p><p className="font-mono text-sm">{selectedPayment.reference}</p></div>
                    </>
                  )}
                  {selectedPayment.validatedBy && (
                    <>
                      <Separator />
                      <div className="grid grid-cols-2 gap-4">
                        <div><p className="text-sm text-muted-foreground">Validé par</p><p className="font-medium">{selectedPayment.validatedBy}</p></div>
                        <div><p className="text-sm text-muted-foreground">Date validation</p><p className="text-sm">{selectedPayment.validatedAt}</p></div>
                      </div>
                    </>
                  )}
                  {selectedPayment.bordereau && (
                    <>
                      <Separator />
                      <div className="flex items-center justify-between">
                        <div><p className="text-sm text-muted-foreground">Bordereau</p><p className="font-mono font-medium">{selectedPayment.bordereau}</p></div>
                        <Button variant="outline" size="sm" onClick={() => handleDownloadPaymentBordereau(selectedPayment)}><Download className="mr-2 h-3.5 w-3.5" />Télécharger</Button>
                      </div>
                    </>
                  )}
                  {selectedPayment.notes && (
                    <>
                      <Separator />
                      <div><p className="text-sm font-medium mb-1">Notes</p><p className="text-sm text-muted-foreground">{selectedPayment.notes}</p></div>
                    </>
                  )}
                  {selectedPayment.status === 'en_attente' && (
                    <>
                      <Separator />
                      <div className="flex gap-2">
                        <Button className="flex-1 gradient-primary" onClick={() => { setSelectedPayment(null); setValidateDialog(selectedPayment); }}>
                          <CheckCircle className="mr-2 h-4 w-4" /> Valider
                        </Button>
                        <Button variant="outline" className="flex-1 text-destructive border-destructive/30 hover:bg-destructive/10">
                          <XCircle className="mr-2 h-4 w-4" /> Rejeter
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              </>
            );
          })()}
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default Payments;
