import { useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export interface SearchResult {
  id: string;
  type: 'order' | 'product' | 'delivery' | 'document' | 'user';
  title: string;
  subtitle: string;
  link: string;
}

export function useGlobalSearch() {
  const { selectedPaysId } = useAuth();
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  const search = useCallback(async (query: string) => {
    if (!query || query.length < 2) {
      setResults([]);
      return;
    }

    setLoading(true);
    const paysFilter = selectedPaysId !== 'all' ? selectedPaysId : null;
    const q = `%${query}%`;

    const [ordersRes, productsRes, documentsRes] = await Promise.all([
      (() => {
        let qb = supabase.from('orders').select('id, order_number, client, status, pays_id').or(`order_number.ilike.${q},client.ilike.${q}`).limit(5);
        if (paysFilter) qb = qb.eq('pays_id', paysFilter);
        return qb;
      })(),
      (() => {
        let qb = supabase.from('products').select('id, name, reference, category, pays_id').or(`name.ilike.${q},reference.ilike.${q}`).limit(5);
        if (paysFilter) qb = qb.eq('pays_id', paysFilter);
        return qb;
      })(),
      supabase.from('documents').select('id, name, category').ilike('name', q).limit(5),
    ]);

    const items: SearchResult[] = [];

    (ordersRes.data || []).forEach(o => {
      items.push({
        id: o.id,
        type: 'order',
        title: o.order_number,
        subtitle: `Client: ${o.client} • ${o.status}`,
        link: '/dashboard/orders',
      });
    });

    (productsRes.data || []).forEach(p => {
      items.push({
        id: p.id,
        type: 'product',
        title: p.name,
        subtitle: `Réf: ${p.reference} • ${p.category}`,
        link: '/dashboard/products',
      });
    });

    (documentsRes.data || []).forEach(d => {
      items.push({
        id: d.id,
        type: 'document',
        title: d.name,
        subtitle: d.category,
        link: '/dashboard/documents',
      });
    });

    setResults(items);
    setLoading(false);
  }, [selectedPaysId]);

  const clearResults = () => setResults([]);

  return { results, loading, search, clearResults };
}
