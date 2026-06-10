import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Cpu, Search, Package, Boxes, Loader2 } from 'lucide-react';
import type { Tables } from '@/integrations/supabase/types';

type Decoder = Tables<'decoders'> & { orders?: { order_number: string } | null };

const STATUS_LABEL: Record<string, string> = {
  en_stock: 'En stock',
  attribue: 'Attribué',
  vendu: 'Vendu',
};
const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'outline'> = {
  en_stock: 'default',
  attribue: 'secondary',
  vendu: 'outline',
};

const PAGE_SIZE = 50;

const DecodersList = () => {
  const { selectedPaysId } = useAuth();
  const [decoders, setDecoders] = useState<Decoder[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [cartonFilter, setCartonFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);

  const fetchDecoders = async () => {
    setLoading(true);
    let query = supabase.from('decoders').select('*, orders:assigned_order_id(order_number)').order('carton_no').order('serial_number');
    if (selectedPaysId !== 'all') query = query.eq('pays_id', selectedPaysId);
    const { data } = await query;
    setDecoders((data as Decoder[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchDecoders(); setPage(1); }, [selectedPaysId]);

  // Liste des cartons distincts (pour le filtre).
  const cartons = useMemo(
    () => [...new Set(decoders.map(d => d.carton_no))].sort(),
    [decoders]
  );

  const filtered = useMemo(() => decoders.filter(d => {
    const matchSearch = d.serial_number.toLowerCase().includes(search.toLowerCase());
    const matchCarton = cartonFilter === 'all' || d.carton_no === cartonFilter;
    const matchStatus = statusFilter === 'all' || d.status === statusFilter;
    return matchSearch && matchCarton && matchStatus;
  }), [decoders, search, cartonFilter, statusFilter]);

  useEffect(() => { setPage(1); }, [search, cartonFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const totalDecoders = decoders.length;
  const totalCartons = cartons.length;
  const inStock = decoders.filter(d => d.status === 'en_stock').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Décodeurs</h1>
        <p className="text-muted-foreground">Liste des décodeurs par numéro de série, filtrable par carton</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-blue-500/10"><Cpu className="h-5 w-5 text-blue-500" /></div>
          <div><p className="text-2xl font-bold">{totalDecoders}</p><p className="text-sm text-muted-foreground">Décodeurs</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-amber-500/10"><Boxes className="h-5 w-5 text-amber-500" /></div>
          <div><p className="text-2xl font-bold">{totalCartons}</p><p className="text-sm text-muted-foreground">Cartons</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-emerald-500/10"><Package className="h-5 w-5 text-emerald-500" /></div>
          <div><p className="text-2xl font-bold">{inStock}</p><p className="text-sm text-muted-foreground">En stock</p></div>
        </CardContent></Card>
      </div>

      <Card>
        <div className="p-6">
          <div className="flex flex-col md:flex-row md:items-center gap-4 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Rechercher un numéro de série..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <Select value={cartonFilter} onValueChange={setCartonFilter}>
              <SelectTrigger className="w-[200px]"><SelectValue placeholder="Carton (NO)" /></SelectTrigger>
              <SelectContent className="max-h-72">
                <SelectItem value="all">Tous les cartons</SelectItem>
                {cartons.map(c => <SelectItem key={c} value={c}>Carton {c}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[160px]"><SelectValue placeholder="Statut" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous statuts</SelectItem>
                <SelectItem value="en_stock">En stock</SelectItem>
                <SelectItem value="attribue">Attribué</SelectItem>
                <SelectItem value="vendu">Vendu</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {loading ? (
            <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-16">#</TableHead>
                      <TableHead>Carton (NO)</TableHead>
                      <TableHead>Numéro de série</TableHead>
                      <TableHead>Statut</TableHead>
                      <TableHead>Commande</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pageItems.map((d, i) => (
                      <TableRow key={d.id}>
                        <TableCell className="text-muted-foreground text-sm">{(page - 1) * PAGE_SIZE + i + 1}</TableCell>
                        <TableCell><Badge variant="outline" className="font-mono">{d.carton_no}</Badge></TableCell>
                        <TableCell className="font-mono text-sm">{d.serial_number}</TableCell>
                        <TableCell><Badge variant={STATUS_VARIANT[d.status] || 'secondary'}>{STATUS_LABEL[d.status] || d.status}</Badge></TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">{d.orders?.order_number || '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {filtered.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  <Cpu className="h-12 w-12 mx-auto mb-3 opacity-50" />
                  <p>Aucun décodeur trouvé.</p>
                </div>
              )}

              {filtered.length > 0 && (
                <div className="flex items-center justify-between mt-4">
                  <p className="text-sm text-muted-foreground">
                    {filtered.length} décodeur{filtered.length > 1 ? 's' : ''}
                    {cartonFilter !== 'all' && ` — carton ${cartonFilter}`}
                  </p>
                  {totalPages > 1 && (
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Précédent</Button>
                      <span className="text-sm text-muted-foreground">Page {page} / {totalPages}</span>
                      <Button variant="outline" size="sm" disabled={page === totalPages} onClick={() => setPage(p => p + 1)}>Suivant</Button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </Card>
    </div>
  );
};

export default DecodersList;
