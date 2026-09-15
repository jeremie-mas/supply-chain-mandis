import { useState, useEffect, useRef } from 'react';
import * as XLSX from 'xlsx';
import { useAuth } from '@/contexts/AuthContext';
import { PAYS_LIST } from '@/types/auth';
import { CLIENT_ROLES, isVoucherManager } from '@/lib/roles';
import { logActivity } from '@/lib/activityLogger';
import { getStockAlert } from '@/lib/stockAlerts';
import VouchersAdmin from '@/components/vouchers/VouchersAdmin';
import DecodersList from '@/components/decoders/DecodersList';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { useViewSettings } from '@/hooks/useModuleAccess';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { BoxIcon, Search, Plus, ArrowUpRight, ArrowDownRight, AlertTriangle, Package, TrendingDown, RefreshCw, Upload, Sliders } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Tables } from '@/integrations/supabase/types';

type StockRow = Tables<'stock'>;
type ProductRow = Tables<'products'>;
type MovementRow = Tables<'stock_movements'>;

interface StockWithProduct extends StockRow {
  products: ProductRow;
}

interface MovementWithProduct extends MovementRow {
  products: ProductRow;
}

type ReceivedItem = { product_id: string; product_name: string; quantity: number };

const Inventory = () => {
  const { selectedPaysId, user } = useAuth();
  const { toast } = useToast();
  const { isColumnVisible: v } = useViewSettings('inventory');
  const [stockItems, setStockItems] = useState<StockWithProduct[]>([]);
  const [movements, setMovements] = useState<MovementWithProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [rlsBlocked, setRlsBlocked] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const isSelfOrderer = !!user && CLIENT_ROLES.includes(user.role);
  const showDecoders = isVoucherManager(user?.role) || user?.role === 'responsable_logistique';
  const showVouchers = isVoucherManager(user?.role);
  const canEditThreshold = !isSelfOrderer && !!user && [
    'administrateur',
    'manager_general',
    'directeur_operations',
    'responsable_logistique',
    'responsable_operations_pays',
  ].includes(user.role);

  const [importing, setImporting] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);
  const [receivedStock, setReceivedStock] = useState<ReceivedItem[]>([]);
  const [movementOpen, setMovementOpen] = useState(false);
  const [mvtProduct, setMvtProduct] = useState('');
  const [mvtType, setMvtType] = useState<'entree' | 'sortie'>('entree');
  const [mvtQuantite, setMvtQuantite] = useState('');
  const [mvtRaison, setMvtRaison] = useState('');
  const [voucherCount, setVoucherCount] = useState(0);
  const [allProducts, setAllProducts] = useState<ProductRow[]>([]);
  const [activeTab, setActiveTab] = useState('inventory');
  const [mvtFilter, setMvtFilter] = useState<'all' | 'entree' | 'sortie'>('all');
  const [mvtSearch, setMvtSearch] = useState('');

  // Modification du seuil d'alerte
  const [thresholdOpen, setThresholdOpen] = useState(false);
  const [selectedStockItem, setSelectedStockItem] = useState<StockWithProduct | null>(null);
  const [newThreshold, setNewThreshold] = useState<string>('');
  const [updatingThreshold, setUpdatingThreshold] = useState(false);


  const getPaysName = (id: string) => PAYS_LIST.find(p => p.id === id)?.nom || id;

  const fetchData = async () => {
    setLoading(true);
    setRlsBlocked(false);
    let stockQuery = supabase.from('stock').select('*, products(*)').order('quantite', { ascending: true });
    if (selectedPaysId !== 'all') stockQuery = stockQuery.eq('pays_id', selectedPaysId);
    const { data: stockData, error: stockError } = await stockQuery;

    if (stockError) {
      if (stockError.code === '42501' || stockError.message?.includes('permission') || stockError.message?.includes('policy')) {
        setRlsBlocked(true);
      } else {
        toast({ title: 'Erreur stock', description: stockError.message, variant: 'destructive' });
      }
      setStockItems([]);
      setLoading(false);
      return;
    }

    // Tous les produits du catalogue (pour l'enregistrement et l'affichage des mouvements)
    const { data: prodData } = await supabase.from('products').select('*').order('name');
    setAllProducts((prodData as ProductRow[]) || []);

    let mvtQuery = supabase.from('stock_movements').select('*, products(*)').order('created_at', { ascending: false }).limit(100);
    if (selectedPaysId !== 'all') mvtQuery = mvtQuery.eq('pays_id', selectedPaysId);
    const { data: mvtData, error: mvtErr } = await mvtQuery;

    let movementsList: MovementWithProduct[] = [];
    if (mvtData && !mvtErr && mvtData.length > 0) {
      movementsList = (mvtData as any[]).map(m => ({
        ...m,
        products: m.products || prodData?.find(p => p.id === m.product_id) || { name: 'Produit', reference: '', category: '', unite: m.unite },
      }));
    } else {
      // Fallback si la relation imbriquée products(*) a rencontré un souci
      let rawQuery = supabase.from('stock_movements').select('*').order('created_at', { ascending: false }).limit(100);
      if (selectedPaysId !== 'all') rawQuery = rawQuery.eq('pays_id', selectedPaysId);
      const { data: rawMvts } = await rawQuery;
      if (rawMvts) {
        movementsList = rawMvts.map(m => ({
          ...m,
          products: prodData?.find(p => p.id === m.product_id) || { name: 'Produit', reference: '', category: '', unite: m.unite },
        })) as any[];
      }
    }

    // Le vrai stock de vouchers = vouchers disponibles dans la table vouchers
    // (RLS peut bloquer pour les non-gestionnaires de vouchers — on ignore silencieusement)
    const { count: vCount, error: vErr } = await supabase
      .from('vouchers').select('id', { count: 'exact', head: true }).eq('status', 'disponible');
    if (!vErr) setVoucherCount(vCount || 0);

    const safeStockList: StockWithProduct[] = ((stockData as any[]) || []).map(s => {
      const product = s.products || (prodData as ProductRow[])?.find(p => p.id === s.product_id) || {
        id: s.product_id,
        name: 'Produit',
        reference: 'REF',
        category: 'Décodeur',
        unite: 'pièce',
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        pays_id: null,
        description: null,
        prix_achat: 0,
        prix_vente: 0,
        colisage: null,
        sous_type: null,
        voucher_formule: null,
      };
      return { ...s, products: product };
    });

    setStockItems(safeStockList);
    setMovements(movementsList);
    setLoading(false);
  };

  const fetchReceivedStock = async () => {
    if (!user) return;
    setLoading(true);
    const { data: orders } = await supabase
      .from('orders')
      .select('id, order_items(product_id, product_name, quantity)')
      .eq('created_by', user.id)
      .eq('status', 'livree')
      .eq('delivery_confirmation_status', 'conforme');
    const map = new Map<string, ReceivedItem>();
    for (const o of (orders || [])) {
      for (const item of ((o as any).order_items || [])) {
        const prev = map.get(item.product_id);
        if (prev) prev.quantity += item.quantity;
        else map.set(item.product_id, { product_id: item.product_id, product_name: item.product_name, quantity: item.quantity });
      }
    }
    setReceivedStock(Array.from(map.values()));
    setLoading(false);
  };

  useEffect(() => {
    if (isSelfOrderer) fetchReceivedStock();
    else fetchData();
  }, [selectedPaysId, user?.id]);

  // Realtime subscription for stock and movements changes
  useEffect(() => {
    const channel = supabase.channel('stock-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stock' }, () => fetchData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stock_movements' }, () => fetchData())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [selectedPaysId]);

  const filteredStock = stockItems.filter(s => {
    const p = s.products;
    if (!p) return false;
    const matchSearch = (p.name || '').toLowerCase().includes(search.toLowerCase()) || (p.reference || '').toLowerCase().includes(search.toLowerCase());
    const matchCat = categoryFilter === 'all' || p.category === categoryFilter;
    return matchSearch && matchCat;
  });

  const filteredMovements = movements.filter(m => {
    const matchType = mvtFilter === 'all' || m.type === mvtFilter;
    const prodName = m.products?.name || '';
    const ref = m.products?.reference || '';
    const raison = m.raison || '';
    const uName = m.user_name || '';
    const matchSearch = !mvtSearch.trim() ||
      prodName.toLowerCase().includes(mvtSearch.toLowerCase()) ||
      ref.toLowerCase().includes(mvtSearch.toLowerCase()) ||
      raison.toLowerCase().includes(mvtSearch.toLowerCase()) ||
      uName.toLowerCase().includes(mvtSearch.toLowerCase());
    return matchType && matchSearch;
  });

  const lowStockItems = stockItems.filter(s =>
    getStockAlert(s.quantite, s.products.category, s.products.voucher_formule, s.seuil_min).isAlert
  );
  const totalCartons = stockItems.filter(s => s.products.category === 'Décodeur').reduce((sum, s) => sum + s.quantite, 0);
  const totalKits = stockItems.filter(s => s.products.category === 'Kit Parabole').reduce((sum, s) => sum + s.quantite, 0);
  const totalVouchers = voucherCount; // depuis la table vouchers (disponibles)

  const STATUS_ICONS: Record<string, typeof Package> = {
    ok: Package,
    vigilance: TrendingDown,
    alerte: TrendingDown,
    urgence: AlertTriangle,
    rupture: AlertTriangle,
  };

  const getStockStatus = (item: StockWithProduct) => {
    const a = getStockAlert(item.quantite, item.products.category, item.products.voucher_formule, item.seuil_min);
    return { label: a.label, className: a.className, icon: STATUS_ICONS[a.level] };
  };

  const openThresholdModal = (item: StockWithProduct) => {
    setSelectedStockItem(item);
    setNewThreshold(String(item.seuil_min ?? 10));
    setThresholdOpen(true);
  };

  const handleSaveThreshold = async () => {
    if (!selectedStockItem) return;
    const val = parseInt(newThreshold, 10);
    if (isNaN(val) || val < 0) {
      toast({ title: 'Valeur invalide', description: 'Le seuil doit être un nombre positif ou nul.', variant: 'destructive' });
      return;
    }

    setUpdatingThreshold(true);
    const { error } = await supabase
      .from('stock')
      .update({ seuil_min: val })
      .eq('id', selectedStockItem.id);

    if (error) {
      toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
    } else {
      logActivity({
        module: 'stock',
        action: 'update',
        entity_id: selectedStockItem.id,
        entity_label: `Seuil stock ${selectedStockItem.products.name} (${selectedStockItem.seuil_min} -> ${val})`,
        pays_id: selectedStockItem.pays_id,
        details: {
          product_name: selectedStockItem.products.name,
          old_threshold: selectedStockItem.seuil_min,
          new_threshold: val,
        },
        user,
      });

      toast({
        title: 'Seuil mis à jour',
        description: `Le seuil d'alerte pour "${selectedStockItem.products.name}" est désormais de ${val}.`,
      });
      setThresholdOpen(false);
      fetchData();
    }
    setUpdatingThreshold(false);
  };

  const formatQte = (item: StockWithProduct) => {
    if (item.products.category === 'Décodeur') return `${item.quantite} cartons (${item.quantite * 20} unités)`;
    return `${item.quantite} ${item.products.unite}s`;
  };

  const handleAddMovement = async () => {
    const product = allProducts.find(p => p.id === mvtProduct);
    if (!product || !mvtQuantite) return;
    const qty = parseInt(mvtQuantite);
    if (isNaN(qty) || qty <= 0) return;

    // Le mouvement s'applique au pays sélectionné (ou au pays de l'utilisateur).
    const paysId = selectedPaysId !== 'all' ? selectedPaysId : (user?.paysId || '');
    if (!paysId) {
      toast({ title: 'Pays requis', description: 'Sélectionnez un pays (en haut) pour enregistrer un mouvement.', variant: 'destructive' });
      return;
    }

    const userName = user ? `${user.firstName} ${user.lastName}` : 'Utilisateur';
    const unite = product.category === 'Décodeur' ? 'carton' : product.unite;

    // Ligne de stock pour ce produit + pays (créée si absente).
    const existing = stockItems.find(s => s.product_id === product.id && s.pays_id === paysId);
    const currentQte = existing?.quantite ?? 0;
    const newQte = mvtType === 'entree' ? currentQte + qty : Math.max(0, currentQte - qty);

    const { error: mvtError } = await supabase.from('stock_movements').insert({
      product_id: product.id,
      type: mvtType,
      quantite: qty,
      unite,
      raison: mvtRaison || (mvtType === 'entree' ? 'Réception stock' : 'Sortie stock'),
      user_name: userName,
      pays_id: paysId,
    });
    if (mvtError) { toast({ title: 'Erreur', description: mvtError.message, variant: 'destructive' }); return; }

    if (existing) {
      const { error } = await supabase.from('stock').update({ quantite: newQte }).eq('id', existing.id);
      if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }
    } else {
      const { error } = await supabase.from('stock').insert({ product_id: product.id, quantite: newQte, pays_id: paysId, entrepot: 'Entrepôt principal' });
      if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }
    }

    logActivity({
      module: 'stock',
      action: 'update',
      entity_id: existing?.id || product.id,
      entity_label: `Mouvement stock ${product.name} (${mvtType === 'entree' ? '+' : '-'}${qty} ${unite})`,
      pays_id: paysId,
      details: { product_name: product.name, type: mvtType, quantity: qty, reason: mvtRaison },
      user,
    });

    toast({ title: 'Mouvement enregistré', description: `${mvtType === 'entree' ? 'Entrée' : 'Sortie'} de ${qty} ${unite}(s)` });
    setMovementOpen(false);
    setMvtProduct('');
    setMvtQuantite('');
    setMvtRaison('');
    fetchData();
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer);
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, string | number>>(sheet, { defval: '' });

      const paysId = selectedPaysId !== 'all' ? selectedPaysId : (user?.paysId || '');
      if (!paysId) {
        toast({ title: 'Pays requis', description: 'Sélectionnez un pays pour importer du stock.', variant: 'destructive' });
        setImporting(false);
        if (importInputRef.current) importInputRef.current.value = '';
        return;
      }

      let ok = 0; let skipped = 0;
      for (const row of rows) {
        const ref = String(row['reference'] ?? row['ref'] ?? row['produit'] ?? row['nom'] ?? row['name'] ?? '').trim();
        const qty = parseInt(String(row['quantite'] ?? row['quantité'] ?? row['qty'] ?? '0'));
        if (!ref || isNaN(qty) || qty <= 0) { skipped++; continue; }

        const product = allProducts.find(p =>
          p.reference.toLowerCase() === ref.toLowerCase() ||
          p.name.toLowerCase() === ref.toLowerCase()
        );
        if (!product) { skipped++; continue; }

        const unite = product.category === 'Décodeur' ? 'carton' : product.unite;
        const userName = user ? `${user.firstName} ${user.lastName}` : 'Import';

        const { error: mvtErr } = await supabase.from('stock_movements').insert({
          product_id: product.id, type: 'entree', quantite: qty, unite,
          raison: `Import fichier — ${file.name}`, user_name: userName, pays_id: paysId,
        });
        if (mvtErr) { skipped++; continue; }

        const existing = stockItems.find(s => s.product_id === product.id && s.pays_id === paysId);
        const newQte = (existing?.quantite ?? 0) + qty;
        if (existing) {
          await supabase.from('stock').update({ quantite: newQte }).eq('id', existing.id);
        } else {
          await supabase.from('stock').insert({ product_id: product.id, quantite: newQte, pays_id: paysId, entrepot: 'Entrepôt principal' });
        }
        ok++;
      }

      if (ok > 0) {
        logActivity({
          module: 'stock',
          action: 'create',
          entity_label: `Entrée de stock via import (${ok} ligne(s))`,
          pays_id: paysId,
          details: { count: ok, file: file.name },
          user,
        });
        toast({ title: 'Import réussi', description: `${ok} ligne(s) d'entrée(s) de stock importée(s).` });
        fetchData();
      }
      if (skipped > 0) toast({ title: `${skipped} ligne(s) ignorée(s)`, description: 'Référence introuvable ou quantité invalide.', variant: 'destructive' });
    } catch {
      toast({ title: 'Erreur', description: 'Impossible de lire le fichier.', variant: 'destructive' });
    }
    setImporting(false);
    if (importInputRef.current) importInputRef.current.value = '';
  };

  // ── Vue self-orderer : stock reçu sur livraisons confirmées ─────────────
  if (isSelfOrderer) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Mon Stock</h1>
          <p className="text-muted-foreground">Articles reçus suite aux livraisons confirmées</p>
        </div>

        {loading ? (
          <Card><CardContent className="text-center py-10 text-muted-foreground">Chargement...</CardContent></Card>
        ) : receivedStock.length === 0 ? (
          <Card>
            <CardContent className="text-center py-14 text-muted-foreground">
              <Package className="h-12 w-12 mx-auto mb-3 opacity-40" />
              <p>Aucune livraison confirmée pour le moment.</p>
              <p className="text-xs mt-1">Votre stock apparaîtra ici après confirmation d'une livraison.</p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Produit</TableHead>
                    <TableHead className="text-right">Qté reçue</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {receivedStock.map(item => (
                    <TableRow key={item.product_id}>
                      <TableCell className="font-medium">{item.product_name}</TableCell>
                      <TableCell className="text-right font-bold text-lg">{item.quantity}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>
    );
  }
  // ── Fin vue self-orderer ─────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Gestion des Stocks</h1>
          <p className="text-muted-foreground">Suivi des entrées/sorties par produit et par pays</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={importInputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={handleImportFile}
          />
          {v('btn_import') && (
            <Button variant="outline" onClick={() => importInputRef.current?.click()} disabled={importing}>
              <Upload className="mr-2 h-4 w-4" />{importing ? 'Import...' : 'Importer CSV/Excel'}
            </Button>
          )}
          {v('btn_nouveau_mouvement') && (
            <Dialog open={movementOpen} onOpenChange={setMovementOpen}>
              <DialogTrigger asChild>
                <Button className="gradient-primary"><Plus className="mr-2 h-4 w-4" /> Nouveau mouvement</Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Enregistrer un mouvement</DialogTitle>
                  <DialogDescription>Entrée ou sortie de stock</DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="space-y-2">
                    <Label>Type de mouvement</Label>
                    <Select value={mvtType} onValueChange={(v: 'entree' | 'sortie') => setMvtType(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="entree">📥 Entrée (réception)</SelectItem>
                        <SelectItem value="sortie">📤 Sortie (expédition / vente)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Produit</Label>
                    <Select value={mvtProduct} onValueChange={setMvtProduct}>
                      <SelectTrigger><SelectValue placeholder="Sélectionner un produit" /></SelectTrigger>
                      <SelectContent>
                        {allProducts.map(p => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}{p.sous_type ? ` ${p.sous_type}` : ''} — {p.category}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>
                      Quantité {mvtProduct && allProducts.find(p => p.id === mvtProduct)?.category === 'Décodeur'
                        ? '(en cartons de 20)' : '(en unités)'}
                    </Label>
                    <Input type="number" min="1" value={mvtQuantite} onChange={e => setMvtQuantite(e.target.value)} placeholder="Ex: 5" />
                    {mvtProduct && allProducts.find(p => p.id === mvtProduct)?.category === 'Décodeur' && mvtQuantite && (
                      <p className="text-xs text-muted-foreground">= {parseInt(mvtQuantite || '0') * 20} unités</p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>Motif / Référence</Label>
                    <Textarea value={mvtRaison} onChange={e => setMvtRaison(e.target.value)} placeholder="Ex: Réception BL #2026-0300" />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setMovementOpen(false)}>Annuler</Button>
                  <Button className="gradient-primary" onClick={handleAddMovement} disabled={!mvtProduct || !mvtQuantite}>
                    {mvtType === 'entree' ? '📥 Enregistrer l\'entrée' : '📤 Enregistrer la sortie'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        {v('kpi_references') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-blue-500/10"><Package className="h-5 w-5 text-blue-500" /></div>
          <div><p className="text-2xl font-bold">{stockItems.length}</p><p className="text-sm text-muted-foreground">Références</p></div>
        </CardContent></Card>}
        {v('kpi_cartons') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-emerald-500/10"><BoxIcon className="h-5 w-5 text-emerald-500" /></div>
          <div><p className="text-2xl font-bold">{totalCartons}</p><p className="text-sm text-muted-foreground">Cartons décodeurs</p></div>
        </CardContent></Card>}
        {v('kpi_kits') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-cyan-500/10"><BoxIcon className="h-5 w-5 text-cyan-500" /></div>
          <div><p className="text-2xl font-bold">{totalKits}</p><p className="text-sm text-muted-foreground">Kits paraboles</p></div>
        </CardContent></Card>}
        {v('kpi_vouchers') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-purple-500/10"><Package className="h-5 w-5 text-purple-500" /></div>
          <div><p className="text-2xl font-bold">{totalVouchers.toLocaleString()}</p><p className="text-sm text-muted-foreground">Vouchers en stock</p></div>
        </CardContent></Card>}
        {v('kpi_alertes') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-amber-500/10"><AlertTriangle className="h-5 w-5 text-amber-500" /></div>
          <div><p className="text-2xl font-bold">{lowStockItems.length}</p><p className="text-sm text-muted-foreground">Alertes stock bas</p></div>
        </CardContent></Card>}
      </div>

      <Tabs defaultValue="inventory" className="space-y-4">
        <TabsList>
          <TabsTrigger value="inventory">Stock actuel</TabsTrigger>
          <TabsTrigger value="movements">Mouvements</TabsTrigger>
          <TabsTrigger value="alerts">
            Alertes
            {lowStockItems.length > 0 && (
              <Badge variant="destructive" className="ml-2 h-5 w-5 p-0 flex items-center justify-center text-[10px]">{lowStockItems.length}</Badge>
            )}
          </TabsTrigger>
          {showDecoders && <TabsTrigger value="decodeurs">Décodeurs</TabsTrigger>}
          {showVouchers && <TabsTrigger value="vouchers">Vouchers</TabsTrigger>}
        </TabsList>

        {/* Stock actuel */}
        <TabsContent value="inventory">
          <Card>
            <div className="p-6">
              <div className="flex flex-col md:flex-row md:items-center gap-4 mb-4">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input placeholder="Rechercher..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} />
                </div>
                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger className="w-[180px]"><SelectValue placeholder="Catégorie" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Toutes catégories</SelectItem>
                    <SelectItem value="Décodeur">Décodeur</SelectItem>
                    <SelectItem value="Kit Parabole">Kit Parabole</SelectItem>
                    <SelectItem value="Voucher">Voucher</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {loading ? (
                <div className="text-center py-8 text-muted-foreground">Chargement...</div>
              ) : rlsBlocked ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Package className="h-10 w-10 mx-auto mb-3 opacity-30" />
                  <p className="font-medium">Accès au stock non disponible</p>
                  <p className="text-sm mt-1 opacity-70">Votre profil n'a pas les droits d'accès à la table de stock.<br />Contactez un administrateur.</p>
                </div>
              ) : stockItems.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Package className="h-10 w-10 mx-auto mb-3 opacity-30" />
                  <p className="font-medium">Aucun stock enregistré</p>
                  <p className="text-sm mt-1 opacity-70">Aucune ligne de stock n'existe encore pour ce pays.<br />Utilisez un mouvement d'entrée pour initialiser le stock.</p>
                </div>
              ) : filteredStock.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <p>Aucun produit ne correspond à votre recherche.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {v('reference') && <TableHead>Référence</TableHead>}
                      {v('product_name') && <TableHead>Produit</TableHead>}
                      {v('category') && <TableHead>Catégorie</TableHead>}
                      {v('pays_id') && selectedPaysId === 'all' && <TableHead>Pays</TableHead>}
                      {v('quantite') && <TableHead className="text-right">Stock</TableHead>}
                      {v('seuil_min') && <TableHead className="text-right">Seuil min.</TableHead>}
                      <TableHead>Statut</TableHead>
                      {canEditThreshold && <TableHead className="w-[80px] text-right">Action</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredStock.map(item => {
                      const status = getStockStatus(item);
                      const StatusIcon = status.icon;
                      return (
                        <TableRow key={item.id}>
                          {v('reference') && <TableCell className="font-mono text-sm">{item.products.reference}</TableCell>}
                          {v('product_name') && <TableCell className="font-medium">
                            {item.products.name}{item.products.sous_type ? ` ${item.products.sous_type}` : ''}
                          </TableCell>}
                          {v('category') && <TableCell><Badge variant="outline">{item.products.category}</Badge></TableCell>}
                          {v('pays_id') && selectedPaysId === 'all' && <TableCell>{getPaysName(item.pays_id)}</TableCell>}
                          {v('quantite') && <TableCell className="text-right font-semibold">{formatQte(item)}</TableCell>}
                          {v('seuil_min') && (
                            <TableCell className="text-right font-mono text-muted-foreground">
                              {item.seuil_min}
                            </TableCell>
                          )}
                          <TableCell>
                            <Badge className={`gap-1 border-transparent ${status.className}`}>
                              <StatusIcon className="h-3 w-3" />{status.label}
                            </Badge>
                          </TableCell>
                          {canEditThreshold && (
                            <TableCell className="text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground hover:bg-muted"
                                title="Modifier le seuil d'alerte"
                                onClick={() => openThresholdModal(item)}
                              >
                                <Sliders className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Seuil</span>
                              </Button>
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                </div>
              )}
            </div>
          </Card>
        </TabsContent>

        {/* Mouvements */}
        <TabsContent value="movements">
          <Card>
            <div className="p-6">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-4">
                <div className="relative w-full sm:w-72">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Filtrer les mouvements..."
                    className="pl-9"
                    value={mvtSearch}
                    onChange={e => setMvtSearch(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Button
                    variant={mvtFilter === 'all' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setMvtFilter('all')}
                  >
                    Tous ({movements.length})
                  </Button>
                  <Button
                    variant={mvtFilter === 'entree' ? 'default' : 'outline'}
                    size="sm"
                    className={mvtFilter === 'entree' ? 'bg-emerald-600 hover:bg-emerald-700' : ''}
                    onClick={() => setMvtFilter('entree')}
                  >
                    📥 Entrées ({movements.filter(m => m.type === 'entree').length})
                  </Button>
                  <Button
                    variant={mvtFilter === 'sortie' ? 'default' : 'outline'}
                    size="sm"
                    className={mvtFilter === 'sortie' ? 'bg-red-600 hover:bg-red-700' : ''}
                    onClick={() => setMvtFilter('sortie')}
                  >
                    📤 Sorties ({movements.filter(m => m.type === 'sortie').length})
                  </Button>
                </div>
              </div>

              <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Produit</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Quantité</TableHead>
                    <TableHead>Motif</TableHead>
                    <TableHead>Utilisateur</TableHead>
                    {selectedPaysId === 'all' && <TableHead>Pays</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredMovements.map(m => (
                    <TableRow key={m.id}>
                      <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                        {new Date(m.created_at).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </TableCell>
                      <TableCell className="font-medium">
                        {m.products?.name || 'Produit'}{m.products?.sous_type ? ` ${m.products.sous_type}` : ''}
                      </TableCell>
                      <TableCell>
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                          m.type === 'entree' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' :
                          m.type === 'sortie' ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' : 'bg-blue-100 text-blue-800'
                        }`}>
                          {m.type === 'entree' ? <ArrowDownRight className="h-3.5 w-3.5" /> : m.type === 'sortie' ? <ArrowUpRight className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />}
                          {m.type === 'entree' ? 'Entrée' : m.type === 'sortie' ? 'Sortie' : 'Ajustement'}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-semibold">{m.quantite} {m.unite}</TableCell>
                      <TableCell className="text-sm text-muted-foreground max-w-[250px] truncate" title={m.raison || ''}>{m.raison || '—'}</TableCell>
                      <TableCell className="text-sm">{m.user_name || 'Système'}</TableCell>
                      {selectedPaysId === 'all' && <TableCell><Badge variant="outline">{PAYS_LIST.find(p => p.id === m.pays_id)?.code || m.pays_id}</Badge></TableCell>}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              </div>
              {filteredMovements.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  Aucun mouvement trouvé.
                </div>
              )}
            </div>
          </Card>
        </TabsContent>

        {/* Alertes */}
        <TabsContent value="alerts">
          <Card>
            <div className="p-6 space-y-3">
              {lowStockItems.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Package className="h-12 w-12 mx-auto mb-3 opacity-50" />
                  <p>Aucune alerte de stock.</p>
                </div>
              ) : (
                lowStockItems.map(item => {
                  const alert = getStockAlert(item.quantite, item.products.category, item.products.voucher_formule, item.seuil_min);
                  const unit = item.products.category === 'Décodeur' ? 'cartons' : item.products.unite + 's';
                  return (
                    <div key={item.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg border border-amber-200 bg-amber-50/60 dark:bg-amber-900/10 dark:border-amber-800">
                      <div className="flex items-start gap-3">
                        <AlertTriangle className="h-5 w-5 text-amber-500 mt-0.5 shrink-0" />
                        <div>
                          <p className="font-semibold text-foreground">{item.products.name}{item.products.sous_type ? ` ${item.products.sous_type}` : ''}</p>
                          <p className="text-xs text-muted-foreground">{item.products.reference} • {getPaysName(item.pays_id)}</p>
                          <p className="text-sm mt-1">
                            <span className="font-medium text-foreground">Stock actuel : </span>
                            <span className="font-bold text-amber-700 dark:text-amber-400">{item.quantite} {unit}</span>
                            <span className="text-muted-foreground"> (Seuil d'alerte configuré : <strong className="text-foreground">{item.seuil_min}</strong>)</span>
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 self-end sm:self-center">
                        <Badge className={`border-transparent ${alert.className}`}>{alert.label}</Badge>
                        {canEditThreshold && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1 text-xs"
                            onClick={() => openThresholdModal(item)}
                          >
                            <Sliders className="h-3.5 w-3.5" />
                            Ajuster seuil
                          </Button>
                        )}
                        {!isSelfOrderer && (
                          <Button
                            variant="default"
                            size="sm"
                            className="h-8 gap-1 text-xs"
                            onClick={() => {
                              setMvtProduct(item.product_id);
                              setMvtType('entree');
                              setMovementOpen(true);
                            }}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Entrée stock
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </Card>
        </TabsContent>

        {/* Décodeurs */}
        {showDecoders && (
          <TabsContent value="decodeurs">
            <DecodersList />
          </TabsContent>
        )}

        {/* Vouchers */}
        {showVouchers && (
          <TabsContent value="vouchers">
            <VouchersAdmin />
          </TabsContent>
        )}
      </Tabs>

      {/* Modal de modification du seuil */}
      <Dialog open={thresholdOpen} onOpenChange={setThresholdOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sliders className="h-5 w-5 text-primary" />
              Définir le seuil d'alerte
            </DialogTitle>
            <DialogDescription>
              Configurez le seuil de stock minimal pour déclencher les alertes et notifications automatiques.
            </DialogDescription>
          </DialogHeader>

          {selectedStockItem && (
            <div className="space-y-4 py-2">
              <div className="bg-muted/50 p-3 rounded-lg space-y-1.5 text-sm border">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Produit :</span>
                  <span className="font-semibold">{selectedStockItem.products.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Référence :</span>
                  <span className="font-mono text-xs">{selectedStockItem.products.reference}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Pays :</span>
                  <span>{getPaysName(selectedStockItem.pays_id)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Stock actuel :</span>
                  <span className="font-bold">{formatQte(selectedStockItem)}</span>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="threshold-input">
                  Nouveau seuil minimal d'alerte ({selectedStockItem.products.category === 'Décodeur' ? 'cartons' : selectedStockItem.products.unite + 's'})
                </Label>
                <Input
                  id="threshold-input"
                  type="number"
                  min="0"
                  value={newThreshold}
                  onChange={e => setNewThreshold(e.target.value)}
                  placeholder="Ex: 20"
                  autoFocus
                />
                <p className="text-xs text-muted-foreground">
                  Une alerte sera déclenchée dès que le stock descend à ce niveau ou en dessous.
                </p>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setThresholdOpen(false)} disabled={updatingThreshold}>
              Annuler
            </Button>
            <Button className="gradient-primary" onClick={handleSaveThreshold} disabled={updatingThreshold}>
              {updatingThreshold ? 'Enregistrement...' : 'Enregistrer le seuil'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Inventory;
