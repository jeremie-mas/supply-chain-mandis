import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useViewSettings } from '@/hooks/useModuleAccess';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { CAN_DEFER_PAYMENT_ROLES, requiresPaymentBeforeExpedition } from '@/lib/orderFlow';
import { isFieldPartnerRole, isGlobalRole } from '@/lib/roles';
import { PAYS_LIST } from '@/types/auth';
import { logActivity } from '@/lib/activityLogger';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Truck, MapPin, CheckCircle2, Package, AlertTriangle,
  CheckCircle, Send, Upload,
} from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';

type OrderItemDetail = {
  id: string;
  product_name: string;
  quantity: number;
  product_id?: string;
  products?: {
    name: string;
    category: string;
    sous_type?: string | null;
  } | null;
};

type FieldOrder = {
  id: string;
  order_number: string;
  total: number;
  status: string;
  payment_status: string | null;
  created_at: string;
  delivery_confirmation_status: string | null;
  pays_id: string | null;
  order_items?: OrderItemDetail[];
};

type ShipOrder = {
  id: string;
  order_number: string;
  client: string;
  total: number;
  status: string;
  payment_status: string | null;
  created_by_role: string | null;
  created_at: string;
  locality_region: string | null;
  locality_prefecture: string | null;
  locality_name: string | null;
  pays_id: string;
  order_items?: OrderItemDetail[];
};

const formatCFA_del = (n: number) => `${n.toLocaleString()} F CFA`;

/**
 * Classifie une commande selon la nature de ses articles :
 * - 'voucher'  → uniquement des vouchers
 * - 'hardware' → uniquement des décodeurs / kit parabole / matériel physique
 * - 'mixed'    → les deux types mélangés
 * - 'unknown'  → aucun article ou type indéterminé
 */
const classifyOrderType = (items?: OrderItemDetail[]): 'voucher' | 'hardware' | 'mixed' | 'unknown' => {
  if (!items || items.length === 0) return 'unknown';

  let hasVoucher = false;
  let hasHardware = false;

  for (const item of items) {
    const cat = (item.products?.category || '').toLowerCase();
    const name = (item.product_name || '').toLowerCase();
    const sousType = (item.products?.sous_type || '').toLowerCase();

    const isVoucher =
      cat === 'voucher' ||
      cat.includes('voucher') ||
      name.includes('voucher') ||
      sousType.includes('voucher');

    const isHardware =
      cat === 'décodeur' || cat === 'decodeur' || cat === 'kit parabole' || cat === 'parabole' ||
      cat.includes('décodeur') || cat.includes('decodeur') || cat.includes('parabole') || cat.includes('kit') ||
      name.includes('décodeur') || name.includes('decodeur') || name.includes('parabole') || name.includes('kit');

    if (isVoucher) hasVoucher = true;
    else if (isHardware) hasHardware = true;
    else hasHardware = true; // Par défaut les articles non-vouchers sont traités comme hardware
  }

  if (hasVoucher && hasHardware) return 'mixed';
  if (hasVoucher) return 'voucher';
  if (hasHardware) return 'hardware';
  return 'unknown';
};

const renderOrderItemsSummary = (items?: OrderItemDetail[]) => {
  if (!items || items.length === 0) {
    return <span className="text-muted-foreground text-xs italic">Non spécifié</span>;
  }

  const categories = Array.from(new Set(items.map(i => {
    if (i.products?.category) return i.products.category;
    const name = (i.product_name || '').toLowerCase();
    if (name.includes('voucher')) return 'Voucher';
    if (name.includes('décodeur') || name.includes('decodeur')) return 'Décodeur';
    if (name.includes('parabole') || name.includes('kit')) return 'Kit Parabole';
    return 'Article';
  })));

  return (
    <div className="space-y-1 max-w-[280px]">
      <div className="flex flex-wrap gap-1">
        {categories.map((cat, idx) => (
          <Badge
            key={idx}
            variant="outline"
            className={`text-[11px] font-medium px-1.5 py-0 ${
              cat === 'Décodeur' ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300' :
              cat === 'Kit Parabole' ? 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950 dark:text-cyan-300' :
              cat === 'Voucher' ? 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300' :
              'bg-muted text-foreground'
            }`}
          >
            {cat}
          </Badge>
        ))}
      </div>
      <p className="text-xs text-muted-foreground line-clamp-2" title={items.map(i => `${i.product_name} (x${i.quantity})`).join(', ')}>
        {items.map(i => `${i.product_name}${i.quantity > 1 ? ` (x${i.quantity})` : ''}`).join(', ')}
      </p>
    </div>
  );
};

const Deliveries = () => {
  const { selectedPaysId, user } = useAuth();
  const { isColumnVisible: v } = useViewSettings('deliveries');
  const { toast } = useToast();
  const navigate = useNavigate();
  const isSelfOrderer = isFieldPartnerRole(user?.role);

  // Séparation des responsabilités logistiques :
  // - responsable_ventes   → expédition des commandes VOUCHERS uniquement
  // - responsable_logistique → expédition des commandes DÉCODEURS & KIT PARABOLE uniquement
  // - rôles globaux (admin, manager_general, directeur_operations) → accès total
  const isVentesLogistique = user?.role === 'responsable_ventes';
  const isPhysicalLogistique = user?.role === 'responsable_logistique';
  const isGlobal = isGlobalRole(user?.role);
  const isLogistiqueManager = isVentesLogistique || isPhysicalLogistique || isGlobal;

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

  const fetchFieldOrders = async () => {
    if (!user) return;
    setFieldLoading(true);
    const { data } = await supabase
      .from('orders')
      .select('id, order_number, total, status, payment_status, created_at, delivery_confirmation_status, pays_id, order_items(id, product_name, quantity, product_id, products(name, category, sous_type))')
      .eq('created_by', user.id)
      .order('created_at', { ascending: false });
    setFieldOrders((data as unknown as FieldOrder[]) || []);
    setFieldLoading(false);
  };

  const fetchShipOrders = async () => {
    setShipLoading(true);
    // Validations DO/Ventes optionnelles : la logistique voit aussi les
    // commandes non encore validées (en_attente, validee_do).
    let query = supabase
      .from('orders')
      .select('id, order_number, client, total, status, payment_status, created_by_role, created_at, locality_region, locality_prefecture, locality_name, pays_id, order_items(id, product_name, quantity, product_id, products(name, category, sous_type))')
      .in('status', ['en_attente', 'validee_do', 'validee_ventes', 'en_preparation', 'en_livraison', 'livree'])
      .neq('status', 'annulee')
      .order('created_at', { ascending: false });
    if (selectedPaysId !== 'all') query = query.eq('pays_id', selectedPaysId);
    const { data } = await query;
    setShipOrders((data as unknown as ShipOrder[]) || []);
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
    if (isSelfOrderer) return;
    fetchShipOrders();
    const ch = supabase.channel('deliveries-admin')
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
    if (confirmStatus === 'conforme') {
      updates.status = 'livree';

      // ── Enregistrement automatique des mouvements de stock (Sortie) ──
      const { data: orderItems } = await supabase
        .from('order_items')
        .select('*')
        .eq('order_id', confirmOrder.id);

      const paysId = confirmOrder.pays_id || user?.paysId || 'ci';
      const userName = user ? `${user.firstName} ${user.lastName}` : 'Client / Livreur';

      if (orderItems && orderItems.length > 0) {
        const { data: allProds } = await supabase.from('products').select('id, name, reference');
        for (const item of orderItems) {
          const prodId = item.product_id || allProds?.find(p => p.name.toLowerCase() === item.product_name.toLowerCase() || item.product_name.toLowerCase().includes(p.name.toLowerCase()))?.id;
          if (prodId) {
            // Mouvement de sortie de stock
            await supabase.from('stock_movements').insert({
              product_id: prodId,
              type: 'sortie',
              quantite: item.quantity,
              unite: 'pièce',
              raison: `Livraison commande ${confirmOrder.order_number}`,
              user_name: userName,
              pays_id: paysId,
            });

            // Décrémentation de la quantité en stock
            const { data: existingStock } = await supabase
              .from('stock')
              .select('id, quantite')
              .eq('product_id', prodId)
              .eq('pays_id', paysId)
              .maybeSingle();

            if (existingStock) {
              await supabase
                .from('stock')
                .update({ quantite: Math.max(0, existingStock.quantite - item.quantity) })
                .eq('id', existingStock.id);
            }
          }
        }
      }
    }
    await supabase.from('orders').update(updates).eq('id', confirmOrder.id);
    setConfirmSubmitting(false);

    logActivity({
      module: 'deliveries',
      action: confirmStatus === 'conforme' ? 'update' : 'cancel',
      entity_id: confirmOrder.id,
      entity_label: `Livraison ${confirmOrder.order_number} (${confirmStatus})`,
      pays_id: confirmOrder.pays_id,
      user,
    });

    const mustPay = canDeferPayment && confirmStatus === 'conforme';
    setConfirmOrder(null);
    setConfirmNote('');
    setConfirmPhoto(null);
    setConfirmStatus('conforme');
    await fetchFieldOrders();
    // Commercial terrain et boutique : redirection vers module Paiements après livraison
    if (mustPay) {
      navigate('/dashboard/payments');
    }
  };

  const handleExpedier = async () => {
    if (!expedierOrder) return;
    // Garde-fou périmètre de rôle :
    // - responsable_ventes gère uniquement l'expédition des vouchers
    // - responsable_logistique gère uniquement l'expédition des décodeurs et kits parabole
    if (isVentesLogistique && classifyOrderType(expedierOrder.order_items) === 'hardware') {
      toast({
        title: 'Action non autorisée',
        description: 'Le responsable des ventes gère uniquement l\'expédition des vouchers.',
        variant: 'destructive',
      });
      return;
    }
    if (isPhysicalLogistique && classifyOrderType(expedierOrder.order_items) === 'voucher') {
      toast({
        title: 'Action non autorisée',
        description: 'Le responsable logistique gère uniquement l\'expédition des décodeurs et kits parabole.',
        variant: 'destructive',
      });
      return;
    }

    // Garde-fou : PDV / grossiste doivent avoir payé avant expédition.
    if (requiresPaymentBeforeExpedition(expedierOrder.created_by_role) && expedierOrder.payment_status !== 'paye') {
      toast({ title: 'Paiement requis', description: 'Cette commande doit être payée avant son expédition.', variant: 'destructive' });
      return;
    }
    setExpedierSubmitting(true);

    const updateData: Record<string, any> = { status: 'en_livraison' };
    if (selectedTransporter.trim()) {
      updateData.shipment_transporter = selectedTransporter.trim();
      updateData.shipped_at = new Date().toISOString();
      updateData.shipped_by = user?.id || null;
    }

    let { error } = await supabase.from('orders').update(updateData as any).eq('id', expedierOrder.id);

    // Fallback si la base Supabase distante n'a pas encore les colonnes de transporteur
    if (error) {
      const fallback = await supabase.from('orders').update({ status: 'en_livraison' }).eq('id', expedierOrder.id);
      error = fallback.error;
    }

    setExpedierSubmitting(false);
    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }

    logActivity({
      module: 'deliveries',
      action: 'status_change',
      entity_id: expedierOrder.id,
      entity_label: `Expédition ${expedierOrder.order_number}`,
      pays_id: expedierOrder.pays_id,
      user,
    });

    toast({ title: 'Commande expédiée', description: `${expedierOrder.order_number} — Statut mis à jour en livraison.` });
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
          <div className="space-y-3">
            <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">En livraison — à confirmer</p>
            {toConfirm.map(o => (
              <Card key={o.id} className="border-cyan-200 bg-cyan-50/30 dark:border-cyan-800 dark:bg-cyan-950/20">
                <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <p className="font-mono font-semibold text-sm">{o.order_number}</p>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-cyan-100 text-cyan-700">
                        <Truck className="h-3 w-3" /> En livraison
                      </span>
                    </div>
                    <div>{renderOrderItemsSummary(o.order_items)}</div>
                  </div>
                  <div className="text-right space-y-1 self-end sm:self-center">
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
          <div className="space-y-3">
            <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Historique — Livrées</p>
            {confirmed.map(o => (
              <Card key={o.id} className="opacity-80 hover:opacity-100 transition-opacity">
                <CardContent className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-1">
                    <p className="font-mono text-sm font-medium">{o.order_number}</p>
                    <div>{renderOrderItemsSummary(o.order_items)}</div>
                  </div>
                  <div className="flex items-center gap-3 self-end sm:self-center">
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

      </div>
    );
  }
  // ── Fin vue terrain ──────────────────────────────────────────────────────────

  // ── Vue logistique : expédition des commandes ─────────────────────────────
  if (isLogistiqueManager) {
    // Statuts « avant expédition » (validations DO/Ventes optionnelles).
    const PRESHIP_STATUSES = ['en_attente', 'validee_do', 'validee_ventes', 'en_preparation'];

    /**
     * Filtre de type commande selon le rôle :
     * - responsable_ventes  → vouchers uniquement
     * - responsable_logistique → hardware (décodeurs, kits parabole) uniquement
     * - global (admin/MG/DO) → tout voir
     */
    const orderTypeFilter = (o: ShipOrder): boolean => {
      if (isGlobal) return true; // Les admins voient tout
      const type = classifyOrderType(o.order_items);
      if (isVentesLogistique) {
        // Responsable ventes : uniquement vouchers (et commandes de type inconnu par sécurité)
        return type === 'voucher' || type === 'mixed';
      }
      if (isPhysicalLogistique) {
        // Responsable logistique : uniquement hardware (décodeurs, kits parabole)
        return type === 'hardware' || type === 'mixed' || type === 'unknown';
      }
      return true;
    };

    const toShip = shipOrders.filter(o => {
      if (!PRESHIP_STATUSES.includes(o.status)) return false;
      if (!orderTypeFilter(o)) return false;
      // PDV / grossiste : paiement requis avant expédition ; commercial / boutique : non.
      if (requiresPaymentBeforeExpedition(o.created_by_role)) return o.payment_status === 'paye';
      return true;
    });
    const inTransit = shipOrders.filter(o => o.status === 'en_livraison' && orderTypeFilter(o));
    const delivered = shipOrders.filter(o => o.status === 'livree' && orderTypeFilter(o));

    const formatLocality = (o: ShipOrder) => {
      const parts = [o.locality_region, o.locality_prefecture, o.locality_name].filter(Boolean);
      return parts.join(' › ') || '—';
    };

    // Titre et description selon le rôle
    const pageTitle = isVentesLogistique
      ? 'Expédition des Vouchers'
      : isPhysicalLogistique
        ? 'Expédition des Décodeurs & Kits Parabole'
        : 'Expédition des Commandes';
    const pageDesc = isVentesLogistique
      ? 'Gérez l\'expédition des commandes de vouchers'
      : isPhysicalLogistique
        ? 'Gérez l\'expédition des décodeurs et kits parabole'
        : 'Traitez les commandes prêtes à être expédiées';

    return (
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold text-foreground">{pageTitle}</h1>
            <p className="text-muted-foreground">{pageDesc}</p>
          </div>
          {/* Badge indiquant le périmètre produit géré */}
          {(isVentesLogistique || isPhysicalLogistique) && (
            <div className="flex items-center gap-2">
              {isVentesLogistique && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                  <Package className="h-3.5 w-3.5" />
                  Périmètre : Vouchers uniquement
                </span>
              )}
              {isPhysicalLogistique && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  <Package className="h-3.5 w-3.5" />
                  Périmètre : Décodeurs &amp; Kits Parabole
                </span>
              )}
            </div>
          )}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {v('kpi_en_cours') && (
            <Card><CardContent className="p-4 flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/10"><Package className="h-5 w-5 text-amber-500" /></div>
              <div><p className="text-xl font-bold">{toShip.length}</p><p className="text-xs text-muted-foreground">À expédier</p></div>
            </CardContent></Card>
          )}
          {v('kpi_livrees') && (
            <Card><CardContent className="p-4 flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-blue-500/10"><Truck className="h-5 w-5 text-blue-500" /></div>
              <div><p className="text-xl font-bold">{inTransit.length}</p><p className="text-xs text-muted-foreground">En transit</p></div>
            </CardContent></Card>
          )}
          {v('kpi_conformes') && (
            <Card><CardContent className="p-4 flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-500/10"><CheckCircle2 className="h-5 w-5 text-emerald-500" /></div>
              <div><p className="text-xl font-bold">{delivered.length}</p><p className="text-xs text-muted-foreground">Livrées</p></div>
            </CardContent></Card>
          )}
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
                        {v('order_number') && <TableHead>N° Commande</TableHead>}
                        {v('client') && <TableHead>Client</TableHead>}
                        {v('products') && <TableHead>Catégorie & Produits</TableHead>}
                        {v('locality') && <TableHead>Localité</TableHead>}
                        {v('total') && <TableHead className="text-right">Montant</TableHead>}
                        {v('date') && <TableHead>Date</TableHead>}
                        {v('status') && <TableHead>Statut</TableHead>}
                        {v('btn_confirmer') && <TableHead></TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {toShip.map(o => (
                        <TableRow key={o.id}>
                          {v('order_number') && <TableCell className="font-mono font-semibold text-sm">{o.order_number}</TableCell>}
                          {v('client') && <TableCell className="font-medium">{o.client}</TableCell>}
                          {v('products') && <TableCell>{renderOrderItemsSummary(o.order_items)}</TableCell>}
                          {v('locality') && <TableCell className="text-sm text-muted-foreground">{formatLocality(o)}</TableCell>}
                          {v('total') && <TableCell className="text-right font-semibold">{formatCFA_del(o.total)}</TableCell>}
                          {v('date') && (
                            <TableCell className="text-sm text-muted-foreground">
                              {new Date(o.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                            </TableCell>
                          )}
                          {v('status') && (
                            <TableCell>
                              <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-200 text-xs">
                                {o.status === 'en_attente' ? 'À valider' : o.status === 'validee_do' ? 'Validée DO' : o.status === 'validee_ventes' ? 'Validée' : 'En préparation'}
                                {o.payment_status === 'paye' ? ' • payée' : ''}
                              </Badge>
                            </TableCell>
                          )}
                          {v('btn_confirmer') && (
                            <TableCell>
                              <Button size="sm" className="gradient-primary" onClick={() => { setExpedierOrder(o); setSelectedTransporter(''); }}>
                                <Send className="mr-1.5 h-3.5 w-3.5" /> Expédier
                              </Button>
                            </TableCell>
                          )}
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
                        {v('order_number') && <TableHead>N° Commande</TableHead>}
                        {v('client') && <TableHead>Client</TableHead>}
                        {v('products') && <TableHead>Catégorie & Produits</TableHead>}
                        {v('locality') && <TableHead>Localité</TableHead>}
                        {v('total') && <TableHead className="text-right">Montant</TableHead>}
                        {v('date') && <TableHead>Date</TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {inTransit.map(o => (
                        <TableRow key={o.id}>
                          {v('order_number') && <TableCell className="font-mono font-semibold text-sm">{o.order_number}</TableCell>}
                          {v('client') && <TableCell className="font-medium">{o.client}</TableCell>}
                          {v('products') && <TableCell>{renderOrderItemsSummary(o.order_items)}</TableCell>}
                          {v('locality') && <TableCell className="text-sm text-muted-foreground">{formatLocality(o)}</TableCell>}
                          {v('total') && <TableCell className="text-right font-semibold">{formatCFA_del(o.total)}</TableCell>}
                          {v('date') && (
                            <TableCell className="text-sm text-muted-foreground">
                              {new Date(o.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                            </TableCell>
                          )}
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
                        {v('order_number') && <TableHead>N° Commande</TableHead>}
                        {v('client') && <TableHead>Client</TableHead>}
                        {v('products') && <TableHead>Catégorie & Produits</TableHead>}
                        {v('locality') && <TableHead>Localité</TableHead>}
                        {v('total') && <TableHead className="text-right">Montant</TableHead>}
                        {v('date') && <TableHead>Date</TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {delivered.map(o => (
                        <TableRow key={o.id}>
                          {v('order_number') && <TableCell className="font-mono font-semibold text-sm">{o.order_number}</TableCell>}
                          {v('client') && <TableCell className="font-medium">{o.client}</TableCell>}
                          {v('products') && <TableCell>{renderOrderItemsSummary(o.order_items)}</TableCell>}
                          {v('locality') && <TableCell className="text-sm text-muted-foreground">{formatLocality(o)}</TableCell>}
                          {v('total') && <TableCell className="text-right font-semibold">{formatCFA_del(o.total)}</TableCell>}
                          {v('date') && (
                            <TableCell className="text-sm text-muted-foreground">
                              {new Date(o.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                            </TableCell>
                          )}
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
                <Input value={selectedTransporter} onChange={event => setSelectedTransporter(event.target.value)} placeholder="Nom du transporteur" />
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

  // ── Vue administration : livraisons expédiées (lecture seule) ─────────────
  {
    const PRESHIP_STATUSES = ['en_attente', 'validee_do', 'validee_ventes', 'en_preparation'];
    const toShip = shipOrders.filter(o => PRESHIP_STATUSES.includes(o.status));
    const inTransit = shipOrders.filter(o => o.status === 'en_livraison');
    const delivered = shipOrders.filter(o => o.status === 'livree');
    const formatLocality = (o: ShipOrder) =>
      [o.locality_region, o.locality_prefecture, o.locality_name].filter(Boolean).join(' › ') || '—';

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Suivi des Livraisons</h1>
          <p className="text-muted-foreground">Vue d'ensemble des expéditions en cours et des livraisons</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {v('kpi_en_cours') && (
            <Card><CardContent className="p-4 flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/10"><Package className="h-5 w-5 text-amber-500" /></div>
              <div><p className="text-xl font-bold">{toShip.length}</p><p className="text-xs text-muted-foreground">À expédier</p></div>
            </CardContent></Card>
          )}
          {v('kpi_livrees') && (
            <Card><CardContent className="p-4 flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-blue-500/10"><Truck className="h-5 w-5 text-blue-500" /></div>
              <div><p className="text-xl font-bold">{inTransit.length}</p><p className="text-xs text-muted-foreground">En transit</p></div>
            </CardContent></Card>
          )}
          {v('kpi_conformes') && (
            <Card><CardContent className="p-4 flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-500/10"><CheckCircle2 className="h-5 w-5 text-emerald-500" /></div>
              <div><p className="text-xl font-bold">{delivered.length}</p><p className="text-xs text-muted-foreground">Livrées</p></div>
            </CardContent></Card>
          )}
        </div>

        <Tabs defaultValue={toShip.length > 0 ? "to_ship" : "in_transit"} className="space-y-4">
          <TabsList>
            <TabsTrigger value="to_ship">À expédier ({toShip.length})</TabsTrigger>
            <TabsTrigger value="in_transit">En transit ({inTransit.length})</TabsTrigger>
            <TabsTrigger value="delivered">Livrées ({delivered.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="to_ship">
            <Card>
              <CardContent className="p-0 overflow-x-auto">
                {shipLoading ? (
                  <div className="text-center py-8 text-muted-foreground">Chargement...</div>
                ) : toShip.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Package className="h-12 w-12 mx-auto mb-3 opacity-40" />
                    <p>Aucune commande en attente d'expédition.</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {v('order_number') && <TableHead>N° Commande</TableHead>}
                        {v('client') && <TableHead>Client</TableHead>}
                        {v('products') && <TableHead>Catégorie & Produits</TableHead>}
                        {v('locality') && <TableHead>Localité</TableHead>}
                        {v('total') && <TableHead className="text-right">Montant</TableHead>}
                        {v('date') && <TableHead>Date</TableHead>}
                        {v('status') && <TableHead>Statut</TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {toShip.map(o => (
                        <TableRow key={o.id}>
                          {v('order_number') && <TableCell className="font-mono font-semibold text-sm">{o.order_number}</TableCell>}
                          {v('client') && <TableCell className="font-medium">{o.client}</TableCell>}
                          {v('products') && <TableCell>{renderOrderItemsSummary(o.order_items)}</TableCell>}
                          {v('locality') && <TableCell className="text-sm text-muted-foreground">{formatLocality(o)}</TableCell>}
                          {v('total') && <TableCell className="text-right font-semibold">{formatCFA_del(o.total)}</TableCell>}
                          {v('date') && (
                            <TableCell className="text-sm text-muted-foreground">
                              {new Date(o.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                            </TableCell>
                          )}
                          {v('status') && (
                            <TableCell>
                              <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-200 text-xs">
                                {o.status === 'en_preparation' ? 'En préparation' : 'À préparer'}
                              </Badge>
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="in_transit">
            <Card>
              <CardContent className="p-0 overflow-x-auto">
                {shipLoading ? (
                  <div className="text-center py-8 text-muted-foreground">Chargement...</div>
                ) : inTransit.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Truck className="h-12 w-12 mx-auto mb-3 opacity-40" />
                    <p>Aucune livraison en transit.</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {v('order_number') && <TableHead>N° Commande</TableHead>}
                        {v('client') && <TableHead>Client</TableHead>}
                        {v('products') && <TableHead>Catégorie & Produits</TableHead>}
                        {v('locality') && <TableHead>Localité</TableHead>}
                        {v('total') && <TableHead className="text-right">Montant</TableHead>}
                        {v('date') && <TableHead>Date</TableHead>}
                        {v('status') && <TableHead>Statut</TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {inTransit.map(o => (
                        <TableRow key={o.id}>
                          {v('order_number') && <TableCell className="font-mono font-semibold text-sm">{o.order_number}</TableCell>}
                          {v('client') && <TableCell className="font-medium">{o.client}</TableCell>}
                          {v('products') && <TableCell>{renderOrderItemsSummary(o.order_items)}</TableCell>}
                          {v('locality') && <TableCell className="text-sm text-muted-foreground">{formatLocality(o)}</TableCell>}
                          {v('total') && <TableCell className="text-right font-semibold">{formatCFA_del(o.total)}</TableCell>}
                          {v('date') && (
                            <TableCell className="text-sm text-muted-foreground">
                              {new Date(o.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                            </TableCell>
                          )}
                          {v('status') && (
                            <TableCell>
                              <Badge variant="outline" className="bg-blue-500/10 text-blue-600 border-blue-200 text-xs">
                                En transit
                              </Badge>
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="delivered">
            <Card>
              <CardContent className="p-0 overflow-x-auto">
                {delivered.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <CheckCircle2 className="h-12 w-12 mx-auto mb-3 opacity-40" />
                    <p>Aucune livraison confirmée.</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {v('order_number') && <TableHead>N° Commande</TableHead>}
                        {v('client') && <TableHead>Client</TableHead>}
                        {v('products') && <TableHead>Catégorie & Produits</TableHead>}
                        {v('locality') && <TableHead>Localité</TableHead>}
                        {v('total') && <TableHead className="text-right">Montant</TableHead>}
                        {v('date') && <TableHead>Date</TableHead>}
                        {v('status') && <TableHead>Statut</TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {delivered.map(o => (
                        <TableRow key={o.id}>
                          {v('order_number') && <TableCell className="font-mono font-semibold text-sm">{o.order_number}</TableCell>}
                          {v('client') && <TableCell className="font-medium">{o.client}</TableCell>}
                          {v('products') && <TableCell>{renderOrderItemsSummary(o.order_items)}</TableCell>}
                          {v('locality') && <TableCell className="text-sm text-muted-foreground">{formatLocality(o)}</TableCell>}
                          {v('total') && <TableCell className="text-right font-semibold">{formatCFA_del(o.total)}</TableCell>}
                          {v('date') && (
                            <TableCell className="text-sm text-muted-foreground">
                              {new Date(o.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                            </TableCell>
                          )}
                          {v('status') && (
                            <TableCell>
                              <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-200 text-xs">
                                Livrée
                              </Badge>
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    );
  }

  // Tous les cas sont couverts par les early returns ci-dessus.
  return null;
};

export default Deliveries;
