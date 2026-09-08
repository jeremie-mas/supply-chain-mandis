import { useState, useEffect, useRef } from 'react';
import * as XLSX from 'xlsx';
import { useAuth } from '@/contexts/AuthContext';
import { PAYS_LIST } from '@/types/auth';
import { supabase } from '@/integrations/supabase/client';
import { useViewSettings } from '@/hooks/useModuleAccess';
import { logActivity } from '@/lib/activityLogger';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Package, Search, Eye, Tag, Layers, DollarSign, Plus, Pencil, Trash2, Upload } from 'lucide-react';
import { useProducts, useCreateProduct, useUpdateProduct, useDeleteProduct } from '@/lib/api';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import type { Tables, TablesInsert, TablesUpdate } from '@/integrations/supabase/types';

type Product = Tables<'products'>;

const formatCFA = (amount: number) => amount.toLocaleString('fr-FR') + ' F CFA';

const DECODER_ROLE_LABELS: Record<string, string> = {
  client_grossiste: 'Grossiste',
  point_de_vente: 'PDV',
  boutique: 'Boutique',
};

const FORMULE_LABELS: Record<string, string> = {
  friendly: 'Friendly',
  queen: 'Queen',
  king: 'King',
};

const IMPORTABLE_CATEGORIES = new Map([
  ['decodeur', 'Décodeur'],
  ['decodeurs', 'Décodeur'],
  ['kit parabole', 'Kit Parabole'],
  ['kits parabole', 'Kit Parabole'],
  ['voucher', 'Voucher'],
  ['vouchers', 'Voucher'],
]);

const normalize = (value: unknown) => String(value ?? '')
  .trim()
  .toLocaleLowerCase('fr-FR')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '');

const getImportValue = (row: Record<string, unknown>, ...keys: string[]) => {
  const entries = Object.entries(row);
  for (const key of keys) {
    const found = entries.find(([column]) => normalize(column) === normalize(key));
    if (found && found[1] !== '') return found[1];
  }
  return '';
};

const parseAmount = (value: unknown) => {
  if (typeof value === 'number') return value;
  const parsed = Number(String(value ?? '').replace(/[^0-9,-]/g, '').replace(',', '.'));
  return Number.isFinite(parsed) ? Math.round(parsed) : 0;
};

const parseBoolean = (value: unknown) => !['non', 'no', 'false', '0', 'inactif'].includes(normalize(value));

const emptyForm = {
  name: '', reference: '', category: '', description: '', prix_achat: 0, prix_vente: 0,
  unite: 'pièce', colisage: '', sous_type: '', pays_id: '', is_active: true,
};

const Products = () => {
  const { selectedPaysId, user } = useAuth();
  const { toast } = useToast();
  const { isColumnVisible } = useViewSettings('products');
  // Use shared TanStack Query hook for products
  const { data: products = [], isLoading: loading } = useProducts();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [voucherPrices, setVoucherPrices] = useState<Record<string, number>>({});
  const [decoderPrices, setDecoderPrices] = useState<Array<{ role: string; prix_carton: number }>>([]);
  const [importing, setImporting] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);
  const canImportProducts = true;
  const canManageProducts = true;


  // fetchProducts removed – product data is now provided by the useProducts hook

  useEffect(() => { fetchProducts(); }, [selectedPaysId]);

  useEffect(() => {
    const fetchSpecialPrices = async () => {
      const [vRes, dRes] = await Promise.all([
        supabase.from('voucher_formule_prices').select('formule, prix_vente'),
        supabase.from('decoder_role_prices').select('role, prix_carton'),
      ]);
      if (vRes.data) setVoucherPrices(Object.fromEntries(vRes.data.map(r => [r.formule, r.prix_vente])));
      if (dRes.data) setDecoderPrices(dRes.data.filter(d => ['client_grossiste', 'point_de_vente', 'boutique'].includes(d.role)));
    };
    fetchSpecialPrices();
  }, []);

  const openCreate = () => {
    setEditingProduct(null);
    setForm({ ...emptyForm, pays_id: selectedPaysId !== 'all' ? selectedPaysId : '' });
    setFormOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditingProduct(p);
    setForm({
      name: p.name, reference: p.reference, category: p.category,
      description: p.description || '', prix_achat: p.prix_achat, prix_vente: p.prix_vente,
      unite: p.unite, colisage: p.colisage || '', sous_type: p.sous_type || '',
      pays_id: p.pays_id, is_active: p.is_active,
    });
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.reference || !form.category) {
      toast({ title: 'Erreur', description: 'Veuillez remplir tous les champs obligatoires', variant: 'destructive' });
      return;
    }
    setSaving(true);
    if (editingProduct) {
      const updates: TablesUpdate<'products'> = {
        name: form.name, reference: form.reference, category: form.category,
        description: form.description || null, prix_achat: form.prix_achat, prix_vente: form.prix_vente,
        unite: form.unite, colisage: form.colisage || null, sous_type: form.sous_type || null,
        pays_id: null, is_active: form.is_active,
      };
      const { error } = await supabase.from('products').update(updates).eq('id', editingProduct.id);
      if (error) toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
      else {
        logActivity({
          module: 'products',
          action: 'update',
          entity_id: editingProduct.id,
          entity_label: `Produit ${form.name} (${form.reference})`,
          user,
        });
        toast({ title: 'Produit modifié' });
        setFormOpen(false);
        fetchProducts();
      }
    } else {
      const insert: TablesInsert<'products'> = {
        name: form.name, reference: form.reference, category: form.category,
        description: form.description || null, prix_achat: form.prix_achat, prix_vente: form.prix_vente,
        unite: form.unite, colisage: form.colisage || null, sous_type: form.sous_type || null,
        pays_id: null, is_active: form.is_active,
      };
      const { data: created, error } = await supabase.from('products').insert(insert).select().single();
      if (error) toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
      else {
        logActivity({
          module: 'products',
          action: 'create',
          entity_id: created?.id,
          entity_label: `Produit ${form.name} (${form.reference})`,
          user,
        });
        toast({ title: 'Produit ajouté' });
        setFormOpen(false);
        fetchProducts();
      }
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from('products').delete().eq('id', deleteTarget.id);
    if (error) toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
    else {
      logActivity({
        module: 'products',
        action: 'delete',
        entity_id: deleteTarget.id,
        entity_label: `Produit ${deleteTarget.name}`,
        user,
      });
      toast({ title: 'Produit supprimé' });
      fetchProducts();
    }
    setDeleteTarget(null);
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setImporting(true);
    try {
      const workbook = XLSX.read(await file.arrayBuffer());
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      const records = new Map<string, TablesInsert<'products'>>();
      const initialStocks = new Map<string, number>();
      let ignored = 0;

      for (const row of rows) {
        const name = String(getImportValue(row, 'nom', 'name', 'produit')).trim();
        const reference = String(getImportValue(row, 'reference', 'ref')).trim();
        const categoryRaw = normalize(getImportValue(row, 'categorie', 'category'));
        const category = IMPORTABLE_CATEGORIES.get(categoryRaw);
        const qtyRaw = getImportValue(row, 'quantite', 'quantité', 'stock', 'stock_initial', 'qty');
        const qty = parseInt(String(qtyRaw || '0'));

        if (!name || !reference || !category) {
          ignored++;
          continue;
        }

        const key = reference.toLowerCase();
        records.set(key, {
          name,
          reference,
          category,
          sous_type: String(getImportValue(row, 'sous_type', 'sous-type', 'type') || '').trim() || null,
          description: String(getImportValue(row, 'description') || '').trim() || null,
          prix_achat: parseAmount(getImportValue(row, 'prix_achat', 'prix achat', 'purchase_price')),
          prix_vente: parseAmount(getImportValue(row, 'prix_vente', 'prix vente', 'sale_price')),
          unite: String(getImportValue(row, 'unite', 'unité') || 'pièce').trim(),
          colisage: String(getImportValue(row, 'colisage', 'conditionnement') || '').trim() || null,
          pays_id: null,
          is_active: parseBoolean(getImportValue(row, 'actif', 'is_active', 'statut')),
        });

        if (!isNaN(qty) && qty > 0) {
          initialStocks.set(key, qty);
        }
      }

      if (!records.size) {
        toast({ title: 'Aucune ligne valide', description: 'Colonnes requises : nom, référence, catégorie. Catégories acceptées : Décodeur, Kit Parabole, Voucher.', variant: 'destructive' });
        return;
      }

      const { data: upserted, error } = await supabase
        .from('products')
        .upsert([...records.values()], { onConflict: 'reference' })
        .select();

      if (error) throw error;

      // ── Si des quantités initiales sont renseignées, créer les entrées de stock ──
      const targetPaysId = selectedPaysId !== 'all' ? selectedPaysId : (user?.paysId || null);
      if (targetPaysId && initialStocks.size > 0 && upserted) {
        const userName = user ? `${user.firstName} ${user.lastName}` : 'Admin';
        for (const prod of upserted) {
          const qty = initialStocks.get(prod.reference.toLowerCase());
          if (qty && qty > 0) {
            await supabase.from('stock_movements').insert({
              product_id: prod.id,
              type: 'entree',
              quantite: qty,
              unite: prod.unite,
              raison: `Stock initial catalogue — ${file.name}`,
              user_name: userName,
              pays_id: targetPaysId,
            });

            const { data: existStock } = await supabase
              .from('stock')
              .select('id, quantite')
              .eq('product_id', prod.id)
              .eq('pays_id', targetPaysId)
              .maybeSingle();

            if (existStock) {
              await supabase.from('stock').update({ quantite: existStock.quantite + qty }).eq('id', existStock.id);
            } else {
              await supabase.from('stock').insert({
                product_id: prod.id,
                pays_id: targetPaysId,
                quantite: qty,
                entrepot: 'Entrepôt principal',
              });
            }
          }
        }
      }

      toast({
        title: 'Import du catalogue terminé',
        description: `${records.size} produit(s) importé(s)${initialStocks.size > 0 ? ` avec ${initialStocks.size} entrée(s) de stock initiales` : ''}${ignored ? `, ${ignored} ligne(s) ignorée(s)` : ''}.`,
      });
      await fetchProducts();
    } catch (error) {
      toast({ title: 'Import impossible', description: error instanceof Error ? error.message : 'Le fichier ne peut pas être lu.', variant: 'destructive' });
    } finally {
      setImporting(false);
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const filtered = products.filter(p => {
    const matchSearch = p.name.toLowerCase().includes(search.toLowerCase()) || p.reference.toLowerCase().includes(search.toLowerCase());
    const matchCategory = categoryFilter === 'all' || p.category === categoryFilter;
    return matchSearch && matchCategory;
  });

  const categories = [...new Set(products.map(p => p.category))];
  const totalProducts = products.length;
  const activeProducts = products.filter(p => p.is_active).length;
  const totalCategories = new Set(products.map(p => p.category)).size;
  const avgMargin = products.length > 0
    ? Math.round(products.reduce((sum, p) => sum + (p.prix_achat > 0 ? ((p.prix_vente - p.prix_achat) / p.prix_achat) * 100 : 0), 0) / products.length)
    : 0;

  const getPaysName = (id: string | null) => !id ? 'Tous pays' : (PAYS_LIST.find(p => p.id === id)?.nom || id);
  const v = isColumnVisible;

  const updateField = (key: string, value: string | number | boolean) => setForm(prev => ({ ...prev, [key]: value }));

  const catalog = (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Catalogue Produits</h1>
          <p className="text-muted-foreground">Gestion du catalogue et des tarifs</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canImportProducts && (
            <>
              <Input ref={importInputRef} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={handleImportFile} />
              <Button variant="outline" onClick={() => importInputRef.current?.click()} disabled={importing}>
                <Upload className="h-4 w-4 mr-2" />{importing ? 'Import en cours...' : 'Importer CSV / Excel'}
              </Button>
            </>
          )}
          {canManageProducts && v('btn_ajouter') && (
            <Button onClick={openCreate}><Plus className="h-4 w-4 mr-2" />Ajouter un produit</Button>
          )}
        </div>
      </div>

      {canImportProducts && (
        <p className="-mt-3 text-xs text-muted-foreground">
          Format : nom, référence, catégorie, prix_achat, prix_vente, unité, colisage, sous_type, description, actif. Une référence existante est mise à jour.
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {v('kpi_total_produits') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-blue-500/10"><Package className="h-5 w-5 text-blue-500" /></div>
          <div><p className="text-2xl font-bold">{totalProducts}</p><p className="text-sm text-muted-foreground">Produits</p></div>
        </CardContent></Card>}
        {v('kpi_actifs') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-emerald-500/10"><Tag className="h-5 w-5 text-emerald-500" /></div>
          <div><p className="text-2xl font-bold">{activeProducts}</p><p className="text-sm text-muted-foreground">Actifs</p></div>
        </CardContent></Card>}
        {v('kpi_categories') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-purple-500/10"><Layers className="h-5 w-5 text-purple-500" /></div>
          <div><p className="text-2xl font-bold">{totalCategories}</p><p className="text-sm text-muted-foreground">Catégories</p></div>
        </CardContent></Card>}
        {v('kpi_marge_moy') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-amber-500/10"><DollarSign className="h-5 w-5 text-amber-500" /></div>
          <div><p className="text-2xl font-bold">{avgMargin}%</p><p className="text-sm text-muted-foreground">Marge moy.</p></div>
        </CardContent></Card>}
      </div>

      <Card>
        <div className="p-6">
          <div className="flex flex-col md:flex-row md:items-center gap-4 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Rechercher un produit..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-[180px]"><SelectValue placeholder="Catégorie" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes catégories</SelectItem>
                {categories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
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
                  {v('reference') && <TableHead>Référence</TableHead>}
                  {v('name') && <TableHead>Produit</TableHead>}
                  {v('category') && <TableHead>Catégorie</TableHead>}
                  {v('pays_id') && <TableHead>Pays</TableHead>}
                  {v('prix_achat') && <TableHead className="text-right">Prix achat</TableHead>}
                  {v('prix_vente') && <TableHead className="text-right">Prix vente</TableHead>}
                  {v('marge') && <TableHead className="text-right">Marge</TableHead>}
                  <TableHead>Statut</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map(product => {
                  const margin = product.prix_achat > 0 ? Math.round(((product.prix_vente - product.prix_achat) / product.prix_achat) * 100) : 0;
                  return (
                    <TableRow key={product.id}>
                      {v('reference') && <TableCell className="font-mono text-sm">{product.reference}</TableCell>}
                      {v('name') && <TableCell>
                        <div>
                          <p className="font-medium">{product.name}</p>
                          <p className="text-xs text-muted-foreground">{product.description}</p>
                          {product.colisage && <p className="text-xs font-medium text-primary">{product.colisage}</p>}
                        </div>
                      </TableCell>}
                      {v('category') && <TableCell><Badge variant="outline">{product.category}</Badge></TableCell>}
                      {v('pays_id') && <TableCell className="text-sm">{getPaysName(product.pays_id)}</TableCell>}
                      {v('prix_achat') && <TableCell className="text-right text-sm">
                        {(product.category === 'Décodeur' || product.category === 'Voucher') ? <span className="text-muted-foreground">—</span> : formatCFA(product.prix_achat)}
                      </TableCell>}
                      {v('prix_vente') && <TableCell className="text-right font-semibold text-sm">
                        {product.category === 'Décodeur' ? (
                          <div className="space-y-0.5 text-xs font-normal">
                            {decoderPrices.map(d => (
                              <div key={d.role}><span className="text-muted-foreground">{DECODER_ROLE_LABELS[d.role]}:</span> {formatCFA(d.prix_carton)}<span className="text-muted-foreground">/carton</span></div>
                            ))}
                          </div>
                        ) : product.category === 'Voucher' ? (
                          <div className="space-y-0.5 text-xs font-normal">
                            {(['friendly', 'queen', 'king'] as const).filter(f => voucherPrices[f]).map(f => (
                              <div key={f}><span className="text-muted-foreground">{FORMULE_LABELS[f]}:</span> {formatCFA(voucherPrices[f])}</div>
                            ))}
                          </div>
                        ) : formatCFA(product.prix_vente)}
                      </TableCell>}
                      {v('marge') && <TableCell className="text-right"><Badge variant={margin > 50 ? 'default' : 'secondary'}>{margin}%</Badge></TableCell>}
                      <TableCell><Badge variant={product.is_active ? 'default' : 'secondary'}>{product.is_active ? 'Actif' : 'Inactif'}</Badge></TableCell>
                      <TableCell className="text-right space-x-1">
                        <Button variant="ghost" size="icon" onClick={() => setSelectedProduct(product)}><Eye className="h-4 w-4" /></Button>
                        {canManageProducts && v('btn_modifier') && <Button variant="ghost" size="icon" onClick={() => openEdit(product)}><Pencil className="h-4 w-4" /></Button>}
                        {canManageProducts && v('btn_supprimer') && <Button variant="ghost" size="icon" className="text-destructive" onClick={() => setDeleteTarget(product)}><Trash2 className="h-4 w-4" /></Button>}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            </div>
          )}
          {!loading && filtered.length === 0 && (
            <div className="text-center py-8 text-muted-foreground">
              <Package className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p>Aucun produit trouvé.</p>
            </div>
          )}
        </div>
      </Card>

      {/* Detail dialog */}
      <Dialog open={!!selectedProduct} onOpenChange={open => !open && setSelectedProduct(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{selectedProduct?.name}</DialogTitle>
            <DialogDescription>{selectedProduct?.reference} • {selectedProduct && getPaysName(selectedProduct.pays_id)}</DialogDescription>
          </DialogHeader>
          {selectedProduct && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">{selectedProduct.description}</p>
              <div className="grid grid-cols-2 gap-4">
                <div className="p-3 rounded-lg bg-muted">
                  <p className="text-xs text-muted-foreground">Prix d'achat</p>
                  <p className="font-semibold">{formatCFA(selectedProduct.prix_achat)}</p>
                </div>
                <div className="p-3 rounded-lg bg-muted">
                  <p className="text-xs text-muted-foreground">Prix de vente</p>
                  <p className="font-semibold">{formatCFA(selectedProduct.prix_vente)}</p>
                </div>
                <div className="p-3 rounded-lg bg-muted">
                  <p className="text-xs text-muted-foreground">Catégorie</p>
                  <p className="font-semibold">{selectedProduct.category}{selectedProduct.sous_type ? ` — ${selectedProduct.sous_type}` : ''}</p>
                </div>
                <div className="p-3 rounded-lg bg-muted">
                  <p className="text-xs text-muted-foreground">Unité / Colisage</p>
                  <p className="font-semibold">{selectedProduct.unite}{selectedProduct.colisage ? ` • ${selectedProduct.colisage}` : ''}</p>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Create / Edit dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingProduct ? 'Modifier le produit' : 'Ajouter un produit'}</DialogTitle>
            <DialogDescription>{editingProduct ? 'Modifiez les informations du produit' : 'Remplissez les informations du nouveau produit'}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Nom *</Label>
                <Input value={form.name} onChange={e => updateField('name', e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Référence *</Label>
                <Input value={form.reference} onChange={e => updateField('reference', e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Catégorie *</Label>
                <Input value={form.category} onChange={e => updateField('category', e.target.value)} placeholder="Ex: Décodeurs, Vouchers..." />
              </div>
              <div className="space-y-2">
                <Label>Sous-type</Label>
                <Input value={form.sous_type} onChange={e => updateField('sous_type', e.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea value={form.description} onChange={e => updateField('description', e.target.value)} rows={2} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Prix d'achat (F CFA) *</Label>
                <Input type="number" value={form.prix_achat} onChange={e => updateField('prix_achat', parseInt(e.target.value) || 0)} />
              </div>
              <div className="space-y-2">
                <Label>Prix de vente (F CFA) *</Label>
                <Input type="number" value={form.prix_vente} onChange={e => updateField('prix_vente', parseInt(e.target.value) || 0)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Unité</Label>
                <Input value={form.unite} onChange={e => updateField('unite', e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Colisage</Label>
                <Input value={form.colisage} onChange={e => updateField('colisage', e.target.value)} placeholder="Ex: Carton de 20" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={form.is_active} onCheckedChange={val => updateField('is_active', val)} />
              <Label>Produit actif</Label>
            </div>
            {form.prix_achat > 0 && (
              <div className="p-3 rounded-lg bg-muted text-sm">
                Marge calculée : <strong>{Math.round(((form.prix_vente - form.prix_achat) / form.prix_achat) * 100)}%</strong> — Bénéfice : <strong>{formatCFA(form.prix_vente - form.prix_achat)}</strong>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Annuler</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? 'Enregistrement...' : editingProduct ? 'Modifier' : 'Ajouter'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={open => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer ce produit ?</AlertDialogTitle>
            <AlertDialogDescription>
              Le produit « {deleteTarget?.name} » ({deleteTarget?.reference}) sera définitivement supprimé. Cette action est irréversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Supprimer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );

  return catalog;
};

export default Products;
