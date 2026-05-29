import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, MapPin } from 'lucide-react';
import { CommercialZone, zoneAllows } from '@/hooks/useCommercialZones';

export interface LocalityValue {
  region?: string;
  prefecture?: string;
  commune?: string;
  canton?: string;
  localite?: string;
}

interface Row {
  region: string;
  prefecture: string;
  commune: string | null;
  canton: string;
  localite: string;
}

interface Props {
  paysId?: string;
  zones?: CommercialZone[];
  value: LocalityValue;
  onChange: (v: LocalityValue) => void;
  required?: boolean;
  compact?: boolean;
}

export default function LocalitySelector({ paysId = 'tg', zones = [], value, onChange, compact }: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      // Fetch all localities for the pays (max 20k) in pages of 1000
      let all: Row[] = [];
      let from = 0;
      const size = 1000;
      while (true) {
        const { data, error } = await supabase
          .from('localities')
          .select('region,prefecture,commune,canton,localite')
          .eq('pays_id', paysId)
          .range(from, from + size - 1);
        if (error || !data || data.length === 0) break;
        all = all.concat(data as Row[]);
        if (data.length < size) break;
        from += size;
      }
      if (!cancelled) { setRows(all); setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [paysId]);

  const filtered = useMemo(() => {
    if (!zones.length) return rows;
    return rows.filter(r => zoneAllows(zones, r));
  }, [rows, zones]);

  const regions = useMemo(() => Array.from(new Set(filtered.map(r => r.region))).sort(), [filtered]);
  const prefectures = useMemo(
    () => value.region ? Array.from(new Set(filtered.filter(r => r.region === value.region).map(r => r.prefecture))).sort() : [],
    [filtered, value.region],
  );
  const communes = useMemo(
    () => value.prefecture
      ? Array.from(new Set(filtered.filter(r => r.region === value.region && r.prefecture === value.prefecture).map(r => r.commune || '—'))).sort()
      : [],
    [filtered, value.region, value.prefecture],
  );
  const cantons = useMemo(
    () => value.commune
      ? Array.from(new Set(filtered
          .filter(r => r.region === value.region && r.prefecture === value.prefecture && (r.commune || '—') === value.commune)
          .map(r => r.canton))).sort()
      : [],
    [filtered, value.region, value.prefecture, value.commune],
  );
  const localites = useMemo(
    () => value.canton
      ? Array.from(new Set(filtered
          .filter(r => r.region === value.region && r.prefecture === value.prefecture
            && (r.commune || '—') === value.commune && r.canton === value.canton)
          .map(r => r.localite))).sort()
      : [],
    [filtered, value.region, value.prefecture, value.commune, value.canton],
  );

  if (loading) {
    return <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Chargement des localités...</div>;
  }

  if (!regions.length) {
    return (
      <div className="rounded-md border border-dashed border-border bg-muted/30 px-3 py-3 text-sm text-muted-foreground flex items-center gap-2">
        <MapPin className="h-4 w-4" /> Aucune zone affectée. Contactez l'administrateur.
      </div>
    );
  }

  const cls = compact ? 'grid grid-cols-1 md:grid-cols-5 gap-3' : 'grid grid-cols-1 md:grid-cols-2 gap-3';

  return (
    <div className={cls}>
      <Picker label="Région" value={value.region} options={regions}
        onChange={v => onChange({ region: v })} />
      <Picker label="Préfecture" value={value.prefecture} options={prefectures} disabled={!value.region}
        onChange={v => onChange({ ...value, prefecture: v, commune: undefined, canton: undefined, localite: undefined })} />
      <Picker label="Commune" value={value.commune} options={communes} disabled={!value.prefecture}
        onChange={v => onChange({ ...value, commune: v, canton: undefined, localite: undefined })} />
      <Picker label="Canton" value={value.canton} options={cantons} disabled={!value.commune}
        onChange={v => onChange({ ...value, canton: v, localite: undefined })} />
      <Picker label="Localité" value={value.localite} options={localites} disabled={!value.canton}
        onChange={v => onChange({ ...value, localite: v })} />
    </div>
  );
}

function Picker({ label, value, options, onChange, disabled }: {
  label: string; value?: string; options: string[]; onChange: (v: string) => void; disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <Select value={value || ''} onValueChange={onChange} disabled={disabled || options.length === 0}>
        <SelectTrigger><SelectValue placeholder={disabled ? '—' : 'Sélectionner'} /></SelectTrigger>
        <SelectContent className="max-h-64">
          {options.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}
