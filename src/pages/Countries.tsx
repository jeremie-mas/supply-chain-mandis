import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from '@/components/ui/dialog';
import { PAYS_LIST } from '@/types/auth';
import { supabase } from '@/integrations/supabase/client';
import { Globe, Plus, Users, ShoppingCart, Package, Loader2 } from 'lucide-react';

interface CountryStats {
  paysId: string;
  users: number;
  orders: number;
  stock: number;
  revenue: number;
}

const Countries = () => {
  const [stats, setStats] = useState<CountryStats[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchStats = async () => {
    setLoading(true);
    try {
      // Utilisateurs par pays
      const { data: profiles } = await supabase
        .from('profiles')
        .select('pays_id')
        .not('pays_id', 'is', null);

      // Commandes par pays (colonne: total, pas total_amount)
      const { data: orders } = await supabase
        .from('orders')
        .select('pays_id, total');

      // Stock par pays
      const { data: stock } = await supabase
        .from('stock')
        .select('pays_id, quantite')
        .not('pays_id', 'is', null);

      const grouped: Record<string, CountryStats> = {};

      (profiles || []).forEach((p: any) => {
        const id = p.pays_id;
        if (!id) return;
        if (!grouped[id]) grouped[id] = { paysId: id, users: 0, orders: 0, stock: 0, revenue: 0 };
        grouped[id].users += 1;
      });

      (orders || []).forEach((o: any) => {
        const id = o.pays_id;
        if (!id) return;
        if (!grouped[id]) grouped[id] = { paysId: id, users: 0, orders: 0, stock: 0, revenue: 0 };
        grouped[id].orders += 1;
        grouped[id].revenue += o.total || 0;
      });

      (stock || []).forEach((s: any) => {
        const id = s.pays_id;
        if (!id) return;
        if (!grouped[id]) grouped[id] = { paysId: id, users: 0, orders: 0, stock: 0, revenue: 0 };
        grouped[id].stock += s.quantite || 0;
      });

      setStats(Object.values(grouped));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchStats(); }, []);

  const totalUsers = stats.reduce((s, c) => s + c.users, 0);
  const totalOrders = stats.reduce((s, c) => s + c.orders, 0);
  const totalStock = stats.reduce((s, c) => s + c.stock, 0);

  const formatRevenue = (amount: number) => {
    if (amount === 0) return '—';
    return `${amount.toLocaleString('fr-FR')} F CFA`;
  };

  const getStatForPays = (paysId: string) => stats.find(s => s.paysId === paysId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Gestion Multi-Pays</h1>
          <p className="text-muted-foreground">Supervision des activités par pays</p>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <Button className="gradient-primary"><Plus className="mr-2 h-4 w-4" /> Ajouter un pays</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Ajouter un pays</DialogTitle>
              <DialogDescription>Configurez un nouveau pays dans le système.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label>Nom du pays</Label><Input placeholder="Ex: Guinée" /></div>
                <div className="space-y-2"><Label>Code pays</Label><Input placeholder="Ex: GN" maxLength={2} /></div>
              </div>
              <div className="space-y-2"><Label>Devise</Label><Input placeholder="Ex: F CFA" /></div>
            </div>
            <DialogFooter>
              <Button variant="outline">Annuler</Button>
              <Button className="gradient-primary">Ajouter</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-blue-500/10"><Globe className="h-5 w-5 text-blue-500" /></div>
          <div><p className="text-2xl font-bold">{PAYS_LIST.length}</p><p className="text-sm text-muted-foreground">Pays configurés</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-emerald-500/10"><Users className="h-5 w-5 text-emerald-500" /></div>
          <div><p className="text-2xl font-bold">{loading ? '—' : totalUsers}</p><p className="text-sm text-muted-foreground">Utilisateurs total</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-amber-500/10"><ShoppingCart className="h-5 w-5 text-amber-500" /></div>
          <div><p className="text-2xl font-bold">{loading ? '—' : totalOrders}</p><p className="text-sm text-muted-foreground">Commandes total</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-purple-500/10"><Package className="h-5 w-5 text-purple-500" /></div>
          <div><p className="text-2xl font-bold">{loading ? '—' : totalStock}</p><p className="text-sm text-muted-foreground">Produits en stock</p></div>
        </CardContent></Card>
      </div>

      {/* Countries Table */}
      <Card>
        <CardHeader>
          <CardTitle>Vue d'ensemble par pays</CardTitle>
          <CardDescription>Activités et indicateurs clés pour chaque pays — données réelles</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12 gap-3 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Chargement des statistiques…</span>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pays</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Devise</TableHead>
                  <TableHead className="text-right">Utilisateurs</TableHead>
                  <TableHead className="text-right">Commandes</TableHead>
                  <TableHead className="text-right">Produits stock</TableHead>
                  <TableHead className="text-right">Chiffre d'affaires</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {PAYS_LIST.map(pays => {
                  const s = getStatForPays(pays.id);
                  return (
                    <TableRow key={pays.id}>
                      <TableCell className="font-medium">{pays.nom}</TableCell>
                      <TableCell><Badge variant="outline">{pays.code}</Badge></TableCell>
                      <TableCell className="text-muted-foreground">{pays.devise}</TableCell>
                      <TableCell className="text-right font-semibold">{s?.users ?? 0}</TableCell>
                      <TableCell className="text-right font-semibold">{s?.orders ?? 0}</TableCell>
                      <TableCell className="text-right font-semibold">{s?.stock ?? 0}</TableCell>
                      <TableCell className="text-right font-semibold">{formatRevenue(s?.revenue ?? 0)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Countries;
