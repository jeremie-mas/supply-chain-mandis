import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { PAYS_LIST } from '@/types/auth';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Ticket, Search, Plus, CheckCircle2, UserCheck, Hourglass } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Tables, TablesInsert } from '@/integrations/supabase/types';

type Voucher = Tables<'vouchers'>;
type Formule = Voucher['formule'];
type Status = Voucher['status'];

const FORMULE_LABELS: Record<Formule, string> = {
  friendly: 'Friendly',
  queen: 'Queen',
  king: 'King',
};

const STATUS_LABELS: Record<Status, string> = {
  disponible: 'Disponible',
  attribue: 'Attribué',
  utilise: 'Utilisé',
};

const STATUS_VARIANT: Record<Status, 'default' | 'secondary' | 'outline'> = {
  disponible: 'default',
  attribue: 'secondary',
  utilise: 'outline',
};

const formatCFA = (amount: number) => amount.toLocaleString('fr-FR') + ' F CFA';

const emptyForm = {
  voucher_number: '',
  secret_number: '',
  value: 0,
  expiration_date: '',
  formule: 'friendly' as Formule,
  pays_id: '',
};

const VouchersAdmin = () => {
  const { selectedPaysId } = useAuth();
  const { toast } = useToast();
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [formuleFilter, setFormuleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const fetchVouchers = async () => {
    setLoading(true);
    let query = supabase.from('vouchers').select('*').order('expiration_date', { ascending: true });
    if (selectedPaysId !== 'all') query = query.eq('pays_id', selectedPaysId);
    const { data, error } = await query;
    if (error) toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
    else setVouchers(data || []);
    setLoading(false);
  };

  useEffect(() => { fetchVouchers(); }, [selectedPaysId]);

  const openCreate = () => {
    setForm({ ...emptyForm, pays_id: selectedPaysId !== 'all' ? selectedPaysId : '' });
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (!form.voucher_number || !form.secret_number || !form.expiration_date) {
      toast({ title: 'Erreur', description: 'Numéro, code secret et date d\'expiration sont obligatoires.', variant: 'destructive' });
      return;
    }
    setSaving(true);
    const insert: TablesInsert<'vouchers'> = {
      voucher_number: form.voucher_number,
      secret_number: form.secret_number,
      value: form.value,
      expiration_date: form.expiration_date,
      formule: form.formule,
      pays_id: form.pays_id || null,
    };
    const { error } = await supabase.from('vouchers').insert(insert);
    if (error) toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
    else { toast({ title: 'Voucher enregistré' }); setFormOpen(false); fetchVouchers(); }
    setSaving(false);
  };

  const getPaysName = (id: string | null) => (id ? PAYS_LIST.find(p => p.id === id)?.nom || id : '—');

  const filtered = vouchers.filter(v => {
    const matchSearch = v.voucher_number.toLowerCase().includes(search.toLowerCase());
    const matchFormule = formuleFilter === 'all' || v.formule === formuleFilter;
    const matchStatus = statusFilter === 'all' || v.status === statusFilter;
    return matchSearch && matchFormule && matchStatus;
  });

  const total = vouchers.length;
  const available = vouchers.filter(v => v.status === 'disponible').length;
  const assigned = vouchers.filter(v => v.status === 'attribue').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-foreground">Vouchers</h2>
          <p className="text-muted-foreground">Liste de tous les vouchers en base, filtrable par catégorie.</p>
        </div>
        <Button onClick={openCreate}><Plus className="h-4 w-4 mr-2" />Enregistrer un voucher</Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-blue-500/10"><Ticket className="h-5 w-5 text-blue-500" /></div>
          <div><p className="text-2xl font-bold">{total}</p><p className="text-sm text-muted-foreground">Total</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-emerald-500/10"><CheckCircle2 className="h-5 w-5 text-emerald-500" /></div>
          <div><p className="text-2xl font-bold">{available}</p><p className="text-sm text-muted-foreground">Disponibles</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-amber-500/10"><UserCheck className="h-5 w-5 text-amber-500" /></div>
          <div><p className="text-2xl font-bold">{assigned}</p><p className="text-sm text-muted-foreground">Attribués</p></div>
        </CardContent></Card>
      </div>

      <Card>
        <div className="p-6">
          <div className="flex flex-col md:flex-row md:items-center gap-4 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Rechercher un numéro de voucher..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} />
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
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[160px]"><SelectValue placeholder="Statut" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous statuts</SelectItem>
                <SelectItem value="disponible">Disponible</SelectItem>
                <SelectItem value="attribue">Attribué</SelectItem>
                <SelectItem value="utilise">Utilisé</SelectItem>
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
                    <TableHead>Pays</TableHead>
                    <TableHead>Statut</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map(voucher => (
                    <TableRow key={voucher.id}>
                      <TableCell className="font-mono text-sm">{voucher.voucher_number}</TableCell>
                      <TableCell className="font-mono text-sm">{voucher.secret_number}</TableCell>
                      <TableCell><Badge variant="outline">{FORMULE_LABELS[voucher.formule]}</Badge></TableCell>
                      <TableCell className="text-right text-sm">{formatCFA(voucher.value)}</TableCell>
                      <TableCell className="text-sm">{new Date(voucher.expiration_date).toLocaleDateString('fr-FR')}</TableCell>
                      <TableCell className="text-sm">{getPaysName(voucher.pays_id)}</TableCell>
                      <TableCell><Badge variant={STATUS_VARIANT[voucher.status]}>{STATUS_LABELS[voucher.status]}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          {!loading && filtered.length === 0 && (
            <div className="text-center py-8 text-muted-foreground">
              <Hourglass className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p>Aucun voucher trouvé.</p>
            </div>
          )}
        </div>
      </Card>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Enregistrer un voucher</DialogTitle>
            <DialogDescription>Ajoutez un voucher à la base.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Numéro du voucher *</Label>
                <Input value={form.voucher_number} onChange={e => setForm(f => ({ ...f, voucher_number: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Code secret *</Label>
                <Input value={form.secret_number} onChange={e => setForm(f => ({ ...f, secret_number: e.target.value }))} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Valeur (F CFA)</Label>
                <Input type="number" value={form.value} onChange={e => setForm(f => ({ ...f, value: parseInt(e.target.value) || 0 }))} />
              </div>
              <div className="space-y-2">
                <Label>Date d'expiration *</Label>
                <Input type="date" value={form.expiration_date} onChange={e => setForm(f => ({ ...f, expiration_date: e.target.value }))} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Catégorie (formule)</Label>
                <Select value={form.formule} onValueChange={val => setForm(f => ({ ...f, formule: val as Formule }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="friendly">Friendly</SelectItem>
                    <SelectItem value="queen">Queen</SelectItem>
                    <SelectItem value="king">King</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Pays</Label>
                <Select value={form.pays_id} onValueChange={val => setForm(f => ({ ...f, pays_id: val }))}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                  <SelectContent>
                    {PAYS_LIST.filter(p => p.id !== 'all').map(p => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Annuler</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? 'Enregistrement...' : 'Enregistrer'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default VouchersAdmin;
