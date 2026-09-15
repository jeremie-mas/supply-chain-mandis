import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AlertTriangle, PackageX, CreditCard, Truck, ShoppingCart, ChevronRight, Sparkles, ShieldAlert } from 'lucide-react';
import { UserRole } from '@/types/auth';

type Severity = 'critical' | 'warning' | 'info';
type AnomalyKind = 'low_stock' | 'pending_payment' | 'late_delivery' | 'stale_order';

interface NextStep {
  label: string;
  to?: string;
  hint?: string;
  primary?: boolean;
}

interface Anomaly {
  id: string;
  kind: AnomalyKind;
  severity: Severity;
  title: string;
  description: string;
  pays_id?: string | null;
  steps: NextStep[];
}

const ICONS: Record<AnomalyKind, any> = {
  low_stock: PackageX,
  pending_payment: CreditCard,
  late_delivery: Truck,
  stale_order: ShoppingCart,
};

const SEV_STYLES: Record<Severity, { badge: string; ring: string; label: string }> = {
  critical: { badge: 'bg-red-500/10 text-red-600 border-red-500/30', ring: 'border-l-red-500', label: 'Critique' },
  warning:  { badge: 'bg-amber-500/10 text-amber-600 border-amber-500/30', ring: 'border-l-amber-500', label: 'Attention' },
  info:     { badge: 'bg-blue-500/10 text-blue-600 border-blue-500/30', ring: 'border-l-blue-500', label: 'Info' },
};

// Permissions: who can see/act on each kind of anomaly
const KIND_ROLES: Record<AnomalyKind, UserRole[]> = {
  low_stock:        ['administrateur', 'manager_general', 'directeur_operations', 'responsable_operations_pays', 'responsable_regional', 'responsable_logistique', 'audit_controle'],
  pending_payment:  ['administrateur', 'manager_general', 'directeur_operations', 'responsable_operations_pays', 'responsable_regional', 'comptable', 'responsable_ventes', 'audit_controle'],
  late_delivery:    ['administrateur', 'manager_general', 'directeur_operations', 'responsable_operations_pays', 'responsable_regional', 'responsable_logistique', 'responsable_ventes', 'audit_controle'],
  stale_order:      ['administrateur', 'manager_general', 'directeur_operations', 'responsable_operations_pays', 'responsable_regional', 'responsable_ventes', 'audit_controle'],
};

// Portée « vue globale » spécifique aux anomalies : inclut le comptable et audit_controle,
// contrairement au GLOBAL_ROLES partagé (@/lib/roles). Volontairement distinct.
const ANOMALY_GLOBAL_VIEW_ROLES: UserRole[] = ['administrateur', 'manager_general', 'directeur_operations', 'comptable', 'audit_controle'];

const stepsFor = (kind: AnomalyKind, role: UserRole, ctx: Record<string, any>): NextStep[] => {
  const steps: NextStep[] = [];
  if (kind === 'low_stock') {
    if (['administrateur', 'manager_general', 'directeur_operations', 'responsable_logistique', 'responsable_operations_pays'].includes(role)) {
      steps.push({ label: 'Réapprovisionner ce produit', to: '/dashboard/inventory', primary: true, hint: 'Créer une entrée de stock' });
      steps.push({ label: "Ajuster le seuil minimum", to: '/dashboard/inventory', hint: 'Si la consommation a changé' });
    }
    steps.push({ label: 'Voir l\'historique des mouvements', to: '/dashboard/inventory' });
  }
  if (kind === 'pending_payment') {
    if (['comptable', 'administrateur', 'manager_general', 'directeur_operations', 'responsable_operations_pays'].includes(role)) {
      steps.push({ label: 'Enregistrer le paiement reçu', to: '/dashboard/payments', primary: true });
    }
    if (['responsable_ventes', 'administrateur', 'manager_general', 'directeur_operations', 'responsable_operations_pays', 'responsable_regional'].includes(role)) {
      steps.push({ label: 'Relancer le client', hint: 'Envoyer un rappel par email ou téléphone' });
    }
    steps.push({ label: 'Ouvrir la commande', to: '/dashboard/orders' });
  }
  if (kind === 'late_delivery') {
    if (['responsable_logistique', 'administrateur', 'manager_general', 'directeur_operations', 'responsable_operations_pays'].includes(role)) {
      steps.push({ label: 'Planifier / replanifier la livraison', to: '/dashboard/deliveries', primary: true });
    }
    if (['responsable_ventes', 'administrateur', 'manager_general', 'directeur_operations', 'responsable_operations_pays', 'responsable_regional'].includes(role)) {
      steps.push({ label: 'Prévenir le client du retard', hint: 'Communiquer la nouvelle date estimée' });
    }
    steps.push({ label: 'Voir la commande', to: '/dashboard/orders' });
  }
  if (kind === 'stale_order') {
    if (['responsable_ventes', 'administrateur', 'manager_general', 'directeur_operations', 'responsable_operations_pays', 'responsable_regional'].includes(role)) {
      steps.push({ label: 'Valider ou annuler la commande', to: '/dashboard/orders', primary: true });
    }
    steps.push({ label: 'Vérifier la disponibilité du stock', to: '/dashboard/inventory' });
  }
  return steps;
};

const AnomalyRecommendations = () => {
  const { user, selectedPaysId } = useAuth();
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [loading, setLoading] = useState(true);

  const role = user?.role as UserRole | undefined;
  const isGlobal = role ? ANOMALY_GLOBAL_VIEW_ROLES.includes(role) : false;
  const userPays = user?.paysId ?? null;
  // Country scope: global roles can use selectedPaysId filter; others are forced to their own pays
  const paysFilter = isGlobal ? (selectedPaysId !== 'all' ? selectedPaysId : null) : userPays;

  useEffect(() => {
    if (!role) return;
    let cancelled = false;

    (async () => {
      setLoading(true);
      const out: Anomaly[] = [];
      const allowed = (k: AnomalyKind) => KIND_ROLES[k].includes(role);

      // 1. Low stock
      if (allowed('low_stock')) {
        let q = supabase.from('stock').select('id, quantite, seuil_min, pays_id, products(name, reference)');
        if (paysFilter) q = q.eq('pays_id', paysFilter);
        const { data } = await q;
        (data ?? [])
          .filter((s: any) => s.quantite <= s.seuil_min)
          .slice(0, 6)
          .forEach((s: any) => {
            const ratio = s.seuil_min > 0 ? s.quantite / s.seuil_min : 0;
            const sev: Severity = s.quantite === 0 ? 'critical' : ratio < 0.3 ? 'critical' : 'warning';
            out.push({
              id: `stock-${s.id}`,
              kind: 'low_stock',
              severity: sev,
              title: `Stock bas : ${s.products?.name ?? 'Produit'}`,
              description: `${s.quantite} unité(s) restante(s) — seuil ${s.seuil_min}${s.products?.reference ? ` · réf ${s.products.reference}` : ''}`,
              pays_id: s.pays_id,
              steps: stepsFor('low_stock', role, {}),
            });
          });
      }

      // 2. Pending payments (validated orders > 7 days, not paid)
      if (allowed('pending_payment')) {
        const since = new Date(Date.now() - 7 * 86400000).toISOString();
        let q = supabase.from('orders')
          .select('id, order_number, client, total, pays_id, created_at, payment_status, status')
          .eq('status', 'validee_ventes').neq('payment_status', 'paye').lte('created_at', since)
          .order('created_at', { ascending: true }).limit(6);
        if (paysFilter) q = q.eq('pays_id', paysFilter);
        const { data } = await q;
        (data ?? []).forEach((o: any) => {
          const days = Math.floor((Date.now() - new Date(o.created_at).getTime()) / 86400000);
          const sev: Severity = days > 30 ? 'critical' : days > 14 ? 'warning' : 'info';
          out.push({
            id: `pay-${o.id}`,
            kind: 'pending_payment',
            severity: sev,
            title: `Paiement en attente : ${o.order_number}`,
            description: `${o.client} · ${o.total?.toLocaleString()} F CFA · validée il y a ${days} jour(s)`,
            pays_id: o.pays_id,
            steps: stepsFor('pending_payment', role, {}),
          });
        });
      }

      // 3. Late deliveries (validated, delivery_date passed, not livree)
      if (allowed('late_delivery')) {
        const today = new Date().toISOString().slice(0, 10);
        let q = supabase.from('orders')
          .select('id, order_number, client, delivery_date, pays_id, status')
          .in('status', ['validee_ventes','en_preparation','en_livraison']).lt('delivery_date', today).limit(6);
        if (paysFilter) q = q.eq('pays_id', paysFilter);
        const { data } = await q;
        (data ?? []).filter((o: any) => o.delivery_date).forEach((o: any) => {
          const days = Math.floor((Date.now() - new Date(o.delivery_date).getTime()) / 86400000);
          const sev: Severity = days > 7 ? 'critical' : 'warning';
          out.push({
            id: `del-${o.id}`,
            kind: 'late_delivery',
            severity: sev,
            title: `Livraison en retard : ${o.order_number}`,
            description: `${o.client} · prévue le ${o.delivery_date} (${days} j de retard)`,
            pays_id: o.pays_id,
            steps: stepsFor('late_delivery', role, {}),
          });
        });
      }

      // 4. Stale orders (en_attente > 3 days)
      if (allowed('stale_order')) {
        const since = new Date(Date.now() - 3 * 86400000).toISOString();
        let q = supabase.from('orders')
          .select('id, order_number, client, total, pays_id, created_at')
          .eq('status', 'en_attente').lte('created_at', since)
          .order('created_at', { ascending: true }).limit(6);
        if (paysFilter) q = q.eq('pays_id', paysFilter);
        const { data } = await q;
        (data ?? []).forEach((o: any) => {
          const days = Math.floor((Date.now() - new Date(o.created_at).getTime()) / 86400000);
          out.push({
            id: `stale-${o.id}`,
            kind: 'stale_order',
            severity: days > 7 ? 'warning' : 'info',
            title: `Commande non traitée : ${o.order_number}`,
            description: `${o.client} · en attente depuis ${days} jour(s)`,
            pays_id: o.pays_id,
            steps: stepsFor('stale_order', role, {}),
          });
        });
      }

      // Sort: critical first, then warning, then info
      const order: Severity[] = ['critical', 'warning', 'info'];
      out.sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity));

      if (!cancelled) {
        setAnomalies(out);
        setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [role, paysFilter]);

  const counts = useMemo(() => ({
    critical: anomalies.filter(a => a.severity === 'critical').length,
    warning: anomalies.filter(a => a.severity === 'warning').length,
    info: anomalies.filter(a => a.severity === 'info').length,
  }), [anomalies]);

  if (!role || !KIND_ROLES.low_stock.concat(KIND_ROLES.pending_payment, KIND_ROLES.late_delivery, KIND_ROLES.stale_order).includes(role)) {
    return null;
  }

  return (
    <Card className="border border-border/50">
      <CardHeader>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-5 w-5 text-primary" />
              Anomalies & recommandations
            </CardTitle>
            <CardDescription>
              Prochaines actions suggérées selon votre rôle
              {!isGlobal && userPays ? ` · périmètre ${userPays.toUpperCase()}` : ''}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {counts.critical > 0 && <Badge variant="outline" className="bg-red-500/10 text-red-600 border-red-500/30">{counts.critical} critique{counts.critical > 1 ? 's' : ''}</Badge>}
            {counts.warning > 0 && <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/30">{counts.warning} attention</Badge>}
            {counts.info > 0 && <Badge variant="outline" className="bg-blue-500/10 text-blue-600 border-blue-500/30">{counts.info} info</Badge>}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-sm text-muted-foreground">Analyse en cours…</p>
        ) : anomalies.length === 0 ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-6">
            <ShieldAlert className="h-4 w-4 text-emerald-500" />
            Aucune anomalie détectée sur votre périmètre. Tout est sous contrôle.
          </div>
        ) : (
          <div className="space-y-3">
            {anomalies.slice(0, 8).map((a) => {
              const Icon = ICONS[a.kind];
              const sty = SEV_STYLES[a.severity];
              return (
                <div key={a.id} className={`p-3 rounded-lg bg-muted/30 border-l-4 ${sty.ring}`}>
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5"><Icon className="h-4 w-4 text-muted-foreground" /></div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium text-sm text-foreground">{a.title}</p>
                        <Badge variant="outline" className={sty.badge}>{sty.label}</Badge>
                        {a.pays_id && <Badge variant="outline" className="text-xs">{a.pays_id.toUpperCase()}</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">{a.description}</p>
                      {a.steps.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {a.steps.map((s, i) => s.to ? (
                            <Button key={i} asChild size="sm" variant={s.primary ? 'default' : 'outline'} className="h-7 text-xs">
                              <Link to={s.to} title={s.hint}>{s.label} <ChevronRight className="h-3 w-3 ml-1" /></Link>
                            </Button>
                          ) : (
                            <span key={i} className="inline-flex items-center text-xs text-muted-foreground bg-muted px-2 py-1 rounded" title={s.hint}>
                              <AlertTriangle className="h-3 w-3 mr-1" /> {s.label}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default AnomalyRecommendations;