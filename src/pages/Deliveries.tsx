import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useViewSettings } from '@/hooks/useModuleAccess';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { DELIVER_BEFORE_PAY_ROLES, PAY_BEFORE_DELIVERY_ROLES, CAN_DEFER_PAYMENT_ROLES } from '@/lib/orderFlow';
import { PAYS_LIST } from '@/types/auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import {
  Truck, Search, Plus, MapPin, Clock, CheckCircle2, Package, AlertTriangle, User, Phone, Calendar,
  CreditCard, Upload, CheckCircle, XCircle, Send,
} from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';

type DeliveryStatus = 'en_preparation' | 'en_transit' | 'livree' | 'echouee' | 'retour';

interface Transporter {
  id: string;
  name: string;
  phone: string;
  vehicule: string;
  paysId: string;
  isAvailable: boolean;
}

interface Delivery {
  id: string;
  reference: string;
  orderId: string;
  clientName: string;
  clientPhone: string;
  adresseLivraison: string;
  transporterId: string;
  transporterName: string;
  status: DeliveryStatus;
  datePrevue: string;
  dateExpedition?: string;
  dateLivraison?: string;
  paysId: string;
  nombreColis: number;
  poids: string;
  notes?: string;
}

const STATUS_CONFIG: Record<DeliveryStatus, { label: string; color: string; icon: React.ElementType }> = {
  en_preparation: { label: 'En préparation', color: 'bg-amber-500/10 text-amber-600 border-amber-200', icon: Package },
  en_transit: { label: 'En transit', color: 'bg-blue-500/10 text-blue-600 border-blue-200', icon: Truck },
  livree: { label: 'Livrée', color: 'bg-emerald-500/10 text-emerald-600 border-emerald-200', icon: CheckCircle2 },
  echouee: { label: 'Échouée', color: 'bg-destructive/10 text-destructive border-destructive/20', icon: AlertTriangle },
  retour: { label: 'Retour', color: 'bg-purple-500/10 text-purple-600 border-purple-200', icon: Package },
};

const mockTransporters: Transporter[] = [
  { id: 't1', name: 'Kouamé Transport', phone: '+225 07 08 09 10', vehicule: 'Camion 10T', paysId: 'ci', isAvailable: true },
  { id: 't2', name: 'Abidjan Express', phone: '+225 01 02 03 04', vehicule: 'Fourgon', paysId: 'ci', isAvailable: false },
  { id: 't3', name: 'Diop Logistique', phone: '+221 77 123 45 67', vehicule: 'Camion 5T', paysId: 'sn', isAvailable: true },
  { id: 't4', name: 'Dakar Fret', phone: '+221 78 234 56 78', vehicule: 'Camionnette', paysId: 'sn', isAvailable: true },
  { id: 't5', name: 'Bamako Transit', phone: '+223 70 12 34 56', vehicule: 'Camion 8T', paysId: 'ml', isAvailable: true },
  { id: 't6', name: 'Ouaga Express', phone: '+226 70 45 67 89', vehicule: 'Fourgon', paysId: 'bf', isAvailable: false },
  { id: 't7', name: 'Lomé Transport', phone: '+228 90 12 34 56', vehicule: 'Camion 5T', paysId: 'tg', isAvailable: true },
  { id: 't8', name: 'Cotonou Fret', phone: '+229 97 12 34 56', vehicule: 'Camionnette', paysId: 'bj', isAvailable: true },
];

const mockDeliveries: Delivery[] = [
  { id: '1', reference: 'LIV-001', orderId: 'CMD-001', clientName: 'Société ABC', clientPhone: '+225 07 11 22 33', adresseLivraison: 'Zone Industrielle, Abidjan', transporterId: 't1', transporterName: 'Kouamé Transport', status: 'en_transit', datePrevue: '28 Fév 2026', dateExpedition: '25 Fév 2026', paysId: 'ci', nombreColis: 5, poids: '120 kg' },
  { id: '2', reference: 'LIV-002', orderId: 'CMD-003', clientName: 'TechShop Dakar', clientPhone: '+221 77 234 56 78', adresseLivraison: 'Rue 10, Médina, Dakar', transporterId: 't3', transporterName: 'Diop Logistique', status: 'livree', datePrevue: '24 Fév 2026', dateExpedition: '22 Fév 2026', dateLivraison: '24 Fév 2026', paysId: 'sn', nombreColis: 2, poids: '45 kg' },
  { id: '3', reference: 'LIV-003', orderId: 'CMD-005', clientName: 'Bamako Electronics', clientPhone: '+223 70 98 76 54', adresseLivraison: 'ACI 2000, Bamako', transporterId: 't5', transporterName: 'Bamako Transit', status: 'en_preparation', datePrevue: '02 Mar 2026', paysId: 'ml', nombreColis: 8, poids: '250 kg' },
  { id: '4', reference: 'LIV-004', orderId: 'CMD-007', clientName: 'Bureau Plus CI', clientPhone: '+225 01 55 66 77', adresseLivraison: 'Cocody, Abidjan', transporterId: 't2', transporterName: 'Abidjan Express', status: 'echouee', datePrevue: '20 Fév 2026', dateExpedition: '18 Fév 2026', paysId: 'ci', nombreColis: 1, poids: '15 kg', notes: 'Client absent lors de la livraison' },
  { id: '5', reference: 'LIV-005', orderId: 'CMD-009', clientName: 'Ouaga Tech', clientPhone: '+226 70 11 22 33', adresseLivraison: 'Zone commerciale, Ouagadougou', transporterId: 't6', transporterName: 'Ouaga Express', status: 'en_transit', datePrevue: '01 Mar 2026', dateExpedition: '26 Fév 2026', paysId: 'bf', nombreColis: 3, poids: '80 kg' },
  { id: '6', reference: 'LIV-006', orderId: 'CMD-011', clientName: 'Lomé Digital', clientPhone: '+228 90 55 66 77', adresseLivraison: 'Boulevard du Mono, Lomé', transporterId: 't7', transporterName: 'Lomé Transport', status: 'livree', datePrevue: '22 Fév 2026', dateExpedition: '20 Fév 2026', dateLivraison: '22 Fév 2026', paysId: 'tg', nombreColis: 4, poids: '90 kg' },
  { id: '7', reference: 'LIV-007', orderId: 'CMD-013', clientName: 'Cotonou Market', clientPhone: '+229 97 88 99 00', adresseLivraison: 'Marché Dantokpa, Cotonou', transporterId: 't8', transporterName: 'Cotonou Fret', status: 'en_preparation', datePrevue: '03 Mar 2026', paysId: 'bj', nombreColis: 6, poids: '175 kg' },
  { id: '8', reference: 'LIV-008', orderId: 'CMD-015', clientName: 'InfoPlus SN', clientPhone: '+221 78 44 55 66', adresseLivraison: 'Plateau, Dakar', transporterId: 't4', transporterName: 'Dakar Fret', status: 'retour', datePrevue: '19 Fév 2026', dateExpedition: '17 Fév 2026', paysId: 'sn', nombreColis: 1, poids: '8 kg', notes: 'Produit refusé par le client' },
];

type FieldOrder = {
  id: string;
  order_number: string;
  total: number;
  status: string;
  payment_status: string | null;
  created_at: string;
  delivery_confirmation_status: string | null;
};

type ShipOrder = {
  id: string;
  order_number: string;
  client: string;
  total: number;
  status: string;
  payment_status: string | null;
  created_at: string;
  locality_region: string | null;
  locality_prefecture: string | null;
  locality_name: string | null;
  pays_id: string;
};

const MOBILE_MONEY_OPERATORS_DEL = [
  { value: 'orange', label: 'Orange Money' },
  { value: 'mtn', label: 'MTN MoMo' },
  { value: 'moov', label: 'Moov Money' },
  { value: 'wave', label: 'Wave' },
];

const formatCFA_del = (n: number) => `${n.toLocaleString()} F CFA`;

const Deliveries = () => {
  const { selectedPaysId, user } = useAuth();
  const { isColumnVisible: v } = useViewSettings('deliveries');
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedDelivery, setSelectedDelivery] = useState<Delivery | null>(null);

  const isSelfOrderer = !!user && ['client_grossiste', 'point_de_vente', 'commercial_terrain', 'boutique'].includes(user.role);
  const isLogistiqueManager = user?.role === 'responsable_logistique';
  const isDeliverBeforePay = !!user && DELIVER_BEFORE_PAY_ROLES.includes(user.role as any);
  const canDeferPayment = !!user && CAN_DEFER_PAYMENT_ROLES.includes(user.role as any);

  // Field user: real orders from supabase
  const [fieldOrders, setFieldOrders] = useState<FieldOrder[]>([]);
  const [fieldLoading, setFieldLoading] = useState(false);

  // Logistique expedition state
  const [shipOrders, setShipOrders] = useState<ShipOrder[]>([]);
  const [shipLoading, setShipLoading] = useState(false);
  const [expedierOrder, setExpedierOrder] = useState<ShipOrder | null>(null);
  const [selectedTransporter, setSelectedTransporter] = useState('');
  const [expedierSubmitting, setExpedierSubmitting] = useState(false);

  // Confirm delivery state
  const [confirmOrder, setConfirmOrder] = useState<FieldOrder | null>(null);
  const [confirmStatus, setConfirmStatus] = useState<'conforme' | 'litige'>('conforme');
  const [confirmNote, setConfirmNote] = useState('');
  const [confirmPhoto, setConfirmPhoto] = useState<File | null>(null);
  const [confirmSubmitting, setConfirmSubmitting] = useState(false);

  // Pay-after-delivery state (deliver-before-pay roles)
  const [payOrder, setPayOrder] = useState<FieldOrder | null>(null);
  const [payOperator, setPayOperator] = useState('orange');
  const [payPhone, setPayPhone] = useState('');
  const [payRef, setPayRef] = useState('');
  const [paySubmitting, setPaySubmitting] = useState(false);

  const fetchFieldOrders = async () => {
    if (!user) return;
    setFieldLoading(true);
    const { data } = await supabase
      .from('orders')
      .select('id, order_number, total, status, payment_status, created_at, delivery_confirmation_status')
      .eq('created_by', user.id)
      .order('created_at', { ascending: false });
    setFieldOrders((data as FieldOrder[]) || []);
    setFieldLoading(false);
  };

  const fetchShipOrders = async () => {
    setShipLoading(true);
    let query = supabase
      .from('orders')
      .select('id, order_number, client, total, status, payment_status, created_at, locality_region, locality_prefecture, locality_name, pays_id')
      .in('status', ['validee_ventes', 'en_preparation', 'en_livraison', 'livree'])
      .order('created_at', { ascending: false });
    if (selectedPaysId !== 'all') query = query.eq('pays_id', selectedPaysId);
    const { data } = await query;
    setShipOrders((data as ShipOrder[]) || []);
    setShipLoading(false);
  };

  useEffect(() => {
    if (!isSelfOrderer) return;
    fetchFieldOrders();
    const ch = supabase.channel('deliveries-field')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, fetchFieldOrders)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user?.id]);

  useEffect(() => {
    if (!isLogistiqueManager) return;
    fetchShipOrders();
    const ch = supabase.channel('deliveries-logistique')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, fetchShipOrders)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user?.id, selectedPaysId]);

  const handleConfirmDelivery = async () => {
    if (!confirmOrder) return;
    if (confirmStatus === 'litige' && !confirmNote.trim()) return;
    setConfirmSubmitting(true);
    let photoUrl: string | null = null;
    if (confirmPhoto) {
      const path = `deliveries/${confirmOrder.id}-${Date.now()}-${confirmPhoto.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const { error: upErr } = await supabase.storage.from('documents').upload(path, confirmPhoto, { upsert: false });
      if (upErr) { setConfirmSubmitting(false); return; }
      photoUrl = path;
    }
    const updates: Record<string, unknown> = {
      delivery_confirmation_status: confirmStatus,
      delivery_confirmation_note: confirmNote.trim() || null,
      delivery_photo_url: photoUrl,
      delivery_confirmed_at: new Date().toISOString(),
    };
    if (confirmStatus === 'conforme') updates.status = 'livree';
    await supabase.from('orders').update(updates).eq('id', confirmOrder.id);
    setConfirmSubmitting(false);
    const wasDeliverBeforePay = isDeliverBeforePay && confirmStatus === 'conforme';
    const orderForPay = confirmOrder;
    setConfirmOrder(null);
    setConfirmNote('');
    setConfirmPhoto(null);
    setConfirmStatus('conforme');
    await fetchFieldOrders();
    if (wasDeliverBeforePay) {
      setPayOrder({ ...orderForPay, status: 'livree' });
      setPayOperator('orange'); setPayPhone(''); setPayRef('');
    }
  };

  const handleSubmitPayment = async () => {
    if (!payOrder || !payPhone.trim() || !payRef.trim()) return;
    setPaySubmitting(true);
    await supabase.from('orders').update({
      payment_method: 'mobile_money',
      payment_operator: payOperator,
      payment_phone: payPhone.trim(),
      payment_reference: payRef.trim(),
      payment_submitted_at: new Date().toISOString(),
      payment_status: 'en_attente_validation',
    }).eq('id', payOrder.id);
    setPaySubmitting(false);
    setPayOrder(null);
    fetchFieldOrders();
  };

  const handleExpedier = async () => {
    if (!expedierOrder) return;
    setExpedierSubmitting(true);
    const { error } = await supabase.from('orders').update({ status: 'en_livraison' }).eq('id', expedierOrder.id);
    setExpedierSubmitting(false);
    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Commande expédiée', description: `${expedierOrder.order_number} — Le client peut suivre la livraison.` });
    setExpedierOrder(null);
    setSelectedTransporter('');
    await fetchShipOrders();
  };

  // ── Vue terrain : confirmer ses livraisons ────────────────────────────────
  if (isSelfOrderer) {
    const toConfirm = fieldOrders.filter(o => o.status === 'en_livraison' && !o.delivery_confirmation_status);
    const confirmed = fieldOrders.filter(o => o.status === 'livree' || o.delivery_confirmation_status === 'conforme');
    const litige = fieldOrders.filter(o => o.delivery_confirmation_status === 'litige');

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Mes Livraisons</h1>
          <p className="text-muted-foreground">Confirmez la réception de vos commandes livrées</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card><CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-cyan-500/10"><Truck className="h-5 w-5 text-cyan-500" /></div>
            <div><p className="text-xl font-bold">{toConfirm.length}</p><p className="text-xs text-muted-foreground">À confirmer</p></div>
          </CardContent></Card>
          <Card><CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/10"><CheckCircle2 className="h-5 w-5 text-emerald-500" /></div>
            <div><p className="text-xl font-bold">{confirmed.length}</p><p className="text-xs text-muted-foreground">Confirmées</p></div>
          </CardContent></Card>
          <Card><CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-red-500/10"><AlertTriangle className="h-5 w-5 text-red-500" /></div>
            <div><p className="text-xl font-bold">{litige.length}</p><p className="text-xs text-muted-foreground">Litiges</p></div>
          </CardContent></Card>
        </div>

        {/* À confirmer */}
        {toConfirm.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">En livraison — à confirmer</p>
            {toConfirm.map(o => (
              <Card key={o.id} className="border-cyan-200 bg-cyan-50/30 dark:border-cyan-800 dark:bg-cyan-950/20">
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <p className="font-mono font-semibold text-sm">{o.order_number}</p>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-cyan-100 text-cyan-700">
                      <Truck className="h-3 w-3" /> En livraison
                    </span>
                  </div>
                  <div className="text-right space-y-1">
                    <p className="font-bold">{formatCFA_del(o.total)}</p>
                    <button
                      onClick={() => { setConfirmOrder(o); setConfirmStatus('conforme'); setConfirmNote(''); setConfirmPhoto(null); }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Confirmer la réception
                    </button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Historique */}
        {confirmed.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Historique — Livrées</p>
            {confirmed.map(o => (
              <Card key={o.id} className="opacity-70">
                <CardContent className="p-3 flex items-center justify-between">
                  <p className="font-mono text-sm font-medium">{o.order_number}</p>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold">{formatCFA_del(o.total)}</span>
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
                      <CheckCircle className="h-3 w-3" /> Confirmée
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {!fieldLoading && toConfirm.length === 0 && confirmed.length === 0 && (
          <div className="text-center py-12 text-muted-foreground">
            <Truck className="h-12 w-12 mx-auto mb-3 opacity-40" />
            <p>Aucune livraison en cours.</p>
          </div>
        )}

        {/* Dialog confirmation */}
        <Dialog open={!!confirmOrder} onOpenChange={open => !open && setConfirmOrder(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-primary" /> Confirmer la livraison</DialogTitle>
              <DialogDescription>Commande {confirmOrder?.order_number} — Indiquez si la marchandise est conforme ou signalez un litige.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-2">
              <div className="grid grid-cols-2 gap-3">
                <Button type="button" variant={confirmStatus === 'conforme' ? 'default' : 'outline'} className={confirmStatus === 'conforme' ? 'gradient-primary' : ''} onClick={() => setConfirmStatus('conforme')}>
                  <CheckCircle className="mr-2 h-4 w-4" /> Conforme
                </Button>
                <Button type="button" variant={confirmStatus === 'litige' ? 'destructive' : 'outline'} onClick={() => setConfirmStatus('litige')}>
                  <AlertTriangle className="mr-2 h-4 w-4" /> Litige
                </Button>
              </div>
              <div className="space-y-2">
                <Label>{confirmStatus === 'litige' ? 'Motif du litige *' : 'Commentaire (optionnel)'}</Label>
                <Textarea value={confirmNote} onChange={e => setConfirmNote(e.target.value)} placeholder={confirmStatus === 'litige' ? 'Produit manquant, abîmé, etc.' : 'Commentaire pour notre équipe…'} maxLength={500} />
              </div>
              <div className="space-y-2">
                <Label className="flex items-center gap-2"><Upload className="h-4 w-4" /> Photo justificative (optionnelle)</Label>
                <input type="file" accept="image/*" className="text-sm" onChange={e => setConfirmPhoto(e.target.files?.[0] || null)} />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmOrder(null)}>Annuler</Button>
              <Button
                className={confirmStatus === 'conforme' ? 'gradient-primary' : ''}
                variant={confirmStatus === 'litige' ? 'destructive' : 'default'}
                onClick={handleConfirmDelivery}
                disabled={confirmSubmitting || (confirmStatus === 'litige' && !confirmNote.trim())}
              >
                {confirmSubmitting ? 'Envoi…' : 'Envoyer la confirmation'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Dialog paiement après livraison (deliver-before-pay) */}
        <Dialog open={!!payOrder} onOpenChange={o => !o && setPayOrder(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><CreditCard className="h-5 w-5 text-primary" /> Paiement Mobile Money</DialogTitle>
              <DialogDescription>Commande {payOrder?.order_number} — Montant : <strong>{payOrder ? formatCFA_del(payOrder.total) : ''}</strong></DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-2">
              <div className="space-y-2">
                <Label>Opérateur</Label>
                <Select value={payOperator} onValueChange={setPayOperator}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MOBILE_MONEY_OPERATORS_DEL.map(op => <SelectItem key={op.value} value={op.value}>{op.label}</SelectItem>)}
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
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPayOrder(null)}>{canDeferPayment ? 'Plus tard' : 'Annuler'}</Button>
              <Button className="gradient-primary" onClick={handleSubmitPayment} disabled={paySubmitting || !payPhone.trim() || !payRef.trim()}>
                {paySubmitting ? 'Envoi…' : 'Soumettre le paiement'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }
  // ── Fin vue terrain ──────────────────────────────────────────────────────────

  // ── Vue logistique : expédition des commandes ─────────────────────────────
  if (isLogistiqueManager) {
    const countryTransporters = mockTransporters.filter(t => selectedPaysId === 'all' || t.paysId === selectedPaysId);
    const toShip = shipOrders.filter(o =>
      o.status === 'validee_ventes' ||
      (o.status === 'en_preparation' && o.payment_status === 'paye')
    );
    const inTransit = shipOrders.filter(o => o.status === 'en_livraison');
    const delivered = shipOrders.filter(o => o.status === 'livree');

    const formatLocality = (o: ShipOrder) => {
      const parts = [o.locality_region, o.locality_prefecture, o.locality_name].filter(Boolean);
      return parts.join(' › ') || '—';
    };

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Expédition des Commandes</h1>
          <p className="text-muted-foreground">Traitez les commandes prêtes à être expédiées</p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card><CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/10"><Package className="h-5 w-5 text-amber-500" /></div>
            <div><p className="text-xl font-bold">{toShip.length}</p><p className="text-xs text-muted-foreground">À expédier</p></div>
          </CardContent></Card>
          <Card><CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-500/10"><Truck className="h-5 w-5 text-blue-500" /></div>
            <div><p className="text-xl font-bold">{inTransit.length}</p><p className="text-xs text-muted-foreground">En transit</p></div>
          </CardContent></Card>
          <Card><CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/10"><CheckCircle2 className="h-5 w-5 text-emerald-500" /></div>
            <div><p className="text-xl font-bold">{delivered.length}</p><p className="text-xs text-muted-foreground">Livrées</p></div>
          </CardContent></Card>
        </div>

        <Tabs defaultValue="to_ship" className="space-y-4">
          <TabsList>
            <TabsTrigger value="to_ship">À expédier ({toShip.length})</TabsTrigger>
            <TabsTrigger value="in_transit">En transit ({inTransit.length})</TabsTrigger>
            <TabsTrigger value="delivered">Livrées ({delivered.length})</TabsTrigger>
          </TabsList>

          {/* À expédier */}
          <TabsContent value="to_ship">
            <Card>
              <CardContent className="p-0 overflow-x-auto">
                {shipLoading ? (
                  <div className="text-center py-8 text-muted-foreground">Chargement...</div>
                ) : toShip.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Package className="h-12 w-12 mx-auto mb-3 opacity-40" />
                    <p>Aucune commande prête à expédier.</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>N° Commande</TableHead>
                        <TableHead>Client</TableHead>
                        <TableHead>Localité</TableHead>
                        <TableHead className="text-right">Montant</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Statut</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {toShip.map(o => (
                        <TableRow key={o.id}>
                          <TableCell className="font-mono font-semibold text-sm">{o.order_number}</TableCell>
                          <TableCell className="font-medium">{o.client}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{formatLocality(o)}</TableCell>
                          <TableCell className="text-right font-semibold">{formatCFA_del(o.total)}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {new Date(o.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-200 text-xs">
                              {o.status === 'validee_ventes' ? 'Validée' : 'En préparation'}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Button size="sm" className="gradient-primary" onClick={() => { setExpedierOrder(o); setSelectedTransporter(''); }}>
                              <Send className="mr-1.5 h-3.5 w-3.5" /> Expédier
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* En transit */}
          <TabsContent value="in_transit">
            <Card>
              <CardContent className="p-0 overflow-x-auto">
                {inTransit.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Truck className="h-12 w-12 mx-auto mb-3 opacity-40" />
                    <p>Aucune commande en transit.</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>N° Commande</TableHead>
                        <TableHead>Client</TableHead>
                        <TableHead>Localité</TableHead>
                        <TableHead className="text-right">Montant</TableHead>
                        <TableHead>Date</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {inTransit.map(o => (
                        <TableRow key={o.id}>
                          <TableCell className="font-mono font-semibold text-sm">{o.order_number}</TableCell>
                          <TableCell className="font-medium">{o.client}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{formatLocality(o)}</TableCell>
                          <TableCell className="text-right font-semibold">{formatCFA_del(o.total)}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {new Date(o.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Livrées */}
          <TabsContent value="delivered">
            <Card>
              <CardContent className="p-0 overflow-x-auto">
                {delivered.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <CheckCircle2 className="h-12 w-12 mx-auto mb-3 opacity-40" />
                    <p>Aucune commande livrée.</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>N° Commande</TableHead>
                        <TableHead>Client</TableHead>
                        <TableHead>Localité</TableHead>
                        <TableHead className="text-right">Montant</TableHead>
                        <TableHead>Date</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {delivered.map(o => (
                        <TableRow key={o.id}>
                          <TableCell className="font-mono font-semibold text-sm">{o.order_number}</TableCell>
                          <TableCell className="font-medium">{o.client}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{formatLocality(o)}</TableCell>
                          <TableCell className="text-right font-semibold">{formatCFA_del(o.total)}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {new Date(o.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Dialog expédition */}
        <Dialog open={!!expedierOrder} onOpenChange={open => !open && setExpedierOrder(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Send className="h-5 w-5 text-primary" /> Expédier la commande
              </DialogTitle>
              <DialogDescription>
                {expedierOrder?.order_number} — {expedierOrder?.client} — {expedierOrder ? formatCFA_del(expedierOrder.total) : ''}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              {expedierOrder && (
                <div className="rounded-md border bg-muted/30 p-3 text-sm flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
                  <span className="text-muted-foreground">Localité :</span>
                  <span className="font-medium">{formatLocality(expedierOrder)}</span>
                </div>
              )}
              <div className="space-y-2">
                <Label>Transporteur (optionnel)</Label>
                <Select value={selectedTransporter} onValueChange={setSelectedTransporter}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner un transporteur" /></SelectTrigger>
                  <SelectContent>
                    {countryTransporters.filter(t => t.isAvailable).map(t => (
                      <SelectItem key={t.id} value={t.name}>{t.name} — {t.vehicule}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setExpedierOrder(null)}>Annuler</Button>
              <Button className="gradient-primary" onClick={handleExpedier} disabled={expedierSubmitting}>
                {expedierSubmitting ? 'Expédition...' : "Confirmer l'expédition"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }
  // ── Fin vue logistique ─────────────────────────────────────────────────────

  const countryFiltered = mockDeliveries.filter(d => selectedPaysId === 'all' || d.paysId === selectedPaysId);
  const countryTransporters = mockTransporters.filter(t => selectedPaysId === 'all' || t.paysId === selectedPaysId);

  const filtered = countryFiltered.filter(d => {
    const matchSearch = d.reference.toLowerCase().includes(search.toLowerCase()) || d.clientName.toLowerCase().includes(search.toLowerCase()) || d.transporterName.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'all' || d.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const stats = {
    total: countryFiltered.length,
    enPreparation: countryFiltered.filter(d => d.status === 'en_preparation').length,
    enTransit: countryFiltered.filter(d => d.status === 'en_transit').length,
    livrees: countryFiltered.filter(d => d.status === 'livree').length,
    echouees: countryFiltered.filter(d => d.status === 'echouee' || d.status === 'retour').length,
  };

  const tauxLivraison = stats.total > 0 ? Math.round((stats.livrees / stats.total) * 100) : 0;
  const getPaysName = (id: string) => PAYS_LIST.find(p => p.id === id)?.nom || id;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Gestion des Livraisons</h1>
          <p className="text-muted-foreground">Suivi en temps réel, transporteurs et statuts</p>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <Button className="gradient-primary">
              <Plus className="mr-2 h-4 w-4" /> Nouvelle livraison
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Créer une livraison</DialogTitle>
              <DialogDescription>Associer une commande à un transporteur.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label>N° Commande</Label><Input placeholder="CMD-XXX" /></div>
                <div className="space-y-2"><Label>Date prévue</Label><Input type="date" /></div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label>Client</Label><Input placeholder="Nom du client" /></div>
                <div className="space-y-2"><Label>Téléphone</Label><Input placeholder="+225 XX XX XX XX" /></div>
              </div>
              <div className="space-y-2"><Label>Adresse de livraison</Label><Input placeholder="Adresse complète" /></div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label>Nombre de colis</Label><Input type="number" placeholder="1" /></div>
                <div className="space-y-2"><Label>Poids total</Label><Input placeholder="Ex: 50 kg" /></div>
              </div>
              <div className="space-y-2">
                <Label>Transporteur</Label>
                <Select>
                  <SelectTrigger><SelectValue placeholder="Choisir un transporteur" /></SelectTrigger>
                  <SelectContent>
                    {countryTransporters.filter(t => t.isAvailable).map(t => (
                      <SelectItem key={t.id} value={t.id}>{t.name} — {t.vehicule}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline">Annuler</Button>
              <Button className="gradient-primary">Créer</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        {v('kpi_total') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-blue-500/10"><Truck className="h-5 w-5 text-blue-500" /></div>
          <div><p className="text-2xl font-bold">{stats.total}</p><p className="text-sm text-muted-foreground">Total</p></div>
        </CardContent></Card>}
        {v('kpi_preparation') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-amber-500/10"><Package className="h-5 w-5 text-amber-500" /></div>
          <div><p className="text-2xl font-bold">{stats.enPreparation}</p><p className="text-sm text-muted-foreground">Préparation</p></div>
        </CardContent></Card>}
        {v('kpi_transit') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-blue-500/10"><Clock className="h-5 w-5 text-blue-500" /></div>
          <div><p className="text-2xl font-bold">{stats.enTransit}</p><p className="text-sm text-muted-foreground">En transit</p></div>
        </CardContent></Card>}
        {v('kpi_livrees') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-emerald-500/10"><CheckCircle2 className="h-5 w-5 text-emerald-500" /></div>
          <div><p className="text-2xl font-bold">{stats.livrees}</p><p className="text-sm text-muted-foreground">Livrées</p></div>
        </CardContent></Card>}
        {v('kpi_echouees') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-destructive/10"><AlertTriangle className="h-5 w-5 text-destructive" /></div>
          <div><p className="text-2xl font-bold">{stats.echouees}</p><p className="text-sm text-muted-foreground">Échouées</p></div>
        </CardContent></Card>}
      </div>

      {/* Taux de livraison */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium">Taux de livraison réussie</p>
            <p className="text-sm font-bold">{tauxLivraison}%</p>
          </div>
          <Progress value={tauxLivraison} className="h-2" />
        </CardContent>
      </Card>

      <Tabs defaultValue="deliveries" className="space-y-4">
        <TabsList>
          <TabsTrigger value="deliveries">Livraisons</TabsTrigger>
          <TabsTrigger value="transporters">Transporteurs ({countryTransporters.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="deliveries">
          <Card>
            <CardHeader>
              <div className="flex flex-col md:flex-row md:items-center gap-4">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input placeholder="Rechercher une livraison..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[200px]"><SelectValue placeholder="Statut" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tous les statuts</SelectItem>
                    {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
                      <SelectItem key={key} value={key}>{cfg.label}</SelectItem>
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
                    {v('reference') && <TableHead>Référence</TableHead>}
                    {v('client') && <TableHead>Client</TableHead>}
                    {v('transporteur') && <TableHead>Transporteur</TableHead>}
                    {v('destination') && <TableHead>Destination</TableHead>}
                    {v('pays') && <TableHead>Pays</TableHead>}
                    {v('colis') && <TableHead>Colis</TableHead>}
                    {v('date_prevue') && <TableHead>Date prévue</TableHead>}
                    {v('statut') && <TableHead>Statut</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map(d => {
                    const cfg = STATUS_CONFIG[d.status];
                    const StatusIcon = cfg.icon;
                    return (
                      <TableRow key={d.id} className="cursor-pointer hover:bg-muted/50" onClick={() => setSelectedDelivery(d)}>
                        {v('reference') && <TableCell className="font-mono text-sm">{d.reference}</TableCell>}
                        {v('client') && <TableCell>
                          <div>
                            <p className="font-medium">{d.clientName}</p>
                            <p className="text-xs text-muted-foreground">{d.orderId}</p>
                          </div>
                        </TableCell>}
                        {v('transporteur') && <TableCell className="text-sm">{d.transporterName}</TableCell>}
                        {v('destination') && <TableCell className="text-sm max-w-[200px] truncate">{d.adresseLivraison}</TableCell>}
                        {v('pays') && <TableCell className="text-sm">{getPaysName(d.paysId)}</TableCell>}
                        {v('colis') && <TableCell className="text-sm">{d.nombreColis} ({d.poids})</TableCell>}
                        {v('date_prevue') && <TableCell className="text-sm">{d.datePrevue}</TableCell>}
                        {v('statut') && <TableCell>
                          <Badge variant="outline" className={`gap-1 ${cfg.color}`}>
                            <StatusIcon className="h-3 w-3" />
                            {cfg.label}
                          </Badge>
                        </TableCell>}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              </div>
              {filtered.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  <Truck className="h-12 w-12 mx-auto mb-3 opacity-50" />
                  <p>Aucune livraison trouvée.</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="transporters">
          <Card>
            <CardHeader>
              <CardTitle>Transporteurs</CardTitle>
              <CardDescription>Liste des transporteurs par pays</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Transporteur</TableHead>
                    <TableHead>Téléphone</TableHead>
                    <TableHead>Véhicule</TableHead>
                    <TableHead>Pays</TableHead>
                    <TableHead>Disponibilité</TableHead>
                    <TableHead>Livraisons actives</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {countryTransporters.map(t => {
                    const activeLivraisons = countryFiltered.filter(d => d.transporterId === t.id && ['en_preparation', 'en_transit'].includes(d.status)).length;
                    return (
                      <TableRow key={t.id}>
                        <TableCell className="font-medium">{t.name}</TableCell>
                        <TableCell className="text-sm">{t.phone}</TableCell>
                        <TableCell className="text-sm">{t.vehicule}</TableCell>
                        <TableCell className="text-sm">{getPaysName(t.paysId)}</TableCell>
                        <TableCell>
                          <Badge variant={t.isAvailable ? 'default' : 'secondary'}>
                            {t.isAvailable ? 'Disponible' : 'Occupé'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm font-semibold">{activeLivraisons}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Delivery detail dialog */}
      <Dialog open={!!selectedDelivery} onOpenChange={open => !open && setSelectedDelivery(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Truck className="h-5 w-5" /> {selectedDelivery?.reference}
            </DialogTitle>
            <DialogDescription>Commande {selectedDelivery?.orderId} • {selectedDelivery && getPaysName(selectedDelivery.paysId)}</DialogDescription>
          </DialogHeader>
          {selectedDelivery && (
            <div className="space-y-4">
              {/* Status */}
              <div className="flex items-center gap-2">
                {(() => { const cfg = STATUS_CONFIG[selectedDelivery.status]; const Icon = cfg.icon; return <Badge variant="outline" className={`gap-1 text-sm ${cfg.color}`}><Icon className="h-4 w-4" />{cfg.label}</Badge>; })()}
              </div>

              {/* Timeline */}
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-xs text-muted-foreground">Date prévue</p>
                    <p className="text-sm font-medium">{selectedDelivery.datePrevue}</p>
                  </div>
                </div>
                {selectedDelivery.dateExpedition && (
                  <div className="flex items-center gap-3">
                    <Truck className="h-4 w-4 text-blue-500" />
                    <div>
                      <p className="text-xs text-muted-foreground">Expédié le</p>
                      <p className="text-sm font-medium">{selectedDelivery.dateExpedition}</p>
                    </div>
                  </div>
                )}
                {selectedDelivery.dateLivraison && (
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    <div>
                      <p className="text-xs text-muted-foreground">Livré le</p>
                      <p className="text-sm font-medium">{selectedDelivery.dateLivraison}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Info */}
              <div className="grid grid-cols-2 gap-4">
                <div className="p-3 rounded-lg bg-muted">
                  <div className="flex items-center gap-2 mb-1"><User className="h-3 w-3 text-muted-foreground" /><p className="text-xs text-muted-foreground">Client</p></div>
                  <p className="font-medium text-sm">{selectedDelivery.clientName}</p>
                  <p className="text-xs text-muted-foreground">{selectedDelivery.clientPhone}</p>
                </div>
                <div className="p-3 rounded-lg bg-muted">
                  <div className="flex items-center gap-2 mb-1"><Truck className="h-3 w-3 text-muted-foreground" /><p className="text-xs text-muted-foreground">Transporteur</p></div>
                  <p className="font-medium text-sm">{selectedDelivery.transporterName}</p>
                </div>
                <div className="p-3 rounded-lg bg-muted col-span-2">
                  <div className="flex items-center gap-2 mb-1"><MapPin className="h-3 w-3 text-muted-foreground" /><p className="text-xs text-muted-foreground">Adresse</p></div>
                  <p className="font-medium text-sm">{selectedDelivery.adresseLivraison}</p>
                </div>
              </div>

              <div className="flex gap-4 text-sm">
                <span><strong>{selectedDelivery.nombreColis}</strong> colis</span>
                <span><strong>{selectedDelivery.poids}</strong></span>
              </div>

              {selectedDelivery.notes && (
                <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30">
                  <p className="text-sm"><strong>Note :</strong> {selectedDelivery.notes}</p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Deliveries;
