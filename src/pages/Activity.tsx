import { useEffect, useState, useMemo, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ScrollArea } from '@/components/ui/scroll-area';
import { History, Filter, Download, ShoppingCart, Package, Boxes, Wallet, FileText, Truck, RefreshCw, Search } from 'lucide-react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { exportCSV } from '@/lib/export-utils';
import { toast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { PAYS_LIST, ROLES_CONFIG, UserRole } from '@/types/auth';
import { isGlobalRole } from '@/lib/roles';
import { useViewSettings } from '@/hooks/useModuleAccess';

interface ActivityLog {
  id: string;
  user_id: string | null;
  user_name: string | null;
  user_role: string | null;
  action: string;
  module: string;
  entity_id: string | null;
  entity_label: string | null;
  pays_id: string | null;
  details: any;
  created_at: string;
}

const MODULE_CFG: Record<string, { label: string; icon: React.ElementType; color: string }> = {
  orders: { label: 'Commandes', icon: ShoppingCart, color: 'text-blue-500' },
  order_items: { label: 'Articles', icon: ShoppingCart, color: 'text-blue-400' },
  stock: { label: 'Stock', icon: Boxes, color: 'text-orange-500' },
  products: { label: 'Produits', icon: Package, color: 'text-purple-500' },
  payments: { label: 'Paiements', icon: Wallet, color: 'text-emerald-500' },
  documents: { label: 'Documents', icon: FileText, color: 'text-indigo-500' },
  deliveries: { label: 'Livraisons', icon: Truck, color: 'text-green-500' },
};

const ACTION_CFG: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  create: { label: 'Création', variant: 'default' },
  update: { label: 'Modification', variant: 'secondary' },
  delete: { label: 'Suppression', variant: 'destructive' },
  validate: { label: 'Validation', variant: 'default' },
  cancel: { label: 'Annulation', variant: 'destructive' },
  status_change: { label: 'Changement statut', variant: 'outline' },
};

const PAGE_SIZE = 50;

const Activity = () => {
  const { user } = useAuth();
  const { isColumnVisible: v } = useViewSettings('activity');
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [rlsBlocked, setRlsBlocked] = useState(false);
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [actionFilter, setActionFilter] = useState('all');
  // Auto-initialiser le filtre pays selon le pays de l'utilisateur
  const [paysFilter, setPaysFilter] = useState(() => user?.paysId || 'all');
  const [userFilter, setUserFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [uniqueUsers, setUniqueUsers] = useState<[string, string][]>([]);
  const [searchInput, setSearchInput] = useState('');

  const buildQuery = useCallback((includeRange: boolean) => {
    let q = supabase
      .from('activity_logs')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false });
    if (moduleFilter !== 'all') q = q.eq('module', moduleFilter);
    if (actionFilter !== 'all') q = q.eq('action', actionFilter);
    if (paysFilter !== 'all') q = q.eq('pays_id', paysFilter);
    else if (user?.paysId && !isGlobalRole(user?.role)) q = q.eq('pays_id', user.paysId);
    if (userFilter !== 'all') q = q.eq('user_id', userFilter);
    if (search) {
      const esc = search.replace(/[%,]/g, ' ').trim();
      if (esc) q = q.or(`entity_label.ilike.%${esc}%,user_name.ilike.%${esc}%`);
    }
    if (includeRange) {
      const from = page * PAGE_SIZE;
      q = q.range(from, from + PAGE_SIZE - 1);
    }
    return q;
  }, [moduleFilter, actionFilter, paysFilter, userFilter, search, page, user?.paysId, user?.role]);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setRlsBlocked(false);
    const { data, error, count } = await buildQuery(true);
    if (error) {
      // Si RLS bloque (code 42501 ou PGRST116), afficher un message explicite plutôt qu'un toast d'erreur
      if (error.code === '42501' || error.message?.includes('permission') || error.message?.includes('policy')) {
        setRlsBlocked(true);
        setLogs([]);
        setTotalCount(0);
      } else {
        toast({ title: 'Erreur de chargement', description: error.message, variant: 'destructive' });
      }
    } else {
      setLogs((data || []) as ActivityLog[]);
      setTotalCount(count || 0);
    }
    setLoading(false);
  }, [buildQuery]);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Reset to first page when filters change
  useEffect(() => { setPage(0); }, [moduleFilter, actionFilter, paysFilter, userFilter, search]);

  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  // Realtime: refetch current page on new insert (cheaper than tracking offsets)
  useEffect(() => {
    const channel = supabase
      .channel('activity_logs_realtime')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity_logs' }, () => {
        fetchLogs();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchLogs]);

  // Load distinct users once for the filter dropdown
  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from('activity_logs')
        .select('user_id, user_name')
        .not('user_id', 'is', null)
        .order('created_at', { ascending: false })
        .limit(500);
      const map = new Map<string, string>();
      (data || []).forEach((l: any) => { if (l.user_id) map.set(l.user_id, l.user_name || l.user_id); });
      setUniqueUsers(Array.from(map.entries()));
    })();
  }, []);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const paginated = logs;

  const handleExport = async () => {
    const { data, error } = await buildQuery(false).limit(5000);
    if (error) {
      toast({ title: 'Erreur export', description: error.message, variant: 'destructive' });
      return;
    }
    const all = (data || []) as ActivityLog[];
    if (all.length === 0) {
      toast({ title: 'Aucune donnée à exporter', variant: 'destructive' });
      return;
    }
    const rows = all.map(l => ({
      date: format(new Date(l.created_at), 'dd/MM/yyyy HH:mm:ss'),
      utilisateur: l.user_name || '—',
      role: l.user_role ? (ROLES_CONFIG[l.user_role as UserRole]?.label || l.user_role) : '—',
      action: ACTION_CFG[l.action]?.label || l.action,
      module: MODULE_CFG[l.module]?.label || l.module,
      description: l.entity_label || '',
      pays: l.pays_id ? (PAYS_LIST.find(p => p.id === l.pays_id)?.nom || l.pays_id) : '—',
    }));
    exportCSV(rows, [
      { header: 'Date', key: 'date' },
      { header: 'Utilisateur', key: 'utilisateur' },
      { header: 'Rôle', key: 'role' },
      { header: 'Action', key: 'action' },
      { header: 'Module', key: 'module' },
      { header: 'Description', key: 'description' },
      { header: 'Pays', key: 'pays' },
    ], `historique-activites-${format(new Date(), 'yyyy-MM-dd')}`);
    toast({ title: 'Export généré', description: `${rows.length} entrée(s) exportée(s)` });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <History className="h-6 w-6 text-primary" />
            Historique des activités
          </h1>
          <p className="text-muted-foreground">
            Journal d'audit de toutes les opérations métier
            {user?.role === 'responsable_operations_pays' && ' (votre pays)'}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={fetchLogs} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} /> Actualiser
          </Button>
          {v('btn_export_csv') && (
            <Button variant="outline" size="sm" onClick={handleExport}>
              <Download className="h-4 w-4 mr-2" /> Exporter CSV
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-4 pb-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-medium text-muted-foreground">Filtres :</span>
            </div>
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Rechercher…" className="pl-8 h-9" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
            </div>
            <Select value={moduleFilter} onValueChange={setModuleFilter}>
              <SelectTrigger className="w-40 h-9"><SelectValue placeholder="Module" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les modules</SelectItem>
                {Object.entries(MODULE_CFG).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={actionFilter} onValueChange={setActionFilter}>
              <SelectTrigger className="w-44 h-9"><SelectValue placeholder="Action" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes les actions</SelectItem>
                {Object.entries(ACTION_CFG).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
              </SelectContent>
            </Select>
            {user?.role !== 'responsable_operations_pays' && (
              <Select value={paysFilter} onValueChange={setPaysFilter}>
                <SelectTrigger className="w-36 h-9"><SelectValue placeholder="Pays" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les pays</SelectItem>
                  {PAYS_LIST.map(p => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            <Select value={userFilter} onValueChange={setUserFilter}>
              <SelectTrigger className="w-44 h-9"><SelectValue placeholder="Utilisateur" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les utilisateurs</SelectItem>
                {uniqueUsers.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Liste */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center justify-between">
            {v('kpi_total_activites') ? <span>{totalCount} activité{totalCount !== 1 ? 's' : ''}</span> : <span />}
            <span className="text-xs text-muted-foreground font-normal">Mises à jour en temps réel</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="text-center py-12 text-muted-foreground">Chargement…</div>
          ) : rlsBlocked ? (
            <div className="text-center py-12 text-muted-foreground">
              <History className="h-10 w-10 mx-auto mb-3 opacity-30" />
              <p className="font-medium">Accès à l'historique non disponible</p>
              <p className="text-sm mt-1 opacity-70">Votre profil n'a pas accès à la table d'audit système.<br />Contactez un administrateur pour activer cet accès.</p>
            </div>
          ) : paginated.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <History className="h-10 w-10 mx-auto mb-3 opacity-30" />
              <p>Aucune activité trouvée</p>
            </div>
          ) : (
            <ScrollArea className="h-[60vh]">
              <div className="divide-y divide-border">
                {paginated.map(l => {
                  const mcfg = MODULE_CFG[l.module] || { label: l.module, icon: History, color: 'text-muted-foreground' };
                  const acfg = ACTION_CFG[l.action] || { label: l.action, variant: 'outline' as const };
                  const Icon = mcfg.icon;
                  const roleLabel = l.user_role ? (ROLES_CONFIG[l.user_role as UserRole]?.label || l.user_role) : null;
                  const paysName = l.pays_id ? (PAYS_LIST.find(p => p.id === l.pays_id)?.nom || l.pays_id) : null;
                  return (
                    <div key={l.id} className="flex items-start gap-3 px-4 py-3 hover:bg-muted/30 transition-colors">
                      <div className={`mt-0.5 ${mcfg.color}`}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          {v('col_action') && <Badge variant={acfg.variant} className="text-[10px]">{acfg.label}</Badge>}
                          {v('col_module') && <Badge variant="outline" className="text-[10px]">{mcfg.label}</Badge>}
                          {paysName && <Badge variant="outline" className="text-[10px]">{paysName}</Badge>}
                        </div>
                        <p className="text-sm text-foreground mt-1">{l.entity_label || '—'}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {v('col_utilisateur') && <span className="font-medium">{l.user_name || 'Système'}</span>}
                          {v('col_role') && roleLabel && <span className="opacity-70"> • {roleLabel}</span>}
                          {v('col_date') && <span className="opacity-70"> • {format(new Date(l.created_at), "d MMM yyyy 'à' HH:mm:ss", { locale: fr })}</span>}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-border">
              <span className="text-xs text-muted-foreground">Page {page + 1} / {totalPages}</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Précédent</Button>
                <Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)}>Suivant</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Activity;