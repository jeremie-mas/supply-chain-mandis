import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { PAYS_LIST } from '@/types/auth';
import { supabase } from '@/integrations/supabase/client';
import { useViewSettings } from '@/hooks/useModuleAccess';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { ShoppingCart, Search, Plus, Clock, CheckCircle, AlertTriangle, XCircle, Truck, Eye, Package, CreditCard, ShieldCheck, PackageCheck, AlertOctagon, Upload, Send } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Tables } from '@/integrations/supabase/types';
import { flowLabelForRole, PAY_BEFORE_DELIVERY_ROLES, DELIVER_BEFORE_PAY_ROLES, CAN_DEFER_PAYMENT_ROLES } from '@/lib/orderFlow';
import { LocalityValue, CommercialTerrainLocalitySelector } from '@/components/LocalitySelector';

type OrderRow = Tables<'orders'>;
type OrderItemRow = Tables<'order_items'>;
type ProductRow = Tables<'products'>;

interface OrderWithItems extends OrderRow {
  order_items: OrderItemRow[];
}

type OrderStatus = 'en_attente' | 'validee_do' | 'validee_ventes' | 'en_preparation' | 'en_livraison' | 'livree' | 'annulee';

const formatCFA = (amount: number) => `${amount.toLocaleString()} F CFA`;

const statusConfig: Record<OrderStatus, { label: string; icon: React.ElementType; className: string }> = {
  en_attente: { label: 'En attente', icon: Clock, className: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400' },
  validee_do: { label: 'Validée DO', icon: ShieldCheck, className: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-400' },
  validee_ventes: { label: 'Validée Ventes', icon: CheckCircle, className: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400' },
  en_preparation: { label: 'En préparation', icon: Package, className: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-400' },
  en_livraison: { label: 'En livraison', icon: Truck, className: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-400' },
  livree: { label: 'Livrée', icon: CheckCircle, className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400' },
  annulee: { label: 'Annulée', icon: XCircle, className: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400' },
};

const paymentConfig: Record<string, { label: string; className: string }> = {
  en_attente: { label: 'En attente', className: 'bg-amber-100 text-amber-700' },
  en_attente_validation: { label: 'À valider', className: 'bg-blue-100 text-blue-700' },
  paye: { label: 'Payé', className: 'bg-emerald-100 text-emerald-700' },
  partiel: { label: 'Partiel', className: 'bg-orange-100 text-orange-700' },
};

const MOBILE_MONEY_OPERATORS = [
  { value: 'orange', label: 'Orange Money' },
  { value: 'mtn', label: 'MTN MoMo' },
  { value: 'moov', label: 'Moov Money' },
  { value: 'wave', label: 'Wave' },
];

const Orders = () => {
  const { selectedPaysId, user } = useAuth();
  const { toast } = useToast();
  const { isColumnVisible } = useViewSettings('orders');
  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedOrder, setSelectedOrder] = useState<OrderWithItems | null>(null);

  // New order form
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [newClient, setNewClient] = useState('');
  const [newClientType, setNewClientType] = useState<'grossiste' | 'boutique'>('grossiste');
  const [newItems, setNewItems] = useState<{ product_id: string; quantity: number }[]>([{ product_id: '', quantity: 1 }]);
  const [newLocality, setNewLocality] = useState<LocalityValue>({});
  const needsLocality = user?.role === 'commercial_terrain';

  // Payment popup
  const [payOrder, setPayOrder] = useState<OrderWithItems | null>(null);
  const [payOperator, setPayOperator] = useState('orange');
  const [payPhone, setPayPhone] = useState('');
  const [payRef, setPayRef] = useState('');
  const [paySubmitting, setPaySubmitting] = useState(false);

  // Comptable validation
  const [validatePay, setValidatePay] = useState<OrderWithItems | null>(null);

  // Client delivery confirmation
  const [confirmOrder, setConfirmOrder] = useState<OrderWithItems | null>(null);
  const [confirmStatus, setConfirmStatus] = useState<'conforme' | 'litige'>('conforme');
  const [confirmNote, setConfirmNote] = useState('');
  const [confirmPhoto, setConfirmPhoto] = useState<File | null>(null);
  const [confirmSubmitting, setConfirmSubmitting] = useState(false);

  const isPayBeforeDelivery = PAY_BEFORE_DELIVERY_ROLES.includes(user?.role as any);
  const isDeliverBeforePay = DELIVER_BEFORE_PAY_ROLES.includes(user?.role as any);
  const canDeferPayment = CAN_DEFER_PAYMENT_ROLES.includes(user?.role as any);
  const isComptable = user?.role === 'comptable';
  const isSelfOrderer = isPayBeforeDelivery || isDeliverBeforePay;
  const isDO = ['directeur_operations', 'manager_general', 'administrateur'].includes(user?.role ?? '');
  const isRespVentes = ['responsable_ventes', 'manager_general', 'administrateur'].includes(user?.role ?? '');
  const isLogistics = user?.role === 'responsable_logistique'
    || user?.role === 'responsable_operations_pays'
    || user?.role === 'manager_general'
    || user?.role === 'directeur_operations';
  const selfClientName = user ? (`${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || '') : '';
  const selfClientType: 'grossiste' | 'boutique' = user?.role === 'client_grossiste' ? 'grossiste' : 'boutique';

  const fetchOrders = async () => {
    setLoading(true);
    let query = supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false });
    if (selectedPaysId !== 'all') query = query.eq('pays_id', selectedPaysId);
    // Les profils "client" (4 rôles) ne voient que leurs propres commandes
    if (isSelfOrderer && user) query = query.eq('created_by', user.id);
    const { data, error } = await query;
    if (error) toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
    else setOrders((data as OrderWithItems[]) || []);
    setLoading(false);
  };

  const fetchProducts = async () => {
    let query = supabase.from('products').select('*').eq('is_active', true);
    if (selectedPaysId !== 'all') query = query.eq('pays_id', selectedPaysId);
    const { data } = await query;
    setProducts(data || []);
  };

  useEffect(() => { fetchOrders(); fetchProducts(); }, [selectedPaysId, user?.id, user?.role]);

  useEffect(() => {
    const channel = supabase.channel('orders-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => fetchOrders())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [selectedPaysId]);

  const filteredOrders = orders.filter(o => {
    const matchSearch = o.order_number.toLowerCase().includes(search.toLowerCase()) || o.client.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'all' || o.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const stats = {
    total: orders.length,
    enCours: orders.filter(o => !['livree', 'annulee'].includes(o.status)).length,
    livrees: orders.filter(o => o.status === 'livree').length,
    ca: orders.filter(o => o.status !== 'annulee').reduce((s, o) => s + o.total, 0),
  };

  const handleCreateOrder = async () => {
    const clientName = isSelfOrderer ? selfClientName : newClient;
    const clientType = isSelfOrderer ? selfClientType : newClientType;
    if (!clientName || newItems.some(i => !i.product_id || i.quantity <= 0)) return;
    const paysId = selectedPaysId !== 'all' ? selectedPaysId : (user?.paysId || 'ci');
    const orderNumber = `CMD-${paysId.toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
    let total = 0;
    const itemsToInsert: { product_id: string; product_name: string; quantity: number; unit_price: number }[] = [];
    for (const item of newItems) {
      const product = products.find(p => p.id === item.product_id);
      if (!product) continue;
      total += product.prix_vente * item.quantity;
      itemsToInsert.push({ product_id: product.id, product_name: product.name + (product.sous_type ? ` ${product.sous_type}` : ''), quantity: item.quantity, unit_price: product.prix_vente });
    }
    // Vérification d'éligibilité côté serveur pour les profils client
    if (isSelfOrderer) {
      const { data: check, error: checkErr } = await supabase.rpc('check_client_order_allowed', {
        _items: itemsToInsert.map(i => ({ product_id: i.product_id, product_name: i.product_name, quantity: i.quantity })) as any,
      });
      if (checkErr) { toast({ title: 'Vérification impossible', description: checkErr.message, variant: 'destructive' }); return; }
      const result = check as { allowed: boolean; errors: Array<{ product_name?: string; reason: string; quota?: number; used?: number; requested?: number }> } | null;
      if (result && !result.allowed) {
        const msgs = (result.errors || []).map(e => {
          if (e.reason === 'not_allowed') return `• ${e.product_name || 'Produit'} : non autorisé pour votre compte`;
          if (e.reason === 'quota_exceeded') return `• ${e.product_name || 'Produit'} : quota mensuel dépassé (${e.used}/${e.quota}, demande ${e.requested})`;
          return `• ${e.product_name || 'Produit'} : ${e.reason}`;
        }).join('\n');
        toast({ title: 'Commande refusée', description: msgs, variant: 'destructive' });
        return;
      }
    }
    if (needsLocality && !newLocality.canton) {
      toast({ title: 'Canton requis', description: 'Sélectionnez le canton de votre zone d\'intervention.', variant: 'destructive' });
      return;
    }
    const { data: order, error } = await supabase.from('orders').insert({
      order_number: orderNumber, client: clientName, client_type: clientType, total, pays_id: paysId, created_by: user?.id ?? null,
      locality_region: newLocality.region || null,
      locality_prefecture: newLocality.prefecture || null,
      locality_commune: newLocality.commune || null,
      locality_canton: newLocality.canton || null,
      locality_name: newLocality.localite || null,
    } as any).select().single();
    if (error || !order) { toast({ title: 'Erreur', description: error?.message || 'Erreur création', variant: 'destructive' }); return; }
    const { error: itemsError } = await supabase.from('order_items').insert(itemsToInsert.map(i => ({ ...i, order_id: order.id })));
    if (itemsError) { toast({ title: 'Erreur articles', description: itemsError.message, variant: 'destructive' }); return; }
    const mustPayNow = !!user && ['point_de_vente', 'client_grossiste'].includes(user.role);
    toast({
      title: 'Commande créée',
      description: mustPayNow
        ? `${orderNumber} — Procédez au paiement pour finaliser votre commande.`
        : `${orderNumber} — En attente de validation par le DO puis le Responsable Ventes.`,
    });
    setNewOrderOpen(false);
    setNewClient('');
    setNewLocality({});
    setNewItems([{ product_id: '', quantity: 1 }]);
    await fetchOrders();

    // PDV et grossiste : ouvrir le popup paiement immédiatement
    if (mustPayNow) {
      setPayOrder({ ...(order as any), order_items: [] } as OrderWithItems);
      setPayOperator('orange');
      setPayPhone('');
      setPayRef('');
    }
  };

  const handleValidateAsDO = async (order: OrderWithItems) => {
    const validator = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || 'DO';
    const { error } = await supabase.from('orders').update({
      status: 'validee_do',
      validation_do_at: new Date().toISOString(),
      validation_do_by: user?.id ?? null,
      validation_do_by_name: validator,
    }).eq('id', order.id);
    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Validée par le DO', description: `${order.order_number} — Le Responsable Ventes a été notifié.` });
    setSelectedOrder(null); fetchOrders();
  };

  const handleValidateAsVentes = async (order: OrderWithItems) => {
    const validator = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || 'Resp. Ventes';
    const { error } = await supabase.from('orders').update({
      status: 'validee_ventes',
      validation_ventes_at: new Date().toISOString(),
      validation_ventes_by: user?.id ?? null,
      validation_ventes_by_name: validator,
    }).eq('id', order.id);
    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Commande validée', description: `${order.order_number} — Le client peut procéder au paiement. Stock décrémenté.` });
    setSelectedOrder(null); fetchOrders();
  };

  // Soumission paiement Mobile Money (client)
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
    toast({ title: 'Paiement soumis', description: 'Le comptable a été notifié pour validation.' });
    setPayOrder(null);
    fetchOrders();
  };

  // Validation comptable
  const handleValidatePayment = async (order: OrderWithItems) => {
    const validator = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || 'Comptable';
    const { error } = await supabase.from('orders').update({
      payment_status: 'paye',
      payment_validated_by: validator,
      payment_validated_at: new Date().toISOString(),
    }).eq('id', order.id);
    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Paiement validé', description: `${order.order_number} — Logistique notifiée pour expédition.` });
    setValidatePay(null);
    setSelectedOrder(null);
    fetchOrders();
  };

  // Logistique : marquer la commande comme expédiée
  const handleMarkShipped = async (order: OrderWithItems) => {
    const { error } = await supabase.from('orders').update({ status: 'en_livraison' }).eq('id', order.id);
    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Commande expédiée', description: `${order.order_number} — Le client peut suivre la livraison en temps réel.` });
    setSelectedOrder(null);
    fetchOrders();
  };

  // Confirmation livraison par le client
  const handleConfirmDelivery = async () => {
    if (!confirmOrder) return;
    if (confirmStatus === 'litige' && !confirmNote.trim()) {
      toast({ title: 'Motif requis', description: 'Décrivez le problème rencontré.', variant: 'destructive' });
      return;
    }
    setConfirmSubmitting(true);
    let photoUrl: string | null = null;
    if (confirmPhoto) {
      const path = `deliveries/${confirmOrder.id}-${Date.now()}-${confirmPhoto.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const { error: upErr } = await supabase.storage.from('documents').upload(path, confirmPhoto, { upsert: false });
      if (upErr) {
        setConfirmSubmitting(false);
        toast({ title: 'Upload échoué', description: upErr.message, variant: 'destructive' });
        return;
      }
      // Bucket is private; store the storage path and generate signed URLs at view time.
      photoUrl = path;
    }
    const updates: any = {
      delivery_confirmation_status: confirmStatus,
      delivery_confirmation_note: confirmNote.trim() || null,
      delivery_photo_url: photoUrl,
      delivery_confirmed_at: new Date().toISOString(),
    };
    if (confirmStatus === 'conforme') updates.status = 'livree';
    const { error } = await supabase.from('orders').update(updates).eq('id', confirmOrder.id);
    setConfirmSubmitting(false);
    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }
    toast({
      title: confirmStatus === 'conforme' ? 'Livraison confirmée' : 'Litige enregistré',
      description: confirmStatus === 'conforme' ? 'Merci d\'avoir confirmé la réception.' : 'Notre équipe va vous recontacter.',
    });
    const wasDeliverBeforePay = isDeliverBeforePay && confirmStatus === 'conforme';
    const orderForPay = confirmOrder;
    setConfirmOrder(null);
    setSelectedOrder(null);
    setConfirmNote('');
    setConfirmPhoto(null);
    setConfirmStatus('conforme');
    fetchOrders();
    // Enchaîner sur le paiement pour les rôles livraison-avant-paiement
    if (wasDeliverBeforePay && orderForPay) {
      setPayOrder({ ...orderForPay, status: 'livree' } as OrderWithItems);
      setPayOperator('orange');
      setPayPhone('');
      setPayRef('');
    }
  };

  const v = isColumnVisible;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            {isSelfOrderer ? 'Mes Commandes' : 'Gestion des Commandes'}
          </h1>
          <p className="text-muted-foreground">
            {isSelfOrderer
              ? (isPayBeforeDelivery ? 'Passez une commande — payez — suivez la livraison' : 'Passez une commande — suivez la livraison — payez')
              : 'Suivi et gestion de toutes les commandes'}
          </p>
        </div>
        <Dialog open={newOrderOpen} onOpenChange={setNewOrderOpen}>
          <DialogTrigger asChild>
            <Button className="gradient-primary"><Plus className="mr-2 h-4 w-4" /> Nouvelle commande</Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Créer une commande</DialogTitle>
              <DialogDescription>Sélectionnez les produits et quantités.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              {isSelfOrderer ? (
                <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm">
                  <p className="text-muted-foreground text-xs">Commande passée en votre nom</p>
                  <p className="font-medium">{selfClientName} <span className="text-muted-foreground text-xs">({selfClientType === 'grossiste' ? 'Grossiste' : 'Boutique'})</span></p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2"><Label>Client</Label><Input value={newClient} onChange={e => setNewClient(e.target.value)} placeholder="Nom du client" /></div>
                  <div className="space-y-2">
                    <Label>Type</Label>
                    <Select value={newClientType} onValueChange={(v: 'grossiste' | 'boutique') => setNewClientType(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="grossiste">Grossiste</SelectItem>
                        <SelectItem value="boutique">Boutique</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
              <div className="space-y-2">
                <Label>Articles</Label>
                {newItems.map((item, idx) => (
                  <div key={idx} className="flex gap-2 items-end">
                    <div className="flex-1">
                      <Select value={item.product_id} onValueChange={val => { const updated = [...newItems]; updated[idx].product_id = val; setNewItems(updated); }}>
                        <SelectTrigger><SelectValue placeholder="Produit" /></SelectTrigger>
                        <SelectContent>
                          {products.map(p => <SelectItem key={p.id} value={p.id}>{p.name}{p.sous_type ? ` ${p.sous_type}` : ''} — {formatCFA(p.prix_vente)}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <Input type="number" min="1" className="w-20" value={item.quantity} onChange={e => { const updated = [...newItems]; updated[idx].quantity = parseInt(e.target.value) || 1; setNewItems(updated); }} />
                    {newItems.length > 1 && <Button variant="ghost" size="icon" onClick={() => setNewItems(newItems.filter((_, i) => i !== idx))}><XCircle className="h-4 w-4" /></Button>}
                  </div>
                ))}
                <Button variant="outline" size="sm" onClick={() => setNewItems([...newItems, { product_id: '', quantity: 1 }])}><Plus className="mr-1 h-3 w-3" /> Ajouter un article</Button>
              </div>
              {needsLocality && user && (
                <div className="space-y-2">
                  <Label>Localité d'intervention <span className="text-xs text-muted-foreground">(canton et localité)</span></Label>
                  <CommercialTerrainLocalitySelector
                    paysId={user.paysId || 'tg'}
                    userId={user.id}
                    value={newLocality}
                    onChange={setNewLocality}
                  />
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setNewOrderOpen(false)}>Annuler</Button>
              <Button className="gradient-primary" onClick={handleCreateOrder} disabled={(!isSelfOrderer && !newClient) || (isSelfOrderer && !selfClientName) || newItems.some(i => !i.product_id) || (needsLocality && !newLocality.canton)}>Créer</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats */}
      {isSelfOrderer ? (
        <div className="grid gap-4 grid-cols-2">
          <Card><CardContent className="p-4 flex items-center gap-4">
            <div className="p-3 rounded-xl bg-amber-500/10"><Clock className="h-5 w-5 text-amber-500" /></div>
            <div><p className="text-2xl font-bold">{stats.enCours}</p><p className="text-sm text-muted-foreground">En cours</p></div>
          </CardContent></Card>
          <Card><CardContent className="p-4 flex items-center gap-4">
            <div className="p-3 rounded-xl bg-emerald-500/10"><CheckCircle className="h-5 w-5 text-emerald-500" /></div>
            <div><p className="text-2xl font-bold">{stats.livrees}</p><p className="text-sm text-muted-foreground">Livrées</p></div>
          </CardContent></Card>
        </div>
      ) : (
        <>
          {flowLabelForRole(user?.role) && (
            <div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-primary" />
              <span><strong>Flux applicable :</strong> {flowLabelForRole(user?.role)}.</span>
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-4">
            {v('kpi_total') && <Card><CardContent className="p-4 flex items-center gap-4">
              <div className="p-3 rounded-xl bg-blue-500/10"><ShoppingCart className="h-5 w-5 text-blue-500" /></div>
              <div><p className="text-2xl font-bold">{stats.total}</p><p className="text-sm text-muted-foreground">Total commandes</p></div>
            </CardContent></Card>}
            {v('kpi_en_cours') && <Card><CardContent className="p-4 flex items-center gap-4">
              <div className="p-3 rounded-xl bg-amber-500/10"><Clock className="h-5 w-5 text-amber-500" /></div>
              <div><p className="text-2xl font-bold">{stats.enCours}</p><p className="text-sm text-muted-foreground">En cours</p></div>
            </CardContent></Card>}
            {v('kpi_livrees') && <Card><CardContent className="p-4 flex items-center gap-4">
              <div className="p-3 rounded-xl bg-emerald-500/10"><CheckCircle className="h-5 w-5 text-emerald-500" /></div>
              <div><p className="text-2xl font-bold">{stats.livrees}</p><p className="text-sm text-muted-foreground">Livrées</p></div>
            </CardContent></Card>}
            {v('kpi_ca') && <Card><CardContent className="p-4 flex items-center gap-4">
              <div className="p-3 rounded-xl bg-purple-500/10"><ShoppingCart className="h-5 w-5 text-purple-500" /></div>
              <div><p className="text-2xl font-bold">{formatCFA(stats.ca)}</p><p className="text-sm text-muted-foreground">Chiffre d'affaires</p></div>
            </CardContent></Card>}
          </div>
        </>
      )}

      {/* Orders Table */}
      <Card>
        <div className="p-6">
          <div className="flex flex-col md:flex-row md:items-center gap-4 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Rechercher une commande..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[200px]"><SelectValue placeholder="Statut" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les statuts</SelectItem>
                {Object.entries(statusConfig).map(([key, val]) => <SelectItem key={key} value={key}>{val.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {loading ? (
            <div className="text-center py-8 text-muted-foreground">Chargement...</div>
          ) : (
            <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {isSelfOrderer ? (
                    <>
                      <TableHead>N° Commande</TableHead>
                      <TableHead>Avancement</TableHead>
                      <TableHead>Paiement</TableHead>
                      <TableHead className="text-right">Montant</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead></TableHead>
                    </>
                  ) : (
                    <>
                      {v('order_number') && <TableHead>N° Commande</TableHead>}
                      {v('client') && <TableHead>Client</TableHead>}
                      {v('client_type') && <TableHead>Type</TableHead>}
                      {v('status') && <TableHead>Statut</TableHead>}
                      {v('payment_status') && <TableHead>Paiement</TableHead>}
                      {v('total') && <TableHead className="text-right">Montant</TableHead>}
                      <TableHead>Date</TableHead>
                      {v('pays_id') && <TableHead>Pays</TableHead>}
                      <TableHead></TableHead>
                    </>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredOrders.map(order => {
                  const sc = statusConfig[order.status as OrderStatus] || statusConfig.en_attente;
                  const pc = paymentConfig[order.payment_status] || paymentConfig.en_attente;
                  return (
                    <TableRow key={order.id} className="cursor-pointer" onClick={() => setSelectedOrder(order)}>
                      {isSelfOrderer ? (
                        <>
                          <TableCell className="font-mono font-medium text-sm">{order.order_number}</TableCell>
                          <TableCell>
                            <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${sc.className}`}>
                              <sc.icon className="h-3 w-3" />{sc.label}
                            </span>
                          </TableCell>
                          <TableCell>
                            <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${pc.className}`}>{pc.label}</span>
                          </TableCell>
                          <TableCell className="text-right font-semibold">{formatCFA(order.total)}</TableCell>
                          <TableCell className="text-muted-foreground text-sm">{new Date(order.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}</TableCell>
                          <TableCell><Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button></TableCell>
                        </>
                      ) : (
                        <>
                          {v('order_number') && <TableCell className="font-mono font-medium">{order.order_number}</TableCell>}
                          {v('client') && <TableCell className="font-medium">{order.client}</TableCell>}
                          {v('client_type') && <TableCell><Badge variant="outline">{order.client_type === 'grossiste' ? 'Grossiste' : 'Boutique'}</Badge></TableCell>}
                          {v('status') && <TableCell><span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${sc.className}`}><sc.icon className="h-3 w-3" />{sc.label}</span></TableCell>}
                          {v('payment_status') && <TableCell><span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${pc.className}`}>{pc.label}</span></TableCell>}
                          {v('total') && <TableCell className="text-right font-semibold">{formatCFA(order.total)}</TableCell>}
                          <TableCell className="text-muted-foreground text-sm">{new Date(order.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}</TableCell>
                          {v('pays_id') && <TableCell><Badge variant="outline">{PAYS_LIST.find(p => p.id === order.pays_id)?.code || '—'}</Badge></TableCell>}
                          <TableCell><Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button></TableCell>
                        </>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            </div>
          )}
          {!loading && filteredOrders.length === 0 && (
            <div className="text-center py-8 text-muted-foreground">
              <ShoppingCart className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p>Aucune commande trouvée.</p>
            </div>
          )}
        </div>
      </Card>

      {/* Order Detail Sheet */}
      <Sheet open={!!selectedOrder} onOpenChange={() => setSelectedOrder(null)}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          {selectedOrder && (
            <>
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                  <ShoppingCart className="h-5 w-5 text-primary" />
                  Commande {selectedOrder.order_number}
                </SheetTitle>
                <SheetDescription>Détails et suivi de la commande</SheetDescription>
              </SheetHeader>
              <div className="mt-6 space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div><p className="text-sm text-muted-foreground">Client</p><p className="font-medium">{selectedOrder.client}</p></div>
                  <div><p className="text-sm text-muted-foreground">Type</p><p className="font-medium">{selectedOrder.client_type === 'grossiste' ? 'Grossiste' : 'Boutique'}</p></div>
                  <div><p className="text-sm text-muted-foreground">Date</p><p className="font-medium">{new Date(selectedOrder.created_at).toLocaleDateString('fr-FR')}</p></div>
                  <div><p className="text-sm text-muted-foreground">Pays</p><p className="font-medium">{PAYS_LIST.find(p => p.id === selectedOrder.pays_id)?.nom}</p></div>
                </div>
                <Separator />
                <div>
                  <h4 className="font-semibold mb-3">Articles</h4>
                  {selectedOrder.order_items?.map(item => (
                    <div key={item.id} className="flex justify-between items-center py-2 border-b last:border-0">
                      <div><p className="font-medium">{item.product_name}</p><p className="text-sm text-muted-foreground">x{item.quantity}</p></div>
                      <p className="font-semibold">{formatCFA(item.unit_price * item.quantity)}</p>
                    </div>
                  ))}
                  <div className="flex justify-between items-center pt-3 font-bold text-lg">
                    <span>Total</span><span>{formatCFA(selectedOrder.total)}</span>
                  </div>
                </div>
                {selectedOrder.notes && (<><Separator /><div><h4 className="font-semibold mb-1">Notes</h4><p className="text-sm text-muted-foreground">{selectedOrder.notes}</p></div></>)}

                {/* Statut paiement / livraison récap */}
                <Separator />
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-md border p-3">
                    <p className="text-xs text-muted-foreground mb-1">Paiement</p>
                    <p className="font-semibold">
                      {(paymentConfig[selectedOrder.payment_status] || paymentConfig.en_attente).label}
                    </p>
                    {selectedOrder.payment_method === 'mobile_money' && (
                      <p className="text-xs text-muted-foreground mt-1">
                        {MOBILE_MONEY_OPERATORS.find(o => o.value === selectedOrder.payment_operator)?.label || 'Mobile Money'}
                        {selectedOrder.payment_reference ? ` — ${selectedOrder.payment_reference}` : ''}
                      </p>
                    )}
                  </div>
                  <div className="rounded-md border p-3">
                    <p className="text-xs text-muted-foreground mb-1">Livraison</p>
                    <p className="font-semibold">{(statusConfig[selectedOrder.status as OrderStatus] || statusConfig.en_attente).label}</p>
                    {selectedOrder.delivery_confirmation_status && (
                      <p className={`text-xs mt-1 ${selectedOrder.delivery_confirmation_status === 'litige' ? 'text-red-500' : 'text-emerald-600'}`}>
                        Client : {selectedOrder.delivery_confirmation_status === 'conforme' ? 'Conforme' : 'Litige signalé'}
                      </p>
                    )}
                  </div>
                </div>

                {/* Validation chain recap */}
                <div className="rounded-md border p-3 text-xs space-y-1">
                  <p className="font-semibold text-sm mb-2">Chaîne de validation</p>
                  <p className={selectedOrder.validation_do_at ? 'text-emerald-600' : 'text-muted-foreground'}>
                    1. DO : {selectedOrder.validation_do_at ? `✓ ${selectedOrder.validation_do_by_name || ''} — ${new Date(selectedOrder.validation_do_at).toLocaleString('fr-FR')}` : 'en attente'}
                  </p>
                  <p className={selectedOrder.validation_ventes_at ? 'text-emerald-600' : 'text-muted-foreground'}>
                    2. Resp. Ventes : {selectedOrder.validation_ventes_at ? `✓ ${selectedOrder.validation_ventes_by_name || ''} — ${new Date(selectedOrder.validation_ventes_at).toLocaleString('fr-FR')}` : 'en attente (après validation DO)'}
                  </p>
                </div>

                {/* Action DO : 1ère validation */}
                {isDO && selectedOrder.status === 'en_attente' && (
                  <Button className="w-full gradient-primary" onClick={() => handleValidateAsDO(selectedOrder)}>
                    <ShieldCheck className="mr-2 h-4 w-4" /> Valider (DO)
                  </Button>
                )}

                {/* Action Resp. Ventes : 2e validation, après DO */}
                {isRespVentes && selectedOrder.status === 'validee_do' && (
                  <Button className="w-full gradient-primary" onClick={() => handleValidateAsVentes(selectedOrder)}>
                    <CheckCircle className="mr-2 h-4 w-4" /> Valider (Ventes) — débloque le paiement
                  </Button>
                )}

                {/* Action logistique : marquer expédiée (après validation Ventes, paiement requis pour pay-before-delivery) */}
                {isLogistics && !isSelfOrderer && (
                  (selectedOrder.status === 'en_preparation' && selectedOrder.payment_status === 'paye') ||
                  (selectedOrder.status === 'validee_ventes')
                ) && (
                  <Button className="w-full gradient-primary" onClick={() => handleMarkShipped(selectedOrder)}>
                    <Send className="mr-2 h-4 w-4" /> Marquer comme expédiée
                  </Button>
                )}

                {/* Action client : payer (si paiement non encore soumis) */}
                {isPayBeforeDelivery
                  && selectedOrder.payment_status === 'en_attente'
                  && !['livree', 'annulee'].includes(selectedOrder.status)
                  && (
                    // PDV et grossiste : peuvent payer dès la création
                    ['point_de_vente', 'client_grossiste'].includes(user?.role ?? '')
                    // commercial_terrain / boutique : seulement après validation ventes
                    || ['validee_ventes', 'en_preparation'].includes(selectedOrder.status)
                  ) && (
                  <Button className="w-full gradient-primary" onClick={() => {
                    setPayOrder(selectedOrder);
                    setPayOperator('orange'); setPayPhone(''); setPayRef('');
                  }}>
                    <CreditCard className="mr-2 h-4 w-4" /> Payer maintenant
                  </Button>
                )}

                {/* Action comptable : valider paiement */}
                {isComptable && selectedOrder.payment_status === 'en_attente_validation' && (
                  <Button className="w-full gradient-primary" onClick={() => setValidatePay(selectedOrder)}>
                    <ShieldCheck className="mr-2 h-4 w-4" /> Valider le paiement (lance la livraison)
                  </Button>
                )}

                {/* Action client : confirmer livraison (les 4 profils self-orderer) */}
                {isSelfOrderer
                  && selectedOrder.status === 'en_livraison'
                  && !selectedOrder.delivery_confirmation_status && (
                  <Button className="w-full gradient-primary" onClick={() => {
                    setConfirmOrder(selectedOrder);
                    setConfirmStatus('conforme'); setConfirmNote(''); setConfirmPhoto(null);
                  }}>
                    <PackageCheck className="mr-2 h-4 w-4" /> Confirmer la réception
                  </Button>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Pop-up paiement Mobile Money */}
      <Dialog open={!!payOrder} onOpenChange={(o) => !o && setPayOrder(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><CreditCard className="h-5 w-5 text-primary" /> Paiement Mobile Money</DialogTitle>
            <DialogDescription>
              Commande {payOrder?.order_number} — Montant : <strong>{payOrder ? formatCFA(payOrder.total) : ''}</strong>.
              Le comptable validera la transaction avant le déclenchement de la livraison.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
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
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayOrder(null)}>
              {canDeferPayment ? 'Plus tard' : 'Annuler'}
            </Button>
            <Button className="gradient-primary" onClick={handleSubmitPayment} disabled={paySubmitting || !payPhone.trim() || !payRef.trim()}>
              {paySubmitting ? 'Envoi…' : 'Soumettre le paiement'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pop-up validation comptable */}
      <Dialog open={!!validatePay} onOpenChange={(o) => !o && setValidatePay(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-primary" /> Valider le paiement</DialogTitle>
            <DialogDescription>
              Confirmez la réception du paiement pour la commande <strong>{validatePay?.order_number}</strong> ({validatePay ? formatCFA(validatePay.total) : ''}).
              La livraison passera automatiquement en préparation.
            </DialogDescription>
          </DialogHeader>
          {validatePay && (
            <div className="space-y-2 rounded-md border p-3 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Opérateur</span><span className="font-medium">{MOBILE_MONEY_OPERATORS.find(o => o.value === validatePay.payment_operator)?.label || '—'}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Numéro</span><span className="font-mono">{validatePay.payment_phone || '—'}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Référence</span><span className="font-mono">{validatePay.payment_reference || '—'}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Soumis le</span><span>{validatePay.payment_submitted_at ? new Date(validatePay.payment_submitted_at).toLocaleString('fr-FR') : '—'}</span></div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setValidatePay(null)}>Annuler</Button>
            <Button className="gradient-primary" onClick={() => validatePay && handleValidatePayment(validatePay)}>
              <CheckCircle className="mr-2 h-4 w-4" /> Confirmer le paiement
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pop-up confirmation livraison */}
      <Dialog open={!!confirmOrder} onOpenChange={(o) => !o && setConfirmOrder(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><PackageCheck className="h-5 w-5 text-primary" /> Confirmer la livraison</DialogTitle>
            <DialogDescription>
              Commande {confirmOrder?.order_number}. Indiquez si la marchandise est conforme ou signalez un litige.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <Button type="button" variant={confirmStatus === 'conforme' ? 'default' : 'outline'} className={confirmStatus === 'conforme' ? 'gradient-primary' : ''} onClick={() => setConfirmStatus('conforme')}>
                <CheckCircle className="mr-2 h-4 w-4" /> Conforme
              </Button>
              <Button type="button" variant={confirmStatus === 'litige' ? 'destructive' : 'outline'} onClick={() => setConfirmStatus('litige')}>
                <AlertOctagon className="mr-2 h-4 w-4" /> Litige
              </Button>
            </div>
            <div className="space-y-2">
              <Label>{confirmStatus === 'litige' ? 'Motif du litige *' : 'Commentaire (optionnel)'}</Label>
              <Textarea value={confirmNote} onChange={e => setConfirmNote(e.target.value)} placeholder={confirmStatus === 'litige' ? 'Décrivez le problème : produit manquant, abîmé, etc.' : 'Tout commentaire pour notre équipe…'} maxLength={500} />
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-2"><Upload className="h-4 w-4" /> Photo justificative (optionnelle)</Label>
              <Input type="file" accept="image/*" onChange={e => setConfirmPhoto(e.target.files?.[0] || null)} />
              {confirmPhoto && <p className="text-xs text-muted-foreground">{confirmPhoto.name}</p>}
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
    </div>
  );
};

export default Orders;
