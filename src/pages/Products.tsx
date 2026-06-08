import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { PAYS_LIST } from '@/types/auth';
import { supabase } from '@/integrations/supabase/client';
import { useViewSettings } from '@/hooks/useModuleAccess';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Package, Search, Eye, Tag, Layers, DollarSign, Plus, Pencil, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { isVoucherManager, isFieldPartnerRole } from '@/lib/roles';
import VouchersAdmin from '@/components/vouchers/VouchersAdmin';
import MyVouchers from '@/components/vouchers/MyVouchers';
import type { Tables, TablesInsert, TablesUpdate } from '@/integrations/supabase/types';

type Product = Tables<'products'>;

const formatCFA = (amount: number) => amount.toLocaleString('fr-FR') + ' F CFA';

const emptyForm = {
  name: '', reference: '', category: '', description: '', prix_achat: 0, prix_vente: 0,
  unite: 'pièce', colisage: '', sous_type: '', pays_id: '', is_active: true,
};

const Products = () => {
  const { selectedPaysId, user } = useAuth();
  const { toast } = useToast();
  const { isColumnVisible } = useViewSettings('products');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const fetchProducts = async () => {
    setLoading(true);
    let query = supabase.from('products').select('*').order('name');
    if (selectedPaysId !== 'all') query = query.eq('pays_id', selectedPaysId);
    const { data, error } = await query;
    if (error) toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
    else setProducts(data || []);
    setLoading(false);
  };

  useEffect(() => { fetchProducts(); }, [selectedPaysId]);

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
    if (!form.name || !form.reference || !form.category || !form.pays_id) {
      toast({ title: 'Erreur', description: 'Veuillez remplir tous les champs obligatoires', variant: 'destructive' });
      return;
    }
    setSaving(true);
    if (editingProduct) {
      const updates: TablesUpdate<'products'> = {
        name: form.name, reference: form.reference, category: form.category,
        description: form.description || null, prix_achat: form.prix_achat, prix_vente: form.prix_vente,
        unite: form.unite, colisage: form.colisage || null, sous_type: form.sous_type || null,
        pays_id: form.pays_id, is_active: form.is_active,
      };
      const { error } = await supabase.from('products').update(updates).eq('id', editingProduct.id);
      if (error) toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
      else { toast({ title: 'Produit modifié' }); setFormOpen(false); fetchProducts(); }
    } else {
      const insert: TablesInsert<'products'> = {
        name: form.name, reference: form.reference, category: form.category,
        description: form.description || null, prix_achat: form.prix_achat, prix_vente: form.prix_vente,
        unite: form.unite, colisage: form.colisage || null, sous_type: form.sous_type || null,
        pays_id: form.pays_id, is_active: form.is_active,
      };
      const { error } = await supabase.from('products').insert(insert);
      if (error) toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
      else { toast({ title: 'Produit ajouté' }); setFormOpen(false); fetchProducts(); }
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from('products').delete().eq('id', deleteTarget.id);
    if (error) toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
    else { toast({ title: 'Produit supprimé' }); fetchProducts(); }
    setDeleteTarget(null);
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

  const getPaysName = (id: string) => PAYS_LIST.find(p => p.id === id)?.nom || id;
  const v = isColumnVisible;

  const updateField = (key: string, value: string | number | boolean) => setForm(prev => ({ ...prev, [key]: value }));

  const showVoucherAdmin = isVoucherManager(user?.role);
  const showMyVouchers = isFieldPartnerRole(user?.role);
  const hasVoucherTabs = showVoucherAdmin || showMyVouchers;

  const catalog = (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Catalogue Produits</h1>
          <p className="text-muted-foreground">Gestion du catalogue et des tarifs</p>
        </div>
        {v('btn_ajouter') && (
          <Button onClick={openCreate}><Plus className="h-4 w-4 mr-2" />Ajouter un produit</Button>
        )}
      </div>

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
                      {v('prix_achat') && <TableCell className="text-right text-sm">{formatCFA(product.prix_achat)}</TableCell>}
                      {v('prix_vente') && <TableCell className="text-right font-semibold text-sm">{formatCFA(product.prix_vente)}</TableCell>}
                      {v('marge') && <TableCell className="text-right"><Badge variant={margin > 50 ? 'default' : 'secondary'}>{margin}%</Badge></TableCell>}
                      <TableCell><Badge variant={product.is_active ? 'default' : 'secondary'}>{product.is_active ? 'Actif' : 'Inactif'}</Badge></TableCell>
                      <TableCell className="text-right space-x-1">
                        <Button variant="ghost" size="icon" onClick={() => setSelectedProduct(product)}><Eye className="h-4 w-4" /></Button>
                        {v('btn_modifier') && <Button variant="ghost" size="icon" onClick={() => openEdit(product)}><Pencil className="h-4 w-4" /></Button>}
                        {v('btn_supprimer') && <Button variant="ghost" size="icon" className="text-destructive" onClick={() => setDeleteTarget(product)}><Trash2 className="h-4 w-4" /></Button>}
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
            <div className="space-y-2">
              <Label>Pays *</Label>
              <Select value={form.pays_id} onValueChange={val => updateField('pays_id', val)}>
                <SelectTrigger><SelectValue placeholder="Sélectionner un pays" /></SelectTrigger>
                <SelectContent>
                  {PAYS_LIST.filter(p => p.id !== 'all').map(p => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}
                </SelectContent>
              </Select>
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

  if (!hasVoucherTabs) return catalog;

  return (
    <Tabs defaultValue="catalogue" className="space-y-6">
      <TabsList>
        <TabsTrigger value="catalogue">Catalogue</TabsTrigger>
        {showVoucherAdmin && <TabsTrigger value="vouchers">Vouchers</TabsTrigger>}
        {showMyVouchers && <TabsTrigger value="mes-vouchers">Mes Vouchers</TabsTrigger>}
      </TabsList>
      <TabsContent value="catalogue">{catalog}</TabsContent>
      {showVoucherAdmin && <TabsContent value="vouchers"><VouchersAdmin /></TabsContent>}
      {showMyVouchers && <TabsContent value="mes-vouchers"><MyVouchers /></TabsContent>}
    </Tabs>
  );
};

export default Products;
