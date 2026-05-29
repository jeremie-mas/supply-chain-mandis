import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface CommercialZone {
  id: string;
  user_id: string;
  pays_id: string;
  scope_level: 'region' | 'prefecture' | 'commune' | 'canton';
  region: string;
  prefecture: string | null;
  commune: string | null;
  canton: string | null;
}

export function useCommercialZones(userId?: string) {
  const [zones, setZones] = useState<CommercialZone[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    if (!userId) { setZones([]); setLoading(false); return; }
    setLoading(true);
    const { data } = await supabase
      .from('commercial_zones')
      .select('*')
      .eq('user_id', userId);
    setZones((data as CommercialZone[]) || []);
    setLoading(false);
  };

  useEffect(() => { refresh(); }, [userId]);

  return { zones, loading, refresh };
}

/** Whether a (region, prefecture, commune, canton) tuple is allowed by at least one zone. */
export function zoneAllows(
  zones: CommercialZone[],
  loc: { region?: string | null; prefecture?: string | null; commune?: string | null; canton?: string | null },
) {
  if (!zones.length) return true; // no zones defined → unrestricted
  return zones.some(z => {
    if (z.region !== loc.region) return false;
    if (z.scope_level === 'region') return true;
    if (z.prefecture && z.prefecture !== loc.prefecture) return false;
    if (z.scope_level === 'prefecture') return true;
    if (z.commune && z.commune !== loc.commune) return false;
    if (z.scope_level === 'commune') return true;
    if (z.canton && z.canton !== loc.canton) return false;
    return true;
  });
}
