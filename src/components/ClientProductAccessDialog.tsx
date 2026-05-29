import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Loader2, PackageSearch } from 'lucide-react';
import { PAYS_LIST } from '@/types/auth';

interface Props {
  open: boolean;
  onClose: () => void;
  clientUserId: string;
  clientName: string;
  clientPaysId?: string | null;
}

type Product = { id: string; name: string; reference: string; pays_id: string; sous_type: string | null };
type Access = { product_id: string; is_allowed: boolean; monthly_quota: number | null };

export default function ClientProductAccessDialog({ open, onClose, clientUserId, clientName, clientPaysId }: Props) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [access, setAccess] = useState<Record<string, { is_allowed: boolean; monthly_quota: number | null }>>({});
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!open) return;
    (async () => {
      setLoading(true);
      let pq = supabase.from('products').select('id,name,reference,pays_id,sous_type').eq('is_active', true);
      if (clientPaysId) pq = pq.eq('pays_id', clientPaysId);
      const [{ data: prods }, { data: acc }] = await Promise.all([
        pq,
        supabase.from('client_product_access').select('product_id,is_allowed,monthly_quota').eq('user_id', clientUserId),
      ]);
      setProducts((prods as Product[]) || []);
      const map: Record<string, { is_allowed: boolean; monthly_quota: number | null }> = {};
      (acc as Access[] | null)?.forEach(a => { map[a.product_id] = { is_allowed: a.is_allowed, monthly_quota: a.monthly_quota }; });
      setAccess(map);
      setLoading(false);
    })();
  }, [open, clientUserId, clientPaysId]);

  const filtered = useMemo(() => products.filter(p =>
    !search || p.name.toLowerCase().includes(search.toLowerCase()) || p.reference.toLowerCase().includes(search.toLowerCase())
  ), [products, search]);

  const toggle = (pid: string, allowed: boolean) => {
    setAccess(prev => ({ ...prev, [pid]: { is_allowed: allowed, monthly_quota: prev[pid]?.monthly_quota ?? null } }));
  };
  const setQuota = (pid: string, val: string) => {
    const q = val.trim() === '' ? null : Math.max(0, parseInt(val) || 0);
    setAccess(prev => ({ ...prev, [pid]: { is_allowed: prev[pid]?.is_allowed ?? true, monthly_quota: q } }));
  };

  const handleSave = async () => {
    setSaving(true);
    const rows = Object.entries(access).map(([product_id, v]) => ({
      user_id: clientUserId, product_id, is_allowed: v.is_allowed, monthly_quota: v.monthly_quota,
    }));
    if (rows.length === 0) { setSaving(false); onClose(); return; }
    const { error } = await supabase.from('client_product_access').upsert(rows, { onConflict: 'user_id,product_id' });
    setSaving(false);
    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Accès enregistrés', description: `${rows.length} produit(s) configuré(s) pour ${clientName}.` });
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><PackageSearch className="h-5 w-5 text-primary" /> Accès produits — {clientName}</DialogTitle>
          <DialogDescription>
            Autorisez les produits que ce client peut commander et définissez un quota mensuel optionnel (laisser vide = illimité).
            {clientPaysId && <> Pays : <Badge variant="outline" className="ml-1">{PAYS_LIST.find(p => p.id === clientPaysId)?.nom || clientPaysId}</Badge></>}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 flex-1 overflow-hidden flex flex-col">
          <Input placeholder="Rechercher un produit..." value={search} onChange={e => setSearch(e.target.value)} />
          <div className="border rounded-md overflow-auto flex-1">
            {loading ? (
              <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Produit</TableHead>
                    <TableHead>Réf.</TableHead>
                    <TableHead className="w-32 text-center">Autorisé</TableHead>
                    <TableHead className="w-40">Quota / mois</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map(p => {
                    const a = access[p.id] || { is_allowed: false, monthly_quota: null };
                    return (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium">{p.name}{p.sous_type ? ` ${p.sous_type}` : ''}</TableCell>
                        <TableCell className="text-muted-foreground text-sm font-mono">{p.reference}</TableCell>
                        <TableCell className="text-center">
                          <Switch checked={a.is_allowed} onCheckedChange={(v) => toggle(p.id, v)} />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number" min="0"
                            placeholder="∞"
                            disabled={!a.is_allowed}
                            value={a.monthly_quota ?? ''}
                            onChange={e => setQuota(p.id, e.target.value)}
                            className="h-8"
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {filtered.length === 0 && (
                    <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Aucun produit</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button onClick={handleSave} disabled={saving} className="gradient-primary">
            {saving && <Loader2 className="h-4 w-4 animate-spin mr-2" />} Enregistrer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}