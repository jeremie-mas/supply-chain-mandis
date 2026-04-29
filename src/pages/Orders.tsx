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
import { ShoppingCart, Search, Plus, Clock, CheckCircle, AlertTriangle, XCircle, Truck, Eye, Package } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Tables } from '@/integrations/supabase/types';

type OrderRow = Tables<'orders'>;
type OrderItemRow = Tables<'order_items'>;
type ProductRow = Tables<'products'>;

interface OrderWithItems extends OrderRow {
  order_items: OrderItemRow[];
}

type OrderStatus = 'en_attente' | 'validee' | 'en_preparation' | 'en_livraison' | 'livree' | 'annulee';

const formatCFA = (amount: number) => `${amount.toLocaleString()} F CFA`;

const statusConfig: Record<OrderStatus, { label: string; icon: React.ElementType; className: string }> = {
  en_attente: { label: 'En attente', icon: Clock, className: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400' },
  validee: { label: 'Validée', icon: CheckCircle, className: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400' },
  en_preparation: { label: 'En préparation', icon: Package, className: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-400' },
  en_livraison: { label: 'En livraison', icon: Truck, className: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-400' },
  livree: { label: 'Livrée', icon: CheckCircle, className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400' },
  annulee: { label: 'Annulée', icon: XCircle, className: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400' },
};

const paymentConfig: Record<string, { label: string; className: string }> = {
  en_attente: { label: 'En attente', className: 'bg-amber-100 text-amber-700' },
  paye: { label: 'Payé', className: 'bg-emerald-100 text-emerald-700' },
  partiel: { label: 'Partiel', className: 'bg-orange-100 text-orange-700' },
};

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

  const fetchOrders = async () => {
    setLoading(true);
    let query = supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false });
    if (selectedPaysId !== 'all') query = query.eq('pays_id', selectedPaysId);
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

  useEffect(() => { fetchOrders(); fetchProducts(); }, [selectedPaysId]);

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
    if (!newClient || newItems.some(i => !i.product_id || i.quantity <= 0)) return;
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
    const { data: order, error } = await supabase.from('orders').insert({ order_number: orderNumber, client: newClient, client_type: newClientType, total, pays_id: paysId }).select().single();
    if (error || !order) { toast({ title: 'Erreur', description: error?.message || 'Erreur création', variant: 'destructive' }); return; }
    const { error: itemsError } = await supabase.from('order_items').insert(itemsToInsert.map(i => ({ ...i, order_id: order.id })));
    if (itemsError) { toast({ title: 'Erreur articles', description: itemsError.message, variant: 'destructive' }); return; }
    toast({ title: 'Commande créée', description: `${orderNumber} — ${formatCFA(total)}` });
    setNewOrderOpen(false);
    setNewClient('');
    setNewItems([{ product_id: '', quantity: 1 }]);
    fetchOrders();
  };

  const handleValidateOrder = async (order: OrderWithItems) => {
    const { error } = await supabase.from('orders').update({ status: 'validee' }).eq('id', order.id);
    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); }
    else { toast({ title: 'Commande validée', description: `${order.order_number} — Le stock a été automatiquement décrémenté.` }); setSelectedOrder(null); fetchOrders(); }
  };

  const v = isColumnVisible;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Gestion des Commandes</h1>
          <p className="text-muted-foreground">Suivi et gestion de toutes les commandes</p>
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
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setNewOrderOpen(false)}>Annuler</Button>
              <Button className="gradient-primary" onClick={handleCreateOrder} disabled={!newClient || newItems.some(i => !i.product_id)}>Créer</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats */}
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
            <Table>
              <TableHeader>
                <TableRow>
                  {v('order_number') && <TableHead>N° Commande</TableHead>}
                  {v('client') && <TableHead>Client</TableHead>}
                  {v('client_type') && <TableHead>Type</TableHead>}
                  {v('status') && <TableHead>Statut</TableHead>}
                  {v('payment_status') && <TableHead>Paiement</TableHead>}
                  {v('total') && <TableHead className="text-right">Montant</TableHead>}
                  <TableHead>Date</TableHead>
                  {v('pays_id') && <TableHead>Pays</TableHead>}
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredOrders.map(order => {
                  const sc = statusConfig[order.status as OrderStatus] || statusConfig.en_attente;
                  const pc = paymentConfig[order.payment_status] || paymentConfig.en_attente;
                  return (
                    <TableRow key={order.id} className="cursor-pointer" onClick={() => setSelectedOrder(order)}>
                      {v('order_number') && <TableCell className="font-mono font-medium">{order.order_number}</TableCell>}
                      {v('client') && <TableCell className="font-medium">{order.client}</TableCell>}
                      {v('client_type') && <TableCell><Badge variant="outline">{order.client_type === 'grossiste' ? 'Grossiste' : 'Boutique'}</Badge></TableCell>}
                      {v('status') && <TableCell><span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${sc.className}`}><sc.icon className="h-3 w-3" />{sc.label}</span></TableCell>}
                      {v('payment_status') && <TableCell><span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${pc.className}`}>{pc.label}</span></TableCell>}
                      {v('total') && <TableCell className="text-right font-semibold">{formatCFA(order.total)}</TableCell>}
                      <TableCell className="text-muted-foreground text-sm">{new Date(order.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}</TableCell>
                      {v('pays_id') && <TableCell><Badge variant="outline">{PAYS_LIST.find(p => p.id === order.pays_id)?.code || '—'}</Badge></TableCell>}
                      <TableCell><Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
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
                {selectedOrder.status === 'en_attente' && (
                  <Button className="w-full gradient-primary" onClick={() => handleValidateOrder(selectedOrder)}>
                    <CheckCircle className="mr-2 h-4 w-4" /> Valider la commande
                  </Button>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default Orders;
