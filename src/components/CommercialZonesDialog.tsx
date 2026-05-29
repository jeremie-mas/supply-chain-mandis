import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Plus, Trash2, MapPin } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

interface Zone {
  id: string;
  scope_level: 'region' | 'prefecture' | 'commune' | 'canton';
  region: string;
  prefecture: string | null;
  commune: string | null;
  canton: string | null;
}

interface Row { region: string; prefecture: string; commune: string | null; canton: string; }

interface Props {
  open: boolean;
  onClose: () => void;
  userId: string;
  userName: string;
  paysId?: string;
}

export default function CommercialZonesDialog({ open, onClose, userId, userName, paysId = 'tg' }: Props) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [zones, setZones] = useState<Zone[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [level, setLevel] = useState<Zone['scope_level']>('region');
  const [region, setRegion] = useState('');
  const [prefecture, setPrefecture] = useState('');
  const [commune, setCommune] = useState('');
  const [canton, setCanton] = useState('');

  useEffect(() => {
    if (!open) return;
    (async () => {
      setLoading(true);
      const [{ data: z }, locs] = await Promise.all([
        supabase.from('commercial_zones').select('*').eq('user_id', userId),
        fetchAllRows(paysId),
      ]);
      setZones((z as Zone[]) || []);
      setRows(locs);
      setLoading(false);
    })();
  }, [open, userId, paysId]);

  const regions = useMemo(() => Array.from(new Set(rows.map(r => r.region))).sort(), [rows]);
  const prefectures = useMemo(() => region ? Array.from(new Set(rows.filter(r => r.region === region).map(r => r.prefecture))).sort() : [], [rows, region]);
  const communes = useMemo(() => prefecture ? Array.from(new Set(rows.filter(r => r.region === region && r.prefecture === prefecture).map(r => r.commune || '—'))).sort() : [], [rows, region, prefecture]);
  const cantons = useMemo(() => commune ? Array.from(new Set(rows.filter(r => r.region === region && r.prefecture === prefecture && (r.commune || '—') === commune).map(r => r.canton))).sort() : [], [rows, region, prefecture, commune]);

  const reset = () => { setRegion(''); setPrefecture(''); setCommune(''); setCanton(''); };

  const addZone = async () => {
    if (!region) { toast({ title: 'Région requise', variant: 'destructive' }); return; }
    if (level !== 'region' && !prefecture) { toast({ title: 'Préfecture requise', variant: 'destructive' }); return; }
    if ((level === 'commune' || level === 'canton') && !commune) { toast({ title: 'Commune requise', variant: 'destructive' }); return; }
    if (level === 'canton' && !canton) { toast({ title: 'Canton requis', variant: 'destructive' }); return; }
    setSaving(true);
    const payload: any = {
      user_id: userId, pays_id: paysId, scope_level: level, region,
      prefecture: level === 'region' ? null : prefecture,
      commune: (level === 'region' || level === 'prefecture') ? null : (commune === '—' ? null : commune),
      canton: level === 'canton' ? canton : null,
      created_by: user?.id,
    };
    const { data, error } = await supabase.from('commercial_zones').insert(payload).select().single();
    setSaving(false);
    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }
    setZones(prev => [...prev, data as Zone]);
    reset();
    toast({ title: 'Zone ajoutée' });
  };

  const removeZone = async (id: string) => {
    const { error } = await supabase.from('commercial_zones').delete().eq('id', id);
    if (error) { toast({ title: 'Erreur', description: error.message, variant: 'destructive' }); return; }
    setZones(prev => prev.filter(z => z.id !== id));
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><MapPin className="h-5 w-5" /> Zones d'intervention — {userName}</DialogTitle>
          <DialogDescription>Affecter une ou plusieurs zones (région, préfecture, commune ou canton) où ce commercial peut intervenir.</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin" /></div>
        ) : (
          <div className="space-y-6">
            <div className="space-y-3 rounded-md border border-border p-4">
              <p className="text-sm font-medium">Ajouter une zone</p>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Niveau</Label>
                  <Select value={level} onValueChange={(v: Zone['scope_level']) => { setLevel(v); reset(); }}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="region">Région</SelectItem>
                      <SelectItem value="prefecture">Préfecture</SelectItem>
                      <SelectItem value="commune">Commune</SelectItem>
                      <SelectItem value="canton">Canton</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <SimpleSelect label="Région" value={region} options={regions} onChange={v => { setRegion(v); setPrefecture(''); setCommune(''); setCanton(''); }} />
                <SimpleSelect label="Préfecture" value={prefecture} options={prefectures} onChange={v => { setPrefecture(v); setCommune(''); setCanton(''); }} disabled={level === 'region' || !region} />
                <SimpleSelect label="Commune" value={commune} options={communes} onChange={v => { setCommune(v); setCanton(''); }} disabled={level === 'region' || level === 'prefecture' || !prefecture} />
                <SimpleSelect label="Canton" value={canton} options={cantons} onChange={setCanton} disabled={level !== 'canton' || !commune} />
              </div>
              <div className="flex justify-end">
                <Button size="sm" onClick={addZone} disabled={saving}>
                  {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-1 h-4 w-4" />} Ajouter
                </Button>
              </div>
            </div>

            <div>
              <p className="text-sm font-medium mb-2">Zones affectées ({zones.length})</p>
              {zones.length === 0 ? (
                <p className="text-sm text-muted-foreground italic">Aucune zone — ce commercial ne pourra créer de commandes/abonnements localisés.</p>
              ) : (
                <ul className="space-y-2">
                  {zones.map(z => (
                    <li key={z.id} className="flex items-center justify-between rounded-md border border-border bg-muted/20 px-3 py-2 text-sm">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="outline">{z.scope_level}</Badge>
                        <span className="font-medium">{z.region}</span>
                        {z.prefecture && <span className="text-muted-foreground">› {z.prefecture}</span>}
                        {z.commune && <span className="text-muted-foreground">› {z.commune}</span>}
                        {z.canton && <span className="text-muted-foreground">› {z.canton}</span>}
                      </div>
                      <Button size="icon" variant="ghost" onClick={() => removeZone(z.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Fermer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SimpleSelect({ label, value, options, onChange, disabled }: { label: string; value: string; options: string[]; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <Select value={value} onValueChange={onChange} disabled={disabled || options.length === 0}>
        <SelectTrigger><SelectValue placeholder={disabled ? '—' : 'Sélectionner'} /></SelectTrigger>
        <SelectContent className="max-h-64">
          {options.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

async function fetchAllRows(paysId: string): Promise<Row[]> {
  let all: Row[] = [];
  let from = 0;
  const size = 1000;
  while (true) {
    const { data, error } = await supabase
      .from('localities')
      .select('region,prefecture,commune,canton')
      .eq('pays_id', paysId)
      .range(from, from + size - 1);
    if (error || !data || data.length === 0) break;
    all = all.concat(data as Row[]);
    if (data.length < size) break;
    from += size;
  }
  return all;
}
