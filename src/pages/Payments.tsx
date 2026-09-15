import { useEffect, useMemo, useState } from 'react';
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
  Wallet, Search, CheckCircle, Clock, XCircle, AlertTriangle, Eye, FileText, Download, CreditCard, Receipt, Banknote, Upload,
} from 'lucide-react';
import { useViewSettings } from '@/hooks/useModuleAccess';
import { exportPDF } from '@/lib/export-utils';

const MOBILE_MONEY_LABELS: Record<string, string> = {
  orange: 'Orange Money',
  mtn: 'MTN MoMo',
  moov: 'Moov Money',
  wave: 'Wave',
};
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { PAY_BEFORE_DELIVERY_ROLES, DELIVER_BEFORE_PAY_ROLES, CAN_DEFER_PAYMENT_ROLES } from '@/lib/orderFlow';
import { isFieldPartnerRole } from '@/lib/roles';
import { logActivity } from '@/lib/activityLogger';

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
  operator?: string;
  phone?: string;
  submittedAt?: string;
}

const fmtDate = (iso?: string | null) => {
  if (!iso) return '';
  try { return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }); }
  catch { return ''; }
};
const fmtDateTime = (iso?: string | null) => {
  if (!iso) return '';
  try { return new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  catch { return ''; }
};

const mapMethod = (m?: string | null): PaymentMethod => {
  if (m === 'virement' || m === 'cheque' || m === 'especes' || m === 'mobile_money') return m;
  return 'mobile_money';
};

const mapStatus = (s?: string | null): PaymentStatus => {
  if (s === 'paye') return 'valide';
  if (s === 'refuse' || s === 'rejete') return 'rejete';
  if (s === 'rembourse') return 'rembourse';
  return 'en_attente';
};

type OrderRow = {
  id: string;
  order_number: string;
  client: string;
  total: number;
  pays_id: string;
  status: string | null;
  payment_status: string | null;
  payment_method: string | null;
  payment_operator: string | null;
  payment_phone: string | null;
  payment_reference: string | null;
  payment_submitted_at: string | null;
  payment_validated_at: string | null;
  payment_validated_by: string | null;
  notes: string | null;
  created_at: string;
};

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

const mockBordereaux: Bordereau[] = [];

const Payments = () => {
  const { isColumnVisible: v } = useViewSettings('payments');
  const { toast } = useToast();
  const { user, selectedPaysId, canAccessAllCountries } = useAuth();
  const isSelfOrderer = isFieldPartnerRole(user?.role);
  const isPayBeforeDelivery = !!user && PAY_BEFORE_DELIVERY_ROLES.includes(user.role as any);
  const isDeliverBeforePay = !!user && DELIVER_BEFORE_PAY_ROLES.includes(user.role as any);
  const canDeferPayment = !!user && CAN_DEFER_PAYMENT_ROLES.includes(user.role as any);

  // Payment submission (for field users)
  const [payOrder, setPayOrder] = useState<OrderRow | null>(null);
  const [payTab, setPayTab] = useState<'mobile_money' | 'bordereau'>('mobile_money');
  const [payOperator, setPayOperator] = useState('orange');
  const [payPhone, setPayPhone] = useState('');
  const [payRef, setPayRef] = useState('');
  const [bordereauFile, setBordereauFile] = useState<File | null>(null);
  const [bordereauNotes, setBordereauNotes] = useState('');
  const [paySubmitting, setPaySubmitting] = useState(false);

  const MOBILE_MONEY_OPERATORS = [
    { value: 'orange', label: 'Orange Money' },
    { value: 'mtn', label: 'MTN MoMo' },
    { value: 'moov', label: 'Moov Money' },
    { value: 'wave', label: 'Wave' },
  ];

  const resetPayDialog = () => {
    setPayOrder(null);
    setPayTab('mobile_money');
    setPayPhone('');
    setPayRef('');
    setBordereauFile(null);
    setBordereauNotes('');
  };

  const handleSubmitPayment = async () => {
    if (!payOrder || !payPhone.trim() || !payRef.trim()) return;
    setPaySubmitting(true);
    const { error } = await supabase.from('orders').update({
      payment_method: 'mobile_money',
      payment_operator: payOperator,
      payment_phone: payPhone.trim(),
      payment_reference: payRef.trim(),
      payment_submitted_at: new Date().toISOString(),
      payment_status: 'en_attente_validation',
    }).eq('id', payOrder.id);
    setPaySubmitting(false);
    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }

    logActivity({
      module: 'payments',
      action: 'create',
      entity_id: payOrder.id,
      entity_label: `Soumission paiement ${payOrder.order_number}`,
      pays_id: payOrder.pays_id,
      details: { method: 'mobile_money', operator: payOperator, reference: payRef },
      user,
    });

    toast({ title: 'Paiement soumis', description: 'Le comptable a été notifié pour validation.' });
    resetPayDialog();
    loadOrders();
  };

  const handleSubmitBordereau = async () => {
    if (!payOrder || !bordereauFile) return;
    setPaySubmitting(true);
    const path = `payments/${payOrder.id}-${Date.now()}-${bordereauFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const { error: upErr } = await supabase.storage.from('documents').upload(path, bordereauFile, { upsert: false });
    if (upErr) {
      setPaySubmitting(false);
      toast({ title: 'Upload échoué', description: upErr.message, variant: 'destructive' });
      return;
    }
    const { error } = await supabase.from('orders').update({
      payment_method: 'bordereau',
      payment_reference: path,
      payment_submitted_at: new Date().toISOString(),
      payment_status: 'en_attente_validation',
      notes: bordereauNotes.trim() || null,
    } as any).eq('id', payOrder.id);
    setPaySubmitting(false);
    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }

    logActivity({
      module: 'payments',
      action: 'create',
      entity_id: payOrder.id,
      entity_label: `Soumission bordereau ${payOrder.order_number}`,
      pays_id: payOrder.pays_id,
      details: { method: 'bordereau', file: path },
      user,
    });

    toast({ title: 'Bordereau soumis', description: 'Le comptable a été notifié pour validation.' });
    resetPayDialog();
    loadOrders();
  };

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);
  const [validateDialog, setValidateDialog] = useState<Payment | null>(null);
  const [validateRef, setValidateRef] = useState('');
  const [validateNote, setValidateNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadOrders = async () => {
    setLoading(true);
    let q = supabase
      .from('orders')
      .select('id, order_number, client, total, pays_id, status, payment_status, payment_method, payment_operator, payment_phone, payment_reference, payment_submitted_at, payment_validated_at, payment_validated_by, notes, created_at')
      .order('payment_submitted_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false });
    if (!canAccessAllCountries && user?.paysId) q = q.eq('pays_id', user.paysId);
    else if (selectedPaysId && selectedPaysId !== 'all') q = q.eq('pays_id', selectedPaysId);
    if (isSelfOrderer && user) q = q.eq('created_by', user.id);
    const { data, error } = await q;
    if (error) toast({ title: 'Erreur de chargement', description: error.message, variant: 'destructive' });
    setOrders((data as OrderRow[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    loadOrders();
    const channel = supabase
      .channel('payments-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => loadOrders())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.paysId, user?.id, selectedPaysId, canAccessAllCountries, isSelfOrderer]);

  const payments: Payment[] = useMemo(() => orders
    .filter(o => o.payment_method || o.payment_status === 'paye' || o.payment_status === 'en_attente_validation' || o.payment_status === 'refuse' || o.payment_status === 'rembourse')
    .map(o => ({
      id: o.order_number,
      orderId: o.order_number,
      client: o.client,
      amount: o.total,
      method: mapMethod(o.payment_method),
      status: mapStatus(o.payment_status),
      date: fmtDate(o.payment_submitted_at || o.created_at),
      validatedBy: o.payment_validated_by || undefined,
      validatedAt: o.payment_validated_at ? fmtDateTime(o.payment_validated_at) : undefined,
      reference: o.payment_reference || undefined,
      notes: o.notes || undefined,
      operator: o.payment_operator || undefined,
      phone: o.payment_phone || undefined,
      submittedAt: o.payment_submitted_at ? fmtDateTime(o.payment_submitted_at) : undefined,
    })), [orders]);

  const openValidate = (p: Payment) => {
    setValidateDialog(p);
    setValidateRef(p.reference || '');
    setValidateNote('');
  };

  const handleValidate = async () => {
    if (!validateDialog) return;
    setSubmitting(true);
    const order = orders.find(o => o.order_number === validateDialog.id);
    if (!order) { setSubmitting(false); return; }
    const validator = user ? `${user.firstName} ${user.lastName}`.trim() || user.email : 'Comptable';
    const { error } = await supabase
      .from('orders')
      .update({
        payment_status: 'paye',
        payment_reference: validateRef || order.payment_reference,
        payment_validated_at: new Date().toISOString(),
        payment_validated_by: validator,
        notes: validateNote ? [order.notes, `Validation: ${validateNote}`].filter(Boolean).join('\n') : order.notes,
      })
      .eq('id', order.id);
    setSubmitting(false);
    if (error) {
      toast({ title: 'Validation impossible', description: error.message, variant: 'destructive' });
      return;
    }

    logActivity({
      module: 'payments',
      action: 'validate',
      entity_id: order.id,
      entity_label: `Paiement validé ${order.order_number}`,
      pays_id: order.pays_id,
      user,
    });

    toast({ title: 'Paiement validé', description: `Commande ${order.order_number} marquée comme payée.` });
    setValidateDialog(null);
    loadOrders();
  };

  const handleReject = async (p: Payment) => {
    const order = orders.find(o => o.order_number === p.id);
    if (!order) return;
    const { error } = await supabase
      .from('orders')
      .update({ payment_status: 'refuse' })
      .eq('id', order.id);
    if (error) {
      toast({ title: 'Rejet impossible', description: error.message, variant: 'destructive' });
      return;
    }

    logActivity({
      module: 'payments',
      action: 'cancel',
      entity_id: order.id,
      entity_label: `Paiement rejeté ${order.order_number}`,
      pays_id: order.pays_id,
      user,
    });
    toast({ title: 'Paiement rejeté', description: `Commande ${order.order_number}.` });
    setSelectedPayment(null);
    loadOrders();
  };

  const getMethodLabel = (payment: Payment) => {
    if (payment.method === 'mobile_money' && payment.operator) {
      return MOBILE_MONEY_LABELS[payment.operator] || 'Mobile Money';
    }
    return methodConfig[payment.method].label;
  };

  const handleDownloadInvoice = (payment: Payment) => {
    const methodLabel = getMethodLabel(payment);
    const columns = [
      { header: 'Champ', key: 'field' },
      { header: 'Valeur', key: 'value' },
    ];
    const rows: { field: string; value: string }[] = [
      { field: 'N° Paiement', value: payment.id },
      { field: 'Client', value: payment.client },
      { field: 'Méthode', value: methodLabel },
      { field: 'Montant', value: `${payment.amount.toLocaleString()} F CFA` },
      { field: 'Statut', value: statusConfig[payment.status].label },
      { field: 'Date', value: payment.submittedAt || payment.date },
    ];
    if (payment.phone) rows.push({ field: 'Numéro émetteur', value: payment.phone });
    if (payment.reference) rows.push({ field: 'Référence transaction', value: payment.reference });
    if (payment.validatedBy) rows.push({ field: 'Validé par', value: payment.validatedBy });
    if (payment.validatedAt) rows.push({ field: 'Date validation', value: payment.validatedAt });
    exportPDF(
      `Reçu de paiement — ${payment.id}`,
      `Client : ${payment.client} | ${methodLabel}`,
      rows,
      columns,
      `facture-${payment.id}`
    );
    toast({ title: 'Facture téléchargée', description: `Reçu ${payment.id} exporté en PDF` });
  };

  const handleDownloadBordereau = (brd: Bordereau) => {
    const brdPayments = payments.filter(p => brd.payments.includes(p.id));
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

  const filteredPayments = payments.filter(p => {
    const matchSearch = p.id.toLowerCase().includes(search.toLowerCase()) || p.client.toLowerCase().includes(search.toLowerCase()) || p.orderId.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'all' || p.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const stats = {
    total: payments.reduce((s, p) => s + p.amount, 0),
    valides: payments.filter(p => p.status === 'valide').reduce((s, p) => s + p.amount, 0),
    enAttente: payments.filter(p => p.status === 'en_attente').reduce((s, p) => s + p.amount, 0),
    rejetes: payments.filter(p => p.status === 'rejete').length,
  };

  // ── Vue terrain : payer ses commandes ──────────────────────────────────────
  if (isSelfOrderer) {
    const ordersToPayNow = orders.filter(o => {
      const needsPayment = o.payment_status === 'en_attente' || o.payment_status === null;
      if (!needsPayment) return false;
      // Commercial terrain et boutique : paient après livraison confirmée
      if (canDeferPayment) return o.status === 'livree';
      // PDV et grossiste : paient dès la création (avant livraison)
      if (isPayBeforeDelivery) return !['livree', 'annulee'].includes(o.status || '');
      return false;
    });
    const ordersInValidation = orders.filter(o => o.payment_status === 'en_attente_validation');
    const ordersPaid = orders.filter(o => o.payment_status === 'paye');

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Mes Paiements</h1>
          <p className="text-muted-foreground">
            {isPayBeforeDelivery ? 'Payez vos commandes validées pour déclencher la livraison' : 'Réglez vos commandes reçues'}
          </p>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-3 gap-4">
          <Card><CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/10"><Clock className="h-5 w-5 text-amber-500" /></div>
            <div><p className="text-xl font-bold">{ordersToPayNow.length}</p><p className="text-xs text-muted-foreground">À payer</p></div>
          </CardContent></Card>
          <Card><CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-500/10"><CreditCard className="h-5 w-5 text-blue-500" /></div>
            <div><p className="text-xl font-bold">{ordersInValidation.length}</p><p className="text-xs text-muted-foreground">En validation</p></div>
          </CardContent></Card>
          <Card><CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/10"><CheckCircle className="h-5 w-5 text-emerald-500" /></div>
            <div><p className="text-xl font-bold">{ordersPaid.length}</p><p className="text-xs text-muted-foreground">Payées</p></div>
          </CardContent></Card>
        </div>

        {/* À payer */}
        {ordersToPayNow.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">À payer maintenant</p>
            {ordersToPayNow.map(o => (
              <Card key={o.id} className="border-amber-200 bg-amber-50/40 dark:border-amber-800 dark:bg-amber-950/20">
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <p className="font-mono font-semibold text-sm">{o.order_number}</p>
                    <p className="text-xs text-muted-foreground">{fmtDate(o.created_at)}</p>
                  </div>
                  <div className="text-right space-y-1">
                    <p className="font-bold text-lg">{formatCFA(o.total)}</p>
                    <button
                      onClick={() => { setPayOrder(o); setPayTab('mobile_money'); setPayPhone(''); setPayRef(''); setBordereauFile(null); setBordereauNotes(''); }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors"
                    >
                      <CreditCard className="h-3.5 w-3.5" /> Payer maintenant
                    </button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* En validation */}
        {ordersInValidation.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">En attente de validation comptable</p>
            {ordersInValidation.map(o => (
              <Card key={o.id} className="border-blue-200 bg-blue-50/30 dark:border-blue-800 dark:bg-blue-950/20">
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <p className="font-mono font-semibold text-sm">{o.order_number}</p>
                    <p className="text-xs text-muted-foreground">Soumis le {fmtDate(o.payment_submitted_at)}</p>
                    {o.payment_method === 'mobile_money' && o.payment_operator && (
                      <p className="text-xs text-muted-foreground capitalize">{o.payment_operator} — {o.payment_phone}</p>
                    )}
                    {o.payment_method === 'bordereau' && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1"><FileText className="h-3 w-3" /> Bordereau soumis</p>
                    )}
                  </div>
                  <div className="text-right space-y-1">
                    <p className="font-bold">{formatCFA(o.total)}</p>
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                      <Clock className="h-3 w-3" /> En validation
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Historique payé */}
        {ordersPaid.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Historique — Payées</p>
            {ordersPaid.map(o => (
              <Card key={o.id} className="opacity-70">
                <CardContent className="p-3 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <p className="font-mono text-sm font-medium">{o.order_number}</p>
                    <p className="text-xs text-muted-foreground">Validé le {fmtDate(o.payment_validated_at)}</p>
                  </div>
                  <div className="text-right space-y-1">
                    <p className="font-semibold text-sm">{formatCFA(o.total)}</p>
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
                      <CheckCircle className="h-3 w-3" /> Payé
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {!loading && ordersToPayNow.length === 0 && ordersInValidation.length === 0 && ordersPaid.length === 0 && (
          <div className="text-center py-12 text-muted-foreground">
            <Wallet className="h-12 w-12 mx-auto mb-3 opacity-40" />
            <p>Aucun paiement à effectuer pour le moment.</p>
          </div>
        )}

        {/* Dialog paiement — deux modes */}
        <Dialog open={!!payOrder} onOpenChange={o => !o && resetPayDialog()}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Wallet className="h-5 w-5 text-primary" /> Paiement de la commande
              </DialogTitle>
              <DialogDescription>
                {payOrder?.order_number} — <strong>{payOrder ? formatCFA(payOrder.total) : ''}</strong>
                <br /><span className="text-xs">Choisissez votre mode de paiement</span>
              </DialogDescription>
            </DialogHeader>

            <Tabs value={payTab} onValueChange={(v) => setPayTab(v as 'mobile_money' | 'bordereau')}>
              <TabsList className="grid grid-cols-2 w-full">
                <TabsTrigger value="mobile_money">
                  <CreditCard className="mr-2 h-4 w-4" /> Mobile Money
                </TabsTrigger>
                <TabsTrigger value="bordereau">
                  <Upload className="mr-2 h-4 w-4" /> Bordereau
                </TabsTrigger>
              </TabsList>

              <TabsContent value="mobile_money" className="space-y-3 pt-3">
                <div className="space-y-2">
                  <Label>Opérateur</Label>
                  <Select value={payOperator} onValueChange={setPayOperator}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {MOBILE_MONEY_OPERATORS.map(op => <SelectItem key={op.value} value={op.value}>{op.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Numéro émetteur</Label>
                  <Input value={payPhone} onChange={e => setPayPhone(e.target.value)} placeholder="+225 07 00 00 00 00" maxLength={20} />
                </div>
                <div className="space-y-2">
                  <Label>Référence transaction</Label>
                  <Input value={payRef} onChange={e => setPayRef(e.target.value)} placeholder="Ex. MP260520.1234.A12345" maxLength={64} />
                </div>
              </TabsContent>

              <TabsContent value="bordereau" className="space-y-3 pt-3">
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Upload className="h-4 w-4" /> Fichier bordereau *
                  </Label>
                  <Input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    onChange={e => setBordereauFile(e.target.files?.[0] || null)}
                  />
                  {bordereauFile && (
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <FileText className="h-3 w-3" /> {bordereauFile.name}
                    </p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label>Référence / Notes (optionnel)</Label>
                  <Textarea
                    value={bordereauNotes}
                    onChange={e => setBordereauNotes(e.target.value)}
                    placeholder="N° bordereau, banque, date de virement..."
                    maxLength={300}
                    rows={3}
                  />
                </div>
              </TabsContent>
            </Tabs>

            <DialogFooter className="mt-2">
              <Button variant="outline" onClick={resetPayDialog}>
                {canDeferPayment ? 'Plus tard' : 'Annuler'}
              </Button>
              <Button
                className="gradient-primary"
                onClick={payTab === 'mobile_money' ? handleSubmitPayment : handleSubmitBordereau}
                disabled={
                  paySubmitting ||
                  (payTab === 'mobile_money' && (!payPhone.trim() || !payRef.trim())) ||
                  (payTab === 'bordereau' && !bordereauFile)
                }
              >
                {paySubmitting ? 'Envoi…' : 'Soumettre le paiement'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }
  // ── Fin vue terrain ──────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Gestion des Paiements</h1>
        <p className="text-muted-foreground">Validation comptable, suivi et bordereaux</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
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
              <div className="overflow-x-auto">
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
                            <mc.icon className="h-3.5 w-3.5 text-muted-foreground" />{getMethodLabel(payment)}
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
                            {v('btn_valider') && payment.status === 'en_attente' && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                                onClick={(e) => { e.stopPropagation(); openValidate(payment); }}
                                title="Valider paiement"
                              >
                                <CheckCircle className="h-4 w-4" />
                              </Button>
                            )}
                            {v('btn_telecharger_facture') && (
                              <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); handleDownloadInvoice(payment); }} title="Télécharger facture">
                                <Download className="h-4 w-4" />
                              </Button>
                            )}
                            {v('btn_details') && (
                              <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); setSelectedPayment(payment); }} title="Voir détails">
                                <Eye className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              </div>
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
              <div className="overflow-x-auto">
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
                  {mockBordereaux.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                        Aucun bordereau enregistré pour le moment.
                      </TableCell>
                    </TableRow>
                  ) : (
                    mockBordereaux.map(brd => (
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
                    ))
                  )}
                </TableBody>
              </Table>
              </div>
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
              <Input placeholder="Référence comptable / transaction Mobile Money..." value={validateRef} onChange={e => setValidateRef(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Notes de validation</Label>
              <Textarea placeholder="Observations comptables..." value={validateNote} onChange={e => setValidateNote(e.target.value)} />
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
            <Button className="gradient-primary" onClick={handleValidate} disabled={submitting}>
              <CheckCircle className="mr-2 h-4 w-4" /> {submitting ? 'Validation…' : 'Valider le paiement'}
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
                    <div><p className="text-sm text-muted-foreground">Méthode</p><p className="font-medium flex items-center gap-1.5"><mc.icon className="h-4 w-4" />{getMethodLabel(selectedPayment)}</p></div>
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
                  {(selectedPayment.operator || selectedPayment.phone) && (
                    <>
                      <Separator />
                      <div className="grid grid-cols-2 gap-4">
                        {selectedPayment.operator && <div><p className="text-sm text-muted-foreground">Opérateur</p><p className="font-medium capitalize">{selectedPayment.operator}</p></div>}
                        {selectedPayment.phone && <div><p className="text-sm text-muted-foreground">Téléphone</p><p className="font-mono text-sm">{selectedPayment.phone}</p></div>}
                      </div>
                    </>
                  )}
                  {selectedPayment.submittedAt && (
                    <>
                      <Separator />
                      <div><p className="text-sm text-muted-foreground">Soumis le</p><p className="text-sm">{selectedPayment.submittedAt}</p></div>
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
                  <Separator />
                  <Button variant="outline" className="w-full" onClick={() => handleDownloadInvoice(selectedPayment)}>
                    <Download className="mr-2 h-4 w-4" /> Télécharger la facture
                  </Button>
                  {selectedPayment.status === 'en_attente' && (
                    <>
                      <Separator />
                       <div className="flex gap-2">
                        <Button className="flex-1 gradient-primary" onClick={() => { const p = selectedPayment; setSelectedPayment(null); openValidate(p); }}>
                          <CheckCircle className="mr-2 h-4 w-4" /> Valider
                        </Button>
                        <Button variant="outline" className="flex-1 text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => handleReject(selectedPayment)}>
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
