import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, MapPin } from 'lucide-react';
import { CommercialZone, useCommercialZones, zoneAllows } from '@/hooks/useCommercialZones';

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

// ── Sélecteur simplifié pour commercial_terrain ───────────────────────────
// La région, la préfecture et la commune sont définies par les zones admin.
// Le commercial terrain sélectionne uniquement le canton et la localité.
interface CommercialTerrainProps {
  paysId: string;
  userId: string;
  value: LocalityValue;
  onChange: (v: LocalityValue) => void;
}

export function CommercialTerrainLocalitySelector({ paysId, userId, value, onChange }: CommercialTerrainProps) {
  const { zones, loading: zonesLoading } = useCommercialZones(userId);
  const [rows, setRows] = useState<Row[]>([]);
  const [rowsLoading, setRowsLoading] = useState(true);
  const [activeZoneId, setActiveZoneId] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setRowsLoading(true);
      let all: Row[] = [];
      let from = 0;
      while (true) {
        const { data, error } = await supabase
          .from('localities')
          .select('region,prefecture,commune,canton,localite')
          .eq('pays_id', paysId)
          .range(from, from + 999);
        if (error || !data || !data.length) break;
        all = all.concat(data as Row[]);
        if (data.length < 1000) break;
        from += 1000;
      }
      if (!cancelled) { setRows(all); setRowsLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [paysId]);

  // Auto-sélection si une seule zone
  useEffect(() => {
    if (zones.length === 1 && !activeZoneId) {
      const z = zones[0];
      setActiveZoneId(z.id);
      onChange({
        region: z.region,
        prefecture: z.prefecture ?? undefined,
        commune: z.commune ?? undefined,
        canton: z.canton ?? undefined,
      });
    }
  }, [zones.length]);

  const activeZone = zones.find(z => z.id === activeZoneId) ?? (zones.length === 1 ? zones[0] : undefined);

  const contextRows = useMemo(() => {
    if (!activeZone) return [];
    return rows.filter(r => {
      if (r.region !== activeZone.region) return false;
      if (activeZone.prefecture && r.prefecture !== activeZone.prefecture) return false;
      if (activeZone.commune && (r.commune || '—') !== activeZone.commune) return false;
      return true;
    });
  }, [rows, activeZone]);

  const cantons = useMemo(() => Array.from(new Set(contextRows.map(r => r.canton))).sort(), [contextRows]);
  const localites = useMemo(() =>
    (value.canton || activeZone?.canton)
      ? Array.from(new Set(contextRows
          .filter(r => r.canton === (value.canton || activeZone?.canton))
          .map(r => r.localite))).sort()
      : [],
    [contextRows, value.canton, activeZone]
  );

  const zoneLabel = (z: CommercialZone) =>
    [z.region, z.prefecture, z.commune, z.canton].filter(Boolean).join(' › ');

  if (zonesLoading || rowsLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Chargement des zones...
      </div>
    );
  }

  if (!zones.length) {
    return (
      <div className="rounded-md border border-dashed border-border bg-muted/30 px-3 py-3 text-sm text-muted-foreground flex items-center gap-2">
        <MapPin className="h-4 w-4" /> Aucune zone affectée. Contactez l'administrateur.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Zone info (non-éditable) ou sélecteur si multiple zones */}
      {zones.length === 1 ? (
        <div className="rounded-md border bg-muted/30 px-3 py-2 text-sm flex items-center gap-2">
          <MapPin className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
          <span className="text-muted-foreground text-xs">Zone :</span>
          <span className="font-medium">{zoneLabel(zones[0])}</span>
        </div>
      ) : (
        <div className="space-y-1.5">
          <Label className="text-xs">Zone d'intervention</Label>
          <Select value={activeZoneId} onValueChange={id => {
            setActiveZoneId(id);
            const z = zones.find(zn => zn.id === id)!;
            onChange({ region: z.region, prefecture: z.prefecture ?? undefined, commune: z.commune ?? undefined, canton: z.canton ?? undefined });
          }}>
            <SelectTrigger><SelectValue placeholder="Choisir la zone" /></SelectTrigger>
            <SelectContent className="max-h-64">
              {zones.map(z => <SelectItem key={z.id} value={z.id}>{zoneLabel(z)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Canton — seulement si la zone ne le pré-définit pas */}
      {activeZone && !activeZone.canton && (
        <Picker
          label="Canton"
          value={value.canton}
          options={cantons}
          onChange={v => onChange({
            region: activeZone.region,
            prefecture: activeZone.prefecture ?? undefined,
            commune: activeZone.commune ?? undefined,
            canton: v,
            localite: undefined,
          })}
        />
      )}

      {/* Localité */}
      {activeZone && (value.canton || activeZone.canton) && (
        <Picker
          label="Localité"
          value={value.localite}
          options={localites}
          onChange={v => onChange({ ...value, localite: v })}
        />
      )}
    </div>
  );
}
