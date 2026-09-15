import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { Plus, CheckCircle2, XCircle, Image as ImageIcon, Loader2, Tv, Clock, CheckCircle, Calendar } from 'lucide-react';
import { LocalityValue, CommercialTerrainLocalitySelector } from '@/components/LocalitySelector';
import { useViewSettings } from '@/hooks/useModuleAccess';

type Kind = 'pdv' | 'boutique' | 'showroom';

const KIND_LABEL: Record<Kind, string> = {
  pdv: 'PDV',
  boutique: 'Boutique',
  showroom: 'Showroom',
};

const FORMULES = ['Tout Star', 'Tout Africa', 'Access', 'Évasion', 'Famille', 'Tout Confort'];
const DUREES = ['1 mois', '3 mois', '6 mois', '12 mois'];
const SUB_TYPES = ['Nouveau', 'Réabonnement', 'Upgrade'];
const ID_TYPES = ['CNI', 'Passeport', 'Permis', 'Carte consulaire'];

function defaultKindForRole(role?: string): Kind {
  if (role === 'point_de_vente') return 'pdv';
  if (role === 'vendeur') return 'showroom';
  return 'boutique'; // boutique + commercial_terrain
}

function statusBadge(s: string) {
  const map: Record<string, { label: string; cls: string }> = {
    en_attente: { label: 'En attente', cls: 'bg-amber-500/15 text-amber-500 border-amber-500/30' },
    validee_do: { label: 'Validée DO', cls: 'bg-blue-500/15 text-blue-400 border-blue-500/30' },
    validee_ventes: { label: 'Validée Ventes', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' },
    validee: { label: 'Validée', cls: 'bg-emerald-600/20 text-emerald-400 border-emerald-600/40' },
    refusee: { label: 'Refusée', cls: 'bg-red-500/15 text-red-400 border-red-500/30' },
  };
  const v = map[s] || { label: s, cls: '' };
  return <Badge variant="outline" className={v.cls}>{v.label}</Badge>;
}

export default function Subscriptions() {
  const { user } = useAuth();
  const { isColumnVisible: col } = useViewSettings('subscriptions');
  const role = user?.role;
  const isCreator = ['point_de_vente', 'boutique', 'commercial_terrain', 'vendeur', 'responsable_regional'].includes(role || '');
  const isValidator = ['manager_general', 'directeur_operations', 'responsable_ventes', 'administrateur', 'responsable_regional'].includes(role || '');
  const isOpsCountry = role === 'responsable_operations_pays';

  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<string>('all');

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('subscriptions')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) toast.error(error.message);
    setRows(data || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    if (tab === 'all') return rows;
    return rows.filter(r => r.status === tab);
  }, [rows, tab]);

  const stats = useMemo(() => {
    const total = rows.length;
    const enAttente = rows.filter(r => r.status === 'en_attente').length;
    const valides = rows.filter(r => ['validee_do', 'validee_ventes', 'validee'].includes(r.status)).length;
    const thisMonth = rows.filter(r => {
      const d = new Date(r.created_at);
      const now = new Date();
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }).length;
    return { total, enAttente, valides, thisMonth };
  }, [rows]);

  const handleValidate = async (id: string, next: 'validee_do' | 'validee_ventes' | 'validee' | 'refusee') => {
    const payload: any = { status: next };
    if (next === 'validee_do') {
      payload.validation_do_at = new Date().toISOString();
      payload.validation_do_by = user?.id;
      payload.validation_do_by_name = `${user?.firstName} ${user?.lastName}`.trim();
    }
    if (next === 'validee_ventes' || next === 'validee') {
      payload.validation_ventes_at = new Date().toISOString();
      payload.validation_ventes_by = user?.id;
      payload.validation_ventes_by_name = `${user?.firstName} ${user?.lastName}`.trim();
      payload.status = 'validee';
    }
    if (next === 'refusee') {
      const reason = prompt('Motif du refus ?') || 'Non spécifié';
      payload.refusal_reason = reason;
    }
    const { error } = await supabase.from('subscriptions').update(payload).eq('id', id);
    if (error) return toast.error(error.message);

    // Sync voucher status
    const sub = rows.find(r => r.id === id);
    if (sub?.voucher_id) {
      if (next === 'validee') {
        await supabase.from('vouchers').update({ status: 'utilise' }).eq('id', sub.voucher_id);
      } else if (next === 'refusee') {
        await supabase.from('vouchers').update({ status: 'disponible' }).eq('id', sub.voucher_id);
      }
    }

    toast.success('Mise à jour effectuée');
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Abonnements</h1>
          <p className="text-muted-foreground">Saisie & suivi des abonnements PDV, Boutique et Showroom</p>
        </div>
        {isCreator && col('btn_nouveau') && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="h-4 w-4" /> Nouvel abonnement</Button>
            </DialogTrigger>
            <SubscriptionFormDialog onClose={() => { setOpen(false); load(); }} />
          </Dialog>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {col('kpi_total') && (
          <Card><CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-primary/10 text-primary"><Tv className="h-5 w-5" /></div>
            <div><p className="text-xl font-bold">{stats.total}</p><p className="text-xs text-muted-foreground">Total abonnements</p></div>
          </CardContent></Card>
        )}
        {col('kpi_en_attente') && (
          <Card><CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600"><Clock className="h-5 w-5" /></div>
            <div><p className="text-xl font-bold">{stats.enAttente}</p><p className="text-xs text-muted-foreground">En attente</p></div>
          </CardContent></Card>
        )}
        {col('kpi_valides') && (
          <Card><CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600"><CheckCircle className="h-5 w-5" /></div>
            <div><p className="text-xl font-bold">{stats.valides}</p><p className="text-xs text-muted-foreground">Validés</p></div>
          </CardContent></Card>
        )}
        {col('kpi_mensuels') && (
          <Card><CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-600"><Calendar className="h-5 w-5" /></div>
            <div><p className="text-xl font-bold">{stats.thisMonth}</p><p className="text-xs text-muted-foreground">Ce mois-ci</p></div>
          </CardContent></Card>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Liste des abonnements</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="mb-4">
              <TabsTrigger value="all">Tous</TabsTrigger>
              <TabsTrigger value="en_attente">En attente</TabsTrigger>
              <TabsTrigger value="validee_do">Validés DO</TabsTrigger>
              <TabsTrigger value="validee">Validés</TabsTrigger>
              <TabsTrigger value="refusee">Refusés</TabsTrigger>
            </TabsList>
            <TabsContent value={tab}>
              {loading ? (
                <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
              ) : filtered.length === 0 ? (
                <p className="text-center text-muted-foreground py-12">Aucun abonnement</p>
              ) : (
                <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Type</TableHead>
                      {col('client_name') && <TableHead>Client</TableHead>}
                      {col('voucher_number') && <TableHead>Décodeur</TableHead>}
                      {col('voucher_number') && <TableHead>Voucher</TableHead>}
                      {col('formule') && <TableHead>Formule</TableHead>}
                      {col('formule') && <TableHead>Durée</TableHead>}
                      {col('montant') && <TableHead className="text-right">Montant</TableHead>}
                      {col('status') && <TableHead>Statut</TableHead>}
                      <TableHead>Créé par</TableHead>
                      {col('date_debut') && <TableHead>Date</TableHead>}
                      <TableHead>Photo</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map(r => (
                      <TableRow key={r.id}>
                        <TableCell><Badge variant="secondary">{KIND_LABEL[r.kind as Kind]}</Badge></TableCell>
                        {col('client_name') && <TableCell className="font-medium">{r.client_name}</TableCell>}
                        {col('voucher_number') && <TableCell className="font-mono text-xs">{r.decoder_number || '—'}</TableCell>}
                        {col('voucher_number') && <TableCell className="font-mono text-xs">{r.voucher_number || '—'}</TableCell>}
                        {col('formule') && <TableCell>{r.formula || '—'}</TableCell>}
                        {col('formule') && <TableCell>{r.duration || '—'}</TableCell>}
                        {col('montant') && <TableCell className="text-right font-semibold">{r.montant ? `${r.montant.toLocaleString('fr-FR')} F` : '—'}</TableCell>}
                        {col('status') && <TableCell>{statusBadge(r.status)}</TableCell>}
                        <TableCell className="text-sm">{r.created_by_name || '—'}</TableCell>
                        {col('date_debut') && <TableCell className="text-sm text-muted-foreground">{new Date(r.created_at).toLocaleDateString('fr-FR')}</TableCell>}
                        <TableCell>
                          {r.photo_url ? (
                            <button
                              type="button"
                              onClick={async () => {
                                const key = r.photo_url!.startsWith('http')
                                  ? r.photo_url!.split('/subscriptions/')[1]
                                  : r.photo_url!;
                                if (!key) return;
                                const { data, error } = await supabase.storage.from('subscriptions').createSignedUrl(key, 60);
                                if (!error && data) window.open(data.signedUrl, '_blank');
                              }}
                              className="text-primary inline-flex items-center gap-1 text-xs"
                            >
                              <ImageIcon className="h-3.5 w-3.5" /> Voir
                            </button>
                          ) : '—'}
                        </TableCell>
                        <TableCell className="text-right space-x-2">
                          {(isValidator || isOpsCountry) && r.status === 'en_attente' && (
                            <Button size="sm" variant="outline" onClick={() => handleValidate(r.id, 'validee_do')}>
                              <CheckCircle2 className="h-3.5 w-3.5" /> DO
                            </Button>
                          )}
                          {isValidator && r.status === 'validee_do' && (
                            <Button size="sm" onClick={() => handleValidate(r.id, 'validee')}>
                              <CheckCircle2 className="h-3.5 w-3.5" /> Valider
                            </Button>
                          )}
                          {isValidator && ['en_attente','validee_do'].includes(r.status) && (
                            <Button size="sm" variant="destructive" onClick={() => handleValidate(r.id, 'refusee')}>
                              <XCircle className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}

function SubscriptionFormDialog({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const allowedKinds: Kind[] = useMemo(() => {
    if (user?.role === 'point_de_vente') return ['pdv'];
    if (user?.role === 'vendeur') return ['showroom'];
    return ['boutique']; // boutique + commercial_terrain + responsable_regional
  }, [user?.role]);

  const [kind, setKind] = useState<Kind>(allowedKinds[0] || defaultKindForRole(user?.role));
  const [submitting, setSubmitting] = useState(false);
  const autoShopName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim();
  const autoLocality = user?.localite || '';
  const [form, setForm] = useState<Record<string, any>>({
    shop_name: autoShopName,
    locality: autoLocality,
  });
  const [photo, setPhoto] = useState<File | null>(null);
  const [locality, setLocality] = useState<LocalityValue>({});
  const isCommercialTerrain = user?.role === 'commercial_terrain' || user?.role === 'responsable_regional';

  // Vouchers disponibles pour ce pays
  const [availableVouchers, setAvailableVouchers] = useState<Array<{ id: string; voucher_number: string; formule: string; value: number }>>([]);
  const [selectedVoucherId, setSelectedVoucherId] = useState('');

  useEffect(() => {
    const fetchVouchers = async () => {
      if (!user?.paysId) return;
      const { data } = await supabase
        .from('vouchers')
        .select('id, voucher_number, formule, value')
        .eq('status', 'disponible')
        .eq('pays_id', user.paysId)
        .order('formule')
        .limit(200);
      setAvailableVouchers(data || []);
    };
    fetchVouchers();
  }, [user?.paysId]);

  const setF = (k: string, v: any) => setForm(prev => ({ ...prev, [k]: v }));

  const submit = async () => {
    if (!user) return;
    if (!form.client_name) return toast.error('Le nom du client est requis');
    if (!form.decoder_number) return toast.error('Le numéro de décodeur est requis');
    if (!selectedVoucherId) return toast.error('Sélectionnez un voucher pour cet abonnement');
    setSubmitting(true);
    try {
      let photo_url: string | null = null;
      if (photo) {
        const path = `${user.id}/${Date.now()}_${photo.name.replace(/[^a-zA-Z0-9.]/g, '_')}`;
        const { error: upErr } = await supabase.storage.from('subscriptions').upload(path, photo);
        if (upErr) throw upErr;
        photo_url = path;
      }
      if (isCommercialTerrain && !locality.canton) {
        toast.error('Sélectionnez le canton de votre zone d\'intervention');
        setSubmitting(false); return;
      }
      const selectedVoucher = availableVouchers.find(v => v.id === selectedVoucherId);
      const { error } = await supabase.from('subscriptions').insert({
        kind,
        pays_id: user.paysId || 'tg',
        client_name: form.client_name,
        decoder_number: form.decoder_number,
        formula: form.formula || null,
        duration: form.duration || null,
        sub_type: form.sub_type || null,
        photo_url,
        data: { ...form, locality },
        created_by: user.id,
        created_by_name: `${user.firstName} ${user.lastName}`.trim() || user.email,
        created_by_role: user.role,
        locality_region: locality.region || null,
        locality_prefecture: locality.prefecture || null,
        locality_commune: locality.commune || null,
        locality_canton: locality.canton || null,
        locality_name: locality.localite || null,
        voucher_id: selectedVoucherId,
        voucher_number: selectedVoucher?.voucher_number || null,
      } as any);
      if (error) throw error;
      // Marquer le voucher comme attribué
      await supabase.from('vouchers').update({ status: 'attribue' }).eq('id', selectedVoucherId);
      toast.success('Abonnement enregistré — en attente de validation');
      onClose();
    } catch (e: any) {
      toast.error(e.message || 'Erreur lors de l\'enregistrement');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Nouvel abonnement</DialogTitle>
      </DialogHeader>

      {allowedKinds.length > 1 && (
        <div>
          <Label>Type</Label>
          <Select value={kind} onValueChange={(v: Kind) => setKind(v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {allowedKinds.map(k => <SelectItem key={k} value={k}>{KIND_LABEL[k]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {kind === 'pdv' && (
          <>
            <Field label="Email/Nom de l'agent"><Input value={form.agent || ''} onChange={e => setF('agent', e.target.value)} /></Field>
            <Field label="Nom du client *"><Input value={form.client_name || ''} onChange={e => setF('client_name', e.target.value)} /></Field>
            <Field label="Adresse" full><Input value={form.address || ''} onChange={e => setF('address', e.target.value)} /></Field>
            <Field label="Type de pièce d'identité"><SelectFromList value={form.id_type} onChange={v => setF('id_type', v)} options={ID_TYPES} /></Field>
            <Field label="Numéro de pièce"><Input value={form.id_number || ''} onChange={e => setF('id_number', e.target.value)} /></Field>
            <Field label="Numéro de décodeur *"><Input value={form.decoder_number || ''} onChange={e => setF('decoder_number', e.target.value)} /></Field>
            <Field label="Formule"><SelectFromList value={form.formula} onChange={v => setF('formula', v)} options={FORMULES} /></Field>
            <Field label="Durée"><SelectFromList value={form.duration} onChange={v => setF('duration', v)} options={DUREES} /></Field>
            <Field label="Type d'abonnement"><SelectFromList value={form.sub_type} onChange={v => setF('sub_type', v)} options={SUB_TYPES} /></Field>
          </>
        )}

        {kind === 'boutique' && (
          <>
            <Field label="Nom de la boutique"><Input value={form.shop_name || ''} readOnly disabled className="bg-muted/50 text-muted-foreground" /></Field>
            <Field label="Localité"><Input value={form.locality || ''} readOnly disabled className="bg-muted/50 text-muted-foreground" /></Field>
            <Field label="Prénom et Nom du client *"><Input value={form.client_name || ''} onChange={e => setF('client_name', e.target.value)} /></Field>
            <Field label="Commune"><Input value={form.commune || ''} onChange={e => setF('commune', e.target.value)} /></Field>
            <Field label="Quartier"><Input value={form.quartier || ''} onChange={e => setF('quartier', e.target.value)} /></Field>
            <Field label="Téléphone"><Input value={form.phone || ''} onChange={e => setF('phone', e.target.value)} /></Field>
            <Field label="Type de pièce"><SelectFromList value={form.id_type} onChange={v => setF('id_type', v)} options={ID_TYPES} /></Field>
            <Field label="Nb. décodeurs"><Input type="number" value={form.nb_decoders || ''} onChange={e => setF('nb_decoders', e.target.value)} /></Field>
            <Field label="SN STB / Décodeur *"><Input value={form.decoder_number || ''} onChange={e => setF('decoder_number', e.target.value)} /></Field>
            <Field label="Formule du bouquet"><SelectFromList value={form.formula} onChange={v => setF('formula', v)} options={FORMULES} /></Field>
            <Field label="Technicien"><Input value={form.technician || ''} onChange={e => setF('technician', e.target.value)} /></Field>
            <Field label="Abonnement"><SelectFromList value={form.sub_type} onChange={v => setF('sub_type', v)} options={SUB_TYPES} /></Field>
            <Field label="Durée"><SelectFromList value={form.duration} onChange={v => setF('duration', v)} options={DUREES} /></Field>
            <Field label="Date de soumission"><Input type="date" value={form.submission_date || ''} onChange={e => setF('submission_date', e.target.value)} /></Field>
          </>
        )}

        {kind === 'showroom' && (
          <>
            <Field label="Email/Nom de l'agent"><Input value={form.agent || ''} onChange={e => setF('agent', e.target.value)} /></Field>
            <Field label="Genre">
              <SelectFromList value={form.gender} onChange={v => setF('gender', v)} options={['Homme','Femme']} />
            </Field>
            <Field label="Nom et Prénom *" full><Input value={form.client_name || ''} onChange={e => setF('client_name', e.target.value)} /></Field>
            <Field label="Adresse" full><Input value={form.address || ''} onChange={e => setF('address', e.target.value)} /></Field>
            <Field label="Type de pièce d'identité"><SelectFromList value={form.id_type} onChange={v => setF('id_type', v)} options={ID_TYPES} /></Field>
            <Field label="Numéro de pièce"><Input value={form.id_number || ''} onChange={e => setF('id_number', e.target.value)} /></Field>
            <Field label="Numéro de décodeur *"><Input value={form.decoder_number || ''} onChange={e => setF('decoder_number', e.target.value)} /></Field>
            <Field label="Formule du bouquet"><SelectFromList value={form.formula} onChange={v => setF('formula', v)} options={FORMULES} /></Field>
            <Field label="Type d'abonnement"><SelectFromList value={form.sub_type} onChange={v => setF('sub_type', v)} options={SUB_TYPES} /></Field>
            <Field label="Durée"><SelectFromList value={form.duration} onChange={v => setF('duration', v)} options={DUREES} /></Field>
          </>
        )}

        <Field label="Voucher *" full>
          <Select value={selectedVoucherId} onValueChange={setSelectedVoucherId}>
            <SelectTrigger>
              <SelectValue placeholder={availableVouchers.length === 0 ? 'Aucun voucher disponible' : 'Sélectionner un voucher...'} />
            </SelectTrigger>
            <SelectContent>
              {availableVouchers.map(v => (
                <SelectItem key={v.id} value={v.id}>
                  {v.voucher_number} — {v.formule.charAt(0).toUpperCase() + v.formule.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {availableVouchers.length === 0 && (
            <p className="text-xs text-destructive mt-1">Aucun voucher disponible pour ce pays. Veuillez en approvisionner d'abord.</p>
          )}
        </Field>
        <Field label="Photo de la pièce" full>
          <Input type="file" accept="image/*" onChange={e => setPhoto(e.target.files?.[0] || null)} />
        </Field>
        <Field label="Notes" full>
          <Textarea rows={2} value={form.notes || ''} onChange={e => setF('notes', e.target.value)} />
        </Field>
      </div>

      {isCommercialTerrain && user && (
        <div className="space-y-2 pt-2 border-t border-border">
          <Label className="text-sm">Localité d'intervention <span className="text-xs text-muted-foreground">(canton et localité)</span></Label>
          <CommercialTerrainLocalitySelector
            paysId={user.paysId || 'tg'}
            userId={user.id}
            value={locality}
            onChange={setLocality}
          />
        </div>
      )}

      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={submitting}>Annuler</Button>
        <Button onClick={submit} disabled={submitting}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Enregistrer'}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function Field({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return (
    <div className={full ? 'md:col-span-2 space-y-1.5' : 'space-y-1.5'}>
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

function SelectFromList({ value, onChange, options }: { value?: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <Select value={value || ''} onValueChange={onChange}>
      <SelectTrigger><SelectValue placeholder="Sélectionner..." /></SelectTrigger>
      <SelectContent>
        {options.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}