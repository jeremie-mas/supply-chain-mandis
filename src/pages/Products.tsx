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
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Package, Search, Eye, Tag, Layers, DollarSign } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Tables } from '@/integrations/supabase/types';

type Product = Tables<'products'>;

const formatCFA = (amount: number) => amount.toLocaleString('fr-FR') + ' F CFA';

const Products = () => {
  const { selectedPaysId } = useAuth();
  const { toast } = useToast();
  const { isColumnVisible } = useViewSettings('products');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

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
    ? Math.round(products.reduce((sum, p) => sum + ((p.prix_vente - p.prix_achat) / p.prix_achat) * 100, 0) / products.length)
    : 0;

  const getPaysName = (id: string) => PAYS_LIST.find(p => p.id === id)?.nom || id;
  const v = isColumnVisible;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Catalogue Produits</h1>
          <p className="text-muted-foreground">Gestion du catalogue et des tarifs</p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-blue-500/10"><Package className="h-5 w-5 text-blue-500" /></div>
          <div><p className="text-2xl font-bold">{totalProducts}</p><p className="text-sm text-muted-foreground">Produits</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-emerald-500/10"><Tag className="h-5 w-5 text-emerald-500" /></div>
          <div><p className="text-2xl font-bold">{activeProducts}</p><p className="text-sm text-muted-foreground">Actifs</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-purple-500/10"><Layers className="h-5 w-5 text-purple-500" /></div>
          <div><p className="text-2xl font-bold">{totalCategories}</p><p className="text-sm text-muted-foreground">Catégories</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-amber-500/10"><DollarSign className="h-5 w-5 text-amber-500" /></div>
          <div><p className="text-2xl font-bold">{avgMargin}%</p><p className="text-sm text-muted-foreground">Marge moy.</p></div>
        </CardContent></Card>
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
            <Table>
              <TableHeader>
                <TableRow>
                  {v('reference') && <TableHead>Référence</TableHead>}
                  {v('name') && <TableHead>Produit</TableHead>}
                  {v('category') && <TableHead>Catégorie</TableHead>}
                  {v('pays_id') && <TableHead>Pays</TableHead>}
                  {v('prix_achat') && <TableHead className="text-right">Prix achat</TableHead>}
                  {v('prix_vente') && <TableHead className="text-right">Prix vente</TableHead>}
                  <TableHead className="text-right">Marge</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map(product => {
                  const margin = Math.round(((product.prix_vente - product.prix_achat) / product.prix_achat) * 100);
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
                      <TableCell className="text-right"><Badge variant={margin > 50 ? 'default' : 'secondary'}>{margin}%</Badge></TableCell>
                      <TableCell><Badge variant={product.is_active ? 'default' : 'secondary'}>{product.is_active ? 'Actif' : 'Inactif'}</Badge></TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" onClick={() => setSelectedProduct(product)}><Eye className="h-4 w-4" /></Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          {!loading && filtered.length === 0 && (
            <div className="text-center py-8 text-muted-foreground">
              <Package className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p>Aucun produit trouvé.</p>
            </div>
          )}
        </div>
      </Card>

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
    </div>
  );
};

export default Products;
