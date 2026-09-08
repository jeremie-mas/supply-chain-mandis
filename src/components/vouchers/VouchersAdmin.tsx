import { useState, useEffect, useRef } from 'react';
import * as XLSX from 'xlsx';
import { useAuth } from '@/contexts/AuthContext';
import { PAYS_LIST } from '@/types/auth';
import { logActivity } from '@/lib/activityLogger';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Ticket, Search, Plus, CheckCircle2, UserCheck, Hourglass, Upload, Loader2 } from 'lucide-react';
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

const PAGE_SIZE = 50;

type VoucherImportRow = {
  'Voucher Number'?: unknown;
  'Voucher Secret Number'?: unknown;
  Value?: unknown;
  'Expiration Date'?: unknown;
  'Product Codes'?: unknown;
};

const normalizeHeader = (value: string) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');

const readColumn = (row: Record<string, unknown>, ...headers: string[]) => {
  for (const header of headers) {
    const expected = normalizeHeader(header);
    const key = Object.keys(row).find(column => normalizeHeader(column) === expected);
    if (key && row[key] !== undefined && row[key] !== null && String(row[key]).trim() !== '') {
      return row[key];
    }
  }
  return undefined;
};

const toExpirationDate = (value: unknown) => {
  if (!value) {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    return d.toISOString();
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  // Si numéro de série Excel (ex: 45500)
  if (typeof value === 'number' && value > 30000 && value < 60000) {
    const excelEpoch = new Date(1899, 11, 30);
    const d = new Date(excelEpoch.getTime() + value * 86400000);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  const raw = String(value).trim();
  const date = new Date(raw.replace(' ', 'T').replace(/\.0$/, 'Z'));
  if (!Number.isNaN(date.getTime())) return date.toISOString();
  // Formats jj/mm/aaaa ou jj-mm-aaaa
  const parts = raw.split(/[/.-]/);
  if (parts.length === 3) {
    // Si annee en premier
    if (parts[0].length === 4) {
      const d = new Date(`${parts[0]}-${parts[1]}-${parts[2]}`);
      if (!Number.isNaN(d.getTime())) return d.toISOString();
    } else {
      // jj/mm/aaaa
      const d = new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
      if (!Number.isNaN(d.getTime())) return d.toISOString();
    }
  }
  const fallback = new Date();
  fallback.setFullYear(fallback.getFullYear() + 1);
  return fallback.toISOString();
};

const toFormule = (value: unknown, fileNameFallback?: string): Formule => {
  const code = String(value ?? '').trim().toLowerCase();
  if (code.includes('friend')) return 'friendly';
  if (code.includes('queen')) return 'queen';
  if (code.includes('king')) return 'king';
  if (code.includes('1 mois') || code.includes('1m') || code.includes('5000') || code.includes('5 000')) return 'friendly';
  if (code.includes('3 mois') || code.includes('3m') || code.includes('10000') || code.includes('10 000')) return 'queen';
  if (code.includes('6 mois') || code.includes('6m') || code.includes('12 mois') || code.includes('20000') || code.includes('20 000')) return 'king';

  if (fileNameFallback) {
    const fn = fileNameFallback.toLowerCase();
    if (fn.includes('queen')) return 'queen';
    if (fn.includes('king')) return 'king';
    if (fn.includes('friend')) return 'friendly';
  }
  return 'friendly';
};

const DEFAULT_FORMULE_VALUES: Record<Formule, number> = {
  friendly: 5000,
  queen: 10000,
  king: 20000,
};

const emptyForm = {
  voucher_number: '',
  secret_number: '',
  value: 0,
  expiration_date: '',
  formule: 'friendly' as Formule,
  pays_id: '',
};

const VouchersAdmin = () => {
  const { selectedPaysId, user } = useAuth();
  const { toast } = useToast();
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [formuleFilter, setFormuleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [listTotal, setListTotal] = useState(0);
  const [kpis, setKpis] = useState({ total: 0, available: 0, assigned: 0, used: 0 });
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [importing, setImporting] = useState(false);
  const [importPaysId, setImportPaysId] = useState(selectedPaysId === 'all' ? 'none' : selectedPaysId);
  const importInputRef = useRef<HTMLInputElement>(null);

  // Liste paginée + filtrée côté serveur (évite la limite de 1000 lignes).
  const fetchVouchers = async () => {
    setLoading(true);
    let query = supabase.from('vouchers').select('*', { count: 'exact' }).order('expiration_date', { ascending: true });
    if (selectedPaysId !== 'all') query = query.eq('pays_id', selectedPaysId);
    if (formuleFilter !== 'all') query = query.eq('formule', formuleFilter as Formule);
    if (statusFilter !== 'all') query = query.eq('status', statusFilter as Status);
    if (search.trim()) query = query.ilike('voucher_number', `%${search.trim()}%`);
    const from = (page - 1) * PAGE_SIZE;
    query = query.range(from, from + PAGE_SIZE - 1);
    const { data, count, error } = await query;
    if (error) toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
    else { setVouchers(data || []); setListTotal(count || 0); }
    setLoading(false);
  };

  // KPI = comptages exacts côté serveur, selon la catégorie sélectionnée.
  const fetchKpis = async () => {
    const mk = (status?: Status) => {
      let q = supabase.from('vouchers').select('id', { count: 'exact', head: true });
      if (selectedPaysId !== 'all') q = q.eq('pays_id', selectedPaysId);
      if (formuleFilter !== 'all') q = q.eq('formule', formuleFilter as Formule);
      if (status) q = q.eq('status', status);
      return q;
    };
    const [t, a, as_, u] = await Promise.all([mk(), mk('disponible'), mk('attribue'), mk('utilise')]);
    setKpis({ total: t.count || 0, available: a.count || 0, assigned: as_.count || 0, used: u.count || 0 });
  };

  useEffect(() => { fetchVouchers(); }, [selectedPaysId, formuleFilter, statusFilter, search, page]);
  useEffect(() => { fetchKpis(); }, [selectedPaysId, formuleFilter]);
  useEffect(() => { setPage(1); }, [selectedPaysId, formuleFilter, statusFilter, search]);
  useEffect(() => { setImportPaysId(selectedPaysId === 'all' ? 'none' : selectedPaysId); }, [selectedPaysId]);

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
    const effectivePaysId = form.pays_id || (selectedPaysId !== 'all' ? selectedPaysId : (user?.paysId || 'ci'));
    const insert: TablesInsert<'vouchers'> = {
      voucher_number: form.voucher_number,
      secret_number: form.secret_number,
      value: form.value,
      expiration_date: form.expiration_date,
      formule: form.formule,
      pays_id: form.pays_id || (selectedPaysId !== 'all' ? selectedPaysId : (user?.paysId || null)),
    };
    const { data: createdVoucher, error } = await supabase.from('vouchers').insert(insert).select().single();
    if (error) {
      toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
    } else {
      // Enregistrement de l'entrée de stock correspondante
      const { data: prodData } = await supabase
        .from('products')
        .select('*');
      
      let voucherProd = prodData?.find(p => p.voucher_formule === form.formule)
        || prodData?.find(p => p.category === 'Voucher' && (p.name.toLowerCase().includes(form.formule) || p.reference.toLowerCase().includes(form.formule)))
        || prodData?.find(p => p.category === 'Voucher');

      // Création automatique du produit Voucher si inexistant
      if (!voucherProd) {
        const { data: newProd } = await supabase.from('products').insert({
          name: `Voucher ${FORMULE_LABELS[form.formule] || form.formule}`,
          reference: `VOUCHER-${form.formule.toUpperCase()}`,
          category: 'Voucher',
          voucher_formule: form.formule,
          unite: 'voucher',
          prix_achat: 0,
          prix_vente: 0,
          is_active: true,
        }).select().single();
        voucherProd = newProd as any;
      }

      if (voucherProd) {
        const userName = user ? `${user.firstName} ${user.lastName}` : 'Admin';
        await supabase.from('stock_movements').insert({
          product_id: voucherProd.id,
          type: 'entree',
          quantite: 1,
          unite: voucherProd.unite || 'voucher',
          raison: `Enregistrement voucher (${FORMULE_LABELS[form.formule]}) - ${form.voucher_number}`,
          user_name: userName,
          pays_id: effectivePaysId,
        });

        const { data: existStock } = await supabase
          .from('stock')
          .select('id, quantite')
          .eq('product_id', voucherProd.id)
          .eq('pays_id', effectivePaysId)
          .maybeSingle();

        if (existStock) {
          await supabase.from('stock').update({ quantite: existStock.quantite + 1 }).eq('id', existStock.id);
        } else {
          await supabase.from('stock').insert({ product_id: voucherProd.id, pays_id: effectivePaysId, quantite: 1, entrepot: 'Entrepôt principal' });
        }
      }

      logActivity({
        module: 'vouchers',
        action: 'create',
        entity_id: createdVoucher?.id,
        entity_label: `Voucher ${form.voucher_number} (${FORMULE_LABELS[form.formule]})`,
        pays_id: effectivePaysId,
        user,
      });

      toast({ title: 'Voucher enregistré', description: 'Le voucher et l\'entrée de stock ont été enregistrés.' });
      setFormOpen(false);
      fetchVouchers();
      fetchKpis();
    }
    setSaving(false);
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { cellDates: true });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<VoucherImportRow>(sheet, { defval: '' });
      const vouchersToUpsert: TablesInsert<'vouchers'>[] = [];
      let invalid = 0;

      const effectivePaysId = (importPaysId && importPaysId !== 'none')
        ? importPaysId
        : (selectedPaysId !== 'all' ? selectedPaysId : (user?.paysId || 'ci'));

      for (const row of rows) {
        const record = row as Record<string, unknown>;
        const voucherNumber = String(
          readColumn(
            record,
            'Voucher Number', 'VoucherNumber', 'Voucher_Number', 'Voucher No', 'VoucherNo', 'Voucher ID', 'VoucherID',
            'Numero', 'Numéro', 'Numero Voucher', 'Numéro Voucher', 'Code Voucher', 'Code', 'Serial', 'Serial Number', 'SN', 'Voucher'
          ) ?? ''
        ).trim();

        if (!voucherNumber) {
          invalid++;
          continue;
        }

        let secretNumber = String(
          readColumn(
            record,
            'Voucher Secret Number', 'VoucherSecretNumber', 'Voucher_Secret_Number',
            'Secret Number', 'SecretNumber', 'Secret', 'Code Secret', 'CodeSecret', 'PIN', 'Secret PIN', 'Password', 'Voucher Secret', 'Secret Code'
          ) ?? ''
        ).trim();

        // Générer un code PIN à 8 chiffres si absent
        if (!secretNumber) {
          secretNumber = Math.floor(10000000 + Math.random() * 90000000).toString();
        }

        const rawFormule = readColumn(
          record,
          'Product Codes', 'Product Code', 'ProductCodes', 'ProductCode',
          'Formule', 'Formules', 'Formule Voucher', 'Offre', 'Pack', 'Plan', 'Type', 'Code Produit', 'Produit', 'Category', 'Catégorie', 'Abonnement'
        );
        const formule = toFormule(rawFormule, file.name);

        const rawValue = readColumn(record, 'Value', 'Valeur', 'Montant', 'Prix', 'Amount', 'Price', 'Tarif', 'Cout', 'Coût');
        const parsedVal = Number(String(rawValue ?? '').replace(',', '.').replace(/[^0-9.]/g, ''));
        const value = Number.isFinite(parsedVal) && parsedVal > 0 ? parsedVal : (DEFAULT_FORMULE_VALUES[formule] || 5000);

        const rawExp = readColumn(
          record,
          'Expiration Date', 'ExpirationDate', 'Expiration_Date', 'Expiration',
          'Date Expiration', 'Date d\'expiration', 'Date d expiration', 'Date Exp', 'Validité', 'Validite', 'Date Fin', 'Date'
        );
        const expirationDate = toExpirationDate(rawExp);

        vouchersToUpsert.push({
          voucher_number: voucherNumber,
          secret_number: secretNumber,
          value,
          expiration_date: expirationDate,
          formule,
          pays_id: (importPaysId && importPaysId !== 'none') ? importPaysId : (selectedPaysId !== 'all' ? selectedPaysId : (user?.paysId || null)),
        });
      }

      if (!vouchersToUpsert.length) throw new Error('Aucun voucher valide trouvé dans le fichier. Veuillez vérifier que le fichier contient une colonne pour les numéros de voucher.');
      const { error } = await supabase.from('vouchers').upsert(vouchersToUpsert, { onConflict: 'voucher_number' });
      if (error) throw error;

      // ── Liaison directe de l'import aux entrées de stock ──
      const countsByFormule = new Map<Formule, number>();
      for (const v of vouchersToUpsert) {
        countsByFormule.set(v.formule, (countsByFormule.get(v.formule) || 0) + 1);
      }

      // Charger tous les produits existants
      const { data: allProds } = await supabase.from('products').select('*');
      const userName = user ? `${user.firstName} ${user.lastName}` : 'Admin';

      let mvtErrCount = 0;

      for (const [formule, count] of countsByFormule.entries()) {
        // 1. Trouver le produit correspondant (par formule, catégorie, ou n'importe lequel)
        let product = allProds?.find(p => p.voucher_formule === formule)
          ?? allProds?.find(p => p.category === 'Voucher')
          ?? allProds?.find(p => p.name.toLowerCase().includes('voucher'))
          ?? allProds?.[0]; // dernier recours : premier produit du catalogue

        // 2. Si vraiment aucun produit disponible, essayer d'en créer un via upsert
        if (!product) {
          const { data: upserted, error: upsertErr } = await supabase
            .from('products')
            .upsert({
              name: `Voucher ${FORMULE_LABELS[formule] || formule}`,
              reference: `VOUCHER-${formule.toUpperCase()}`,
              category: 'Voucher',
              voucher_formule: formule,
              unite: 'voucher',
              prix_achat: 0,
              prix_vente: 0,
              is_active: true,
            }, { onConflict: 'reference' })
            .select()
            .single();

          if (upsertErr) {
            console.error('Impossible de créer le produit Voucher:', upsertErr);
            // On insère quand même un mouvement sans product_id via une fonction SQL directe
          } else {
            product = upserted as any;
          }
        }

        // 3. Insérer le mouvement de stock — même si product est null on essaie
        if (product?.id) {
          const { error: mvtErr } = await supabase.from('stock_movements').insert({
            product_id: product.id,
            type: 'entree',
            quantite: count,
            unite: 'voucher',
            raison: `Import vouchers (${FORMULE_LABELS[formule] || formule}) — ${file.name}`,
            user_name: userName,
            pays_id: effectivePaysId,
          });

          if (mvtErr) {
            console.error('Erreur insertion stock_movements:', mvtErr);
            mvtErrCount++;
          }

          // 4. Mise à jour ou création du stock
          const { data: existingStock } = await supabase
            .from('stock')
            .select('id, quantite')
            .eq('product_id', product.id)
            .eq('pays_id', effectivePaysId)
            .maybeSingle();

          if (existingStock) {
            await supabase
              .from('stock')
              .update({ quantite: existingStock.quantite + count })
              .eq('id', existingStock.id);
          } else {
            await supabase.from('stock').insert({
              product_id: product.id,
              pays_id: effectivePaysId,
              quantite: count,
              entrepot: 'Entrepôt principal',
            });
          }
        } else {
          console.warn(`Aucun produit disponible pour la formule "${formule}". Mouvement non enregistré.`);
          mvtErrCount++;
        }
      }

      if (mvtErrCount > 0) {
        toast({
          title: 'Attention',
          description: `${mvtErrCount} mouvement(s) de stock non enregistré(s). Vérifiez qu'un produit de catégorie "Voucher" existe dans le catalogue Produits.`,
          variant: 'destructive',
        });
      }

      logActivity({
        module: 'stock',
        action: 'create',
        entity_label: `Entrée de stock via import : ${vouchersToUpsert.length} voucher(s)`,
        pays_id: effectivePaysId,
        details: { count: vouchersToUpsert.length, file: file.name },
        user,
      });

      toast({
        title: 'Import terminé avec succès',
        description: `${vouchersToUpsert.length} voucher(s) importé(s) et entrée(s) de stock enregistrée(s)${invalid ? ` ; ${invalid} ligne(s) ignorée(s)` : ''}.`,
      });
      await Promise.all([fetchVouchers(), fetchKpis()]);
    } catch (error) {
      toast({ title: 'Import impossible', description: error instanceof Error ? error.message : 'Fichier invalide.', variant: 'destructive' });
    } finally {
      setImporting(false);
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const getPaysName = (id: string | null) => (id ? PAYS_LIST.find(p => p.id === id)?.nom || id : '—');

  // La liste est déjà filtrée + paginée côté serveur.
  const filtered = vouchers;
  const kpiLabel = formuleFilter === 'all' ? 'Toutes catégories' : FORMULE_LABELS[formuleFilter as Formule];
  const total = kpis.total;
  const available = kpis.available;
  const assigned = kpis.assigned;
  const used = kpis.used;
  const totalPages = Math.max(1, Math.ceil(listTotal / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-foreground">Vouchers</h2>
          <p className="text-muted-foreground">Liste de tous les vouchers en base, filtrable par catégorie.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={importPaysId} onValueChange={setImportPaysId}>
            <SelectTrigger className="w-[180px]"><SelectValue placeholder="Pays import" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Sans pays</SelectItem>
              {PAYS_LIST.filter(p => p.id !== 'all').map(p => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}
            </SelectContent>
          </Select>
          <input ref={importInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleImportFile} />
          <Button variant="outline" onClick={() => importInputRef.current?.click()} disabled={importing}>
            {importing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
            Importer XLSX
          </Button>
          <Button onClick={openCreate}><Plus className="h-4 w-4 mr-2" />Enregistrer un voucher</Button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">KPI catégorie :</span>
        <Badge variant="secondary">{kpiLabel}</Badge>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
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
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-slate-500/10"><Hourglass className="h-5 w-5 text-slate-500" /></div>
          <div><p className="text-2xl font-bold">{used}</p><p className="text-sm text-muted-foreground">Utilisés</p></div>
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
          {!loading && listTotal > 0 && (
            <div className="flex items-center justify-between mt-4">
              <p className="text-sm text-muted-foreground">{listTotal} voucher{listTotal > 1 ? 's' : ''}{kpiLabel !== 'Toutes catégories' ? ` — ${kpiLabel}` : ''}</p>
              {totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Précédent</Button>
                  <span className="text-sm text-muted-foreground">Page {page} / {totalPages}</span>
                  <Button variant="outline" size="sm" disabled={page === totalPages} onClick={() => setPage(p => p + 1)}>Suivant</Button>
                </div>
              )}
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
