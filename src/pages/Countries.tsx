import { useState } from 'react';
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
import { Globe, Plus, Users, ShoppingCart, Package, Edit } from 'lucide-react';

interface CountryStats {
  paysId: string;
  users: number;
  orders: number;
  stock: number;
  revenue: string;
}

const mockStats: CountryStats[] = [
  { paysId: 'ci', users: 15, orders: 48, stock: 320, revenue: '12 500 000 F CFA' },
  { paysId: 'sn', users: 10, orders: 32, stock: 210, revenue: '8 200 000 F CFA' },
  { paysId: 'ml', users: 8, orders: 18, stock: 145, revenue: '4 800 000 F CFA' },
  { paysId: 'bf', users: 6, orders: 12, stock: 98, revenue: '3 100 000 F CFA' },
  { paysId: 'tg', users: 5, orders: 9, stock: 76, revenue: '2 400 000 F CFA' },
  { paysId: 'bj', users: 4, orders: 7, stock: 54, revenue: '1 900 000 F CFA' },
];

const Countries = () => {
  const [editOpen, setEditOpen] = useState(false);

  const totalUsers = mockStats.reduce((s, c) => s + c.users, 0);
  const totalOrders = mockStats.reduce((s, c) => s + c.orders, 0);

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

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-blue-500/10"><Globe className="h-5 w-5 text-blue-500" /></div>
          <div><p className="text-2xl font-bold">{PAYS_LIST.length}</p><p className="text-sm text-muted-foreground">Pays actifs</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-emerald-500/10"><Users className="h-5 w-5 text-emerald-500" /></div>
          <div><p className="text-2xl font-bold">{totalUsers}</p><p className="text-sm text-muted-foreground">Utilisateurs total</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-amber-500/10"><ShoppingCart className="h-5 w-5 text-amber-500" /></div>
          <div><p className="text-2xl font-bold">{totalOrders}</p><p className="text-sm text-muted-foreground">Commandes total</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-purple-500/10"><Package className="h-5 w-5 text-purple-500" /></div>
          <div><p className="text-2xl font-bold">{mockStats.reduce((s, c) => s + c.stock, 0)}</p><p className="text-sm text-muted-foreground">Produits en stock</p></div>
        </CardContent></Card>
      </div>

      {/* Countries Table */}
      <Card>
        <CardHeader>
          <CardTitle>Vue d'ensemble par pays</CardTitle>
          <CardDescription>Activités et indicateurs clés pour chaque pays</CardDescription>
        </CardHeader>
        <CardContent>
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
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {PAYS_LIST.map(pays => {
                const stats = mockStats.find(s => s.paysId === pays.id);
                return (
                  <TableRow key={pays.id}>
                    <TableCell className="font-medium">{pays.nom}</TableCell>
                    <TableCell><Badge variant="outline">{pays.code}</Badge></TableCell>
                    <TableCell className="text-muted-foreground">{pays.devise}</TableCell>
                    <TableCell className="text-right font-semibold">{stats?.users || 0}</TableCell>
                    <TableCell className="text-right font-semibold">{stats?.orders || 0}</TableCell>
                    <TableCell className="text-right font-semibold">{stats?.stock || 0}</TableCell>
                    <TableCell className="text-right font-semibold">{stats?.revenue || '—'}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};

export default Countries;
