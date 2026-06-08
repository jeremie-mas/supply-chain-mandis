import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Ticket, Search, Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import type { Tables } from '@/integrations/supabase/types';

type Voucher = Tables<'vouchers'>;
type Formule = Voucher['formule'];

const FORMULE_LABELS: Record<Formule, string> = {
  friendly: 'Friendly',
  queen: 'Queen',
  king: 'King',
};

const formatCFA = (amount: number) => amount.toLocaleString('fr-FR') + ' F CFA';

const MyVouchers = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [formuleFilter, setFormuleFilter] = useState<string>('all');
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const fetchVouchers = async () => {
      if (!user) return;
      setLoading(true);
      const { data, error } = await supabase
        .from('vouchers')
        .select('*')
        .eq('assigned_to_user_id', user.id)
        .order('expiration_date', { ascending: true });
      if (error) toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
      else setVouchers(data || []);
      setLoading(false);
    };
    fetchVouchers();
  }, [user, toast]);

  const filtered = vouchers.filter(v => {
    const matchSearch = v.voucher_number.toLowerCase().includes(search.toLowerCase());
    const matchFormule = formuleFilter === 'all' || v.formule === formuleFilter;
    return matchSearch && matchFormule;
  });

  const toggleReveal = (id: string) => setRevealed(r => ({ ...r, [id]: !r[id] }));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">Mes Vouchers</h2>
        <p className="text-muted-foreground">Vouchers attribués à vos commandes.</p>
      </div>

      <Card>
        <div className="p-6">
          <div className="flex flex-col md:flex-row md:items-center gap-4 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Rechercher un numéro..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <Select value={formuleFilter} onValueChange={setFormuleFilter}>
              <SelectTrigger className="w-[170px]"><SelectValue placeholder="Catégorie" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes catégories</SelectItem>
                <SelectItem value="friendly">Friendly</SelectItem>
                <SelectItem value="queen">Queen</SelectItem>
                <SelectItem value="king">King</SelectItem>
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
                    <TableHead>Numéro</TableHead>
                    <TableHead>Code secret</TableHead>
                    <TableHead>Catégorie</TableHead>
                    <TableHead className="text-right">Valeur</TableHead>
                    <TableHead>Expiration</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map(voucher => (
                    <TableRow key={voucher.id}>
                      <TableCell className="font-mono text-sm">{voucher.voucher_number}</TableCell>
                      <TableCell className="font-mono text-sm">
                        <div className="flex items-center gap-2">
                          <span>{revealed[voucher.id] ? voucher.secret_number : '••••••••'}</span>
                          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => toggleReveal(voucher.id)}>
                            {revealed[voucher.id] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </Button>
                        </div>
                      </TableCell>
                      <TableCell><Badge variant="outline">{FORMULE_LABELS[voucher.formule]}</Badge></TableCell>
                      <TableCell className="text-right text-sm">{formatCFA(voucher.value)}</TableCell>
                      <TableCell className="text-sm">{new Date(voucher.expiration_date).toLocaleDateString('fr-FR')}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          {!loading && filtered.length === 0 && (
            <div className="text-center py-8 text-muted-foreground">
              <Ticket className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p>Aucun voucher attribué pour le moment.</p>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
};

export default MyVouchers;
