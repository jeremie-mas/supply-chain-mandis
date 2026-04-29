import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useViewSettings } from '@/hooks/useModuleAccess';
import { PAYS_LIST } from '@/types/auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import {
  Truck, Search, Plus, MapPin, Clock, CheckCircle2, Package, AlertTriangle, User, Phone, Calendar,
} from 'lucide-react';

type DeliveryStatus = 'en_preparation' | 'en_transit' | 'livree' | 'echouee' | 'retour';

interface Transporter {
  id: string;
  name: string;
  phone: string;
  vehicule: string;
  paysId: string;
  isAvailable: boolean;
}

interface Delivery {
  id: string;
  reference: string;
  orderId: string;
  clientName: string;
  clientPhone: string;
  adresseLivraison: string;
  transporterId: string;
  transporterName: string;
  status: DeliveryStatus;
  datePrevue: string;
  dateExpedition?: string;
  dateLivraison?: string;
  paysId: string;
  nombreColis: number;
  poids: string;
  notes?: string;
}

const STATUS_CONFIG: Record<DeliveryStatus, { label: string; color: string; icon: React.ElementType }> = {
  en_preparation: { label: 'En préparation', color: 'bg-amber-500/10 text-amber-600 border-amber-200', icon: Package },
  en_transit: { label: 'En transit', color: 'bg-blue-500/10 text-blue-600 border-blue-200', icon: Truck },
  livree: { label: 'Livrée', color: 'bg-emerald-500/10 text-emerald-600 border-emerald-200', icon: CheckCircle2 },
  echouee: { label: 'Échouée', color: 'bg-destructive/10 text-destructive border-destructive/20', icon: AlertTriangle },
  retour: { label: 'Retour', color: 'bg-purple-500/10 text-purple-600 border-purple-200', icon: Package },
};

const mockTransporters: Transporter[] = [
  { id: 't1', name: 'Kouamé Transport', phone: '+225 07 08 09 10', vehicule: 'Camion 10T', paysId: 'ci', isAvailable: true },
  { id: 't2', name: 'Abidjan Express', phone: '+225 01 02 03 04', vehicule: 'Fourgon', paysId: 'ci', isAvailable: false },
  { id: 't3', name: 'Diop Logistique', phone: '+221 77 123 45 67', vehicule: 'Camion 5T', paysId: 'sn', isAvailable: true },
  { id: 't4', name: 'Dakar Fret', phone: '+221 78 234 56 78', vehicule: 'Camionnette', paysId: 'sn', isAvailable: true },
  { id: 't5', name: 'Bamako Transit', phone: '+223 70 12 34 56', vehicule: 'Camion 8T', paysId: 'ml', isAvailable: true },
  { id: 't6', name: 'Ouaga Express', phone: '+226 70 45 67 89', vehicule: 'Fourgon', paysId: 'bf', isAvailable: false },
  { id: 't7', name: 'Lomé Transport', phone: '+228 90 12 34 56', vehicule: 'Camion 5T', paysId: 'tg', isAvailable: true },
  { id: 't8', name: 'Cotonou Fret', phone: '+229 97 12 34 56', vehicule: 'Camionnette', paysId: 'bj', isAvailable: true },
];

const mockDeliveries: Delivery[] = [
  { id: '1', reference: 'LIV-001', orderId: 'CMD-001', clientName: 'Société ABC', clientPhone: '+225 07 11 22 33', adresseLivraison: 'Zone Industrielle, Abidjan', transporterId: 't1', transporterName: 'Kouamé Transport', status: 'en_transit', datePrevue: '28 Fév 2026', dateExpedition: '25 Fév 2026', paysId: 'ci', nombreColis: 5, poids: '120 kg' },
  { id: '2', reference: 'LIV-002', orderId: 'CMD-003', clientName: 'TechShop Dakar', clientPhone: '+221 77 234 56 78', adresseLivraison: 'Rue 10, Médina, Dakar', transporterId: 't3', transporterName: 'Diop Logistique', status: 'livree', datePrevue: '24 Fév 2026', dateExpedition: '22 Fév 2026', dateLivraison: '24 Fév 2026', paysId: 'sn', nombreColis: 2, poids: '45 kg' },
  { id: '3', reference: 'LIV-003', orderId: 'CMD-005', clientName: 'Bamako Electronics', clientPhone: '+223 70 98 76 54', adresseLivraison: 'ACI 2000, Bamako', transporterId: 't5', transporterName: 'Bamako Transit', status: 'en_preparation', datePrevue: '02 Mar 2026', paysId: 'ml', nombreColis: 8, poids: '250 kg' },
  { id: '4', reference: 'LIV-004', orderId: 'CMD-007', clientName: 'Bureau Plus CI', clientPhone: '+225 01 55 66 77', adresseLivraison: 'Cocody, Abidjan', transporterId: 't2', transporterName: 'Abidjan Express', status: 'echouee', datePrevue: '20 Fév 2026', dateExpedition: '18 Fév 2026', paysId: 'ci', nombreColis: 1, poids: '15 kg', notes: 'Client absent lors de la livraison' },
  { id: '5', reference: 'LIV-005', orderId: 'CMD-009', clientName: 'Ouaga Tech', clientPhone: '+226 70 11 22 33', adresseLivraison: 'Zone commerciale, Ouagadougou', transporterId: 't6', transporterName: 'Ouaga Express', status: 'en_transit', datePrevue: '01 Mar 2026', dateExpedition: '26 Fév 2026', paysId: 'bf', nombreColis: 3, poids: '80 kg' },
  { id: '6', reference: 'LIV-006', orderId: 'CMD-011', clientName: 'Lomé Digital', clientPhone: '+228 90 55 66 77', adresseLivraison: 'Boulevard du Mono, Lomé', transporterId: 't7', transporterName: 'Lomé Transport', status: 'livree', datePrevue: '22 Fév 2026', dateExpedition: '20 Fév 2026', dateLivraison: '22 Fév 2026', paysId: 'tg', nombreColis: 4, poids: '90 kg' },
  { id: '7', reference: 'LIV-007', orderId: 'CMD-013', clientName: 'Cotonou Market', clientPhone: '+229 97 88 99 00', adresseLivraison: 'Marché Dantokpa, Cotonou', transporterId: 't8', transporterName: 'Cotonou Fret', status: 'en_preparation', datePrevue: '03 Mar 2026', paysId: 'bj', nombreColis: 6, poids: '175 kg' },
  { id: '8', reference: 'LIV-008', orderId: 'CMD-015', clientName: 'InfoPlus SN', clientPhone: '+221 78 44 55 66', adresseLivraison: 'Plateau, Dakar', transporterId: 't4', transporterName: 'Dakar Fret', status: 'retour', datePrevue: '19 Fév 2026', dateExpedition: '17 Fév 2026', paysId: 'sn', nombreColis: 1, poids: '8 kg', notes: 'Produit refusé par le client' },
];

const Deliveries = () => {
  const { selectedPaysId } = useAuth();
  const { isColumnVisible: v } = useViewSettings('deliveries');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedDelivery, setSelectedDelivery] = useState<Delivery | null>(null);

  const countryFiltered = mockDeliveries.filter(d => selectedPaysId === 'all' || d.paysId === selectedPaysId);
  const countryTransporters = mockTransporters.filter(t => selectedPaysId === 'all' || t.paysId === selectedPaysId);

  const filtered = countryFiltered.filter(d => {
    const matchSearch = d.reference.toLowerCase().includes(search.toLowerCase()) || d.clientName.toLowerCase().includes(search.toLowerCase()) || d.transporterName.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'all' || d.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const stats = {
    total: countryFiltered.length,
    enPreparation: countryFiltered.filter(d => d.status === 'en_preparation').length,
    enTransit: countryFiltered.filter(d => d.status === 'en_transit').length,
    livrees: countryFiltered.filter(d => d.status === 'livree').length,
    echouees: countryFiltered.filter(d => d.status === 'echouee' || d.status === 'retour').length,
  };

  const tauxLivraison = stats.total > 0 ? Math.round((stats.livrees / stats.total) * 100) : 0;
  const getPaysName = (id: string) => PAYS_LIST.find(p => p.id === id)?.nom || id;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Gestion des Livraisons</h1>
          <p className="text-muted-foreground">Suivi en temps réel, transporteurs et statuts</p>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <Button className="gradient-primary">
              <Plus className="mr-2 h-4 w-4" /> Nouvelle livraison
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Créer une livraison</DialogTitle>
              <DialogDescription>Associer une commande à un transporteur.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label>N° Commande</Label><Input placeholder="CMD-XXX" /></div>
                <div className="space-y-2"><Label>Date prévue</Label><Input type="date" /></div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label>Client</Label><Input placeholder="Nom du client" /></div>
                <div className="space-y-2"><Label>Téléphone</Label><Input placeholder="+225 XX XX XX XX" /></div>
              </div>
              <div className="space-y-2"><Label>Adresse de livraison</Label><Input placeholder="Adresse complète" /></div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label>Nombre de colis</Label><Input type="number" placeholder="1" /></div>
                <div className="space-y-2"><Label>Poids total</Label><Input placeholder="Ex: 50 kg" /></div>
              </div>
              <div className="space-y-2">
                <Label>Transporteur</Label>
                <Select>
                  <SelectTrigger><SelectValue placeholder="Choisir un transporteur" /></SelectTrigger>
                  <SelectContent>
                    {countryTransporters.filter(t => t.isAvailable).map(t => (
                      <SelectItem key={t.id} value={t.id}>{t.name} — {t.vehicule}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline">Annuler</Button>
              <Button className="gradient-primary">Créer</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-5">
        {v('kpi_total') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-blue-500/10"><Truck className="h-5 w-5 text-blue-500" /></div>
          <div><p className="text-2xl font-bold">{stats.total}</p><p className="text-sm text-muted-foreground">Total</p></div>
        </CardContent></Card>}
        {v('kpi_preparation') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-amber-500/10"><Package className="h-5 w-5 text-amber-500" /></div>
          <div><p className="text-2xl font-bold">{stats.enPreparation}</p><p className="text-sm text-muted-foreground">Préparation</p></div>
        </CardContent></Card>}
        {v('kpi_transit') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-blue-500/10"><Clock className="h-5 w-5 text-blue-500" /></div>
          <div><p className="text-2xl font-bold">{stats.enTransit}</p><p className="text-sm text-muted-foreground">En transit</p></div>
        </CardContent></Card>}
        {v('kpi_livrees') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-emerald-500/10"><CheckCircle2 className="h-5 w-5 text-emerald-500" /></div>
          <div><p className="text-2xl font-bold">{stats.livrees}</p><p className="text-sm text-muted-foreground">Livrées</p></div>
        </CardContent></Card>}
        {v('kpi_echouees') && <Card><CardContent className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-destructive/10"><AlertTriangle className="h-5 w-5 text-destructive" /></div>
          <div><p className="text-2xl font-bold">{stats.echouees}</p><p className="text-sm text-muted-foreground">Échouées</p></div>
        </CardContent></Card>}
      </div>

      {/* Taux de livraison */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium">Taux de livraison réussie</p>
            <p className="text-sm font-bold">{tauxLivraison}%</p>
          </div>
          <Progress value={tauxLivraison} className="h-2" />
        </CardContent>
      </Card>

      <Tabs defaultValue="deliveries" className="space-y-4">
        <TabsList>
          <TabsTrigger value="deliveries">Livraisons</TabsTrigger>
          <TabsTrigger value="transporters">Transporteurs ({countryTransporters.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="deliveries">
          <Card>
            <CardHeader>
              <div className="flex flex-col md:flex-row md:items-center gap-4">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input placeholder="Rechercher une livraison..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[200px]"><SelectValue placeholder="Statut" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tous les statuts</SelectItem>
                    {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
                      <SelectItem key={key} value={key}>{cfg.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                 <TableHeader>
                  <TableRow>
                    {v('reference') && <TableHead>Référence</TableHead>}
                    {v('client') && <TableHead>Client</TableHead>}
                    {v('transporteur') && <TableHead>Transporteur</TableHead>}
                    {v('destination') && <TableHead>Destination</TableHead>}
                    {v('pays') && <TableHead>Pays</TableHead>}
                    {v('colis') && <TableHead>Colis</TableHead>}
                    {v('date_prevue') && <TableHead>Date prévue</TableHead>}
                    {v('statut') && <TableHead>Statut</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map(d => {
                    const cfg = STATUS_CONFIG[d.status];
                    const StatusIcon = cfg.icon;
                    return (
                      <TableRow key={d.id} className="cursor-pointer hover:bg-muted/50" onClick={() => setSelectedDelivery(d)}>
                        {v('reference') && <TableCell className="font-mono text-sm">{d.reference}</TableCell>}
                        {v('client') && <TableCell>
                          <div>
                            <p className="font-medium">{d.clientName}</p>
                            <p className="text-xs text-muted-foreground">{d.orderId}</p>
                          </div>
                        </TableCell>}
                        {v('transporteur') && <TableCell className="text-sm">{d.transporterName}</TableCell>}
                        {v('destination') && <TableCell className="text-sm max-w-[200px] truncate">{d.adresseLivraison}</TableCell>}
                        {v('pays') && <TableCell className="text-sm">{getPaysName(d.paysId)}</TableCell>}
                        {v('colis') && <TableCell className="text-sm">{d.nombreColis} ({d.poids})</TableCell>}
                        {v('date_prevue') && <TableCell className="text-sm">{d.datePrevue}</TableCell>}
                        {v('statut') && <TableCell>
                          <Badge variant="outline" className={`gap-1 ${cfg.color}`}>
                            <StatusIcon className="h-3 w-3" />
                            {cfg.label}
                          </Badge>
                        </TableCell>}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {filtered.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  <Truck className="h-12 w-12 mx-auto mb-3 opacity-50" />
                  <p>Aucune livraison trouvée.</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="transporters">
          <Card>
            <CardHeader>
              <CardTitle>Transporteurs</CardTitle>
              <CardDescription>Liste des transporteurs par pays</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Transporteur</TableHead>
                    <TableHead>Téléphone</TableHead>
                    <TableHead>Véhicule</TableHead>
                    <TableHead>Pays</TableHead>
                    <TableHead>Disponibilité</TableHead>
                    <TableHead>Livraisons actives</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {countryTransporters.map(t => {
                    const activeLivraisons = countryFiltered.filter(d => d.transporterId === t.id && ['en_preparation', 'en_transit'].includes(d.status)).length;
                    return (
                      <TableRow key={t.id}>
                        <TableCell className="font-medium">{t.name}</TableCell>
                        <TableCell className="text-sm">{t.phone}</TableCell>
                        <TableCell className="text-sm">{t.vehicule}</TableCell>
                        <TableCell className="text-sm">{getPaysName(t.paysId)}</TableCell>
                        <TableCell>
                          <Badge variant={t.isAvailable ? 'default' : 'secondary'}>
                            {t.isAvailable ? 'Disponible' : 'Occupé'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm font-semibold">{activeLivraisons}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Delivery detail dialog */}
      <Dialog open={!!selectedDelivery} onOpenChange={open => !open && setSelectedDelivery(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Truck className="h-5 w-5" /> {selectedDelivery?.reference}
            </DialogTitle>
            <DialogDescription>Commande {selectedDelivery?.orderId} • {selectedDelivery && getPaysName(selectedDelivery.paysId)}</DialogDescription>
          </DialogHeader>
          {selectedDelivery && (
            <div className="space-y-4">
              {/* Status */}
              <div className="flex items-center gap-2">
                {(() => { const cfg = STATUS_CONFIG[selectedDelivery.status]; const Icon = cfg.icon; return <Badge variant="outline" className={`gap-1 text-sm ${cfg.color}`}><Icon className="h-4 w-4" />{cfg.label}</Badge>; })()}
              </div>

              {/* Timeline */}
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-xs text-muted-foreground">Date prévue</p>
                    <p className="text-sm font-medium">{selectedDelivery.datePrevue}</p>
                  </div>
                </div>
                {selectedDelivery.dateExpedition && (
                  <div className="flex items-center gap-3">
                    <Truck className="h-4 w-4 text-blue-500" />
                    <div>
                      <p className="text-xs text-muted-foreground">Expédié le</p>
                      <p className="text-sm font-medium">{selectedDelivery.dateExpedition}</p>
                    </div>
                  </div>
                )}
                {selectedDelivery.dateLivraison && (
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    <div>
                      <p className="text-xs text-muted-foreground">Livré le</p>
                      <p className="text-sm font-medium">{selectedDelivery.dateLivraison}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Info */}
              <div className="grid grid-cols-2 gap-4">
                <div className="p-3 rounded-lg bg-muted">
                  <div className="flex items-center gap-2 mb-1"><User className="h-3 w-3 text-muted-foreground" /><p className="text-xs text-muted-foreground">Client</p></div>
                  <p className="font-medium text-sm">{selectedDelivery.clientName}</p>
                  <p className="text-xs text-muted-foreground">{selectedDelivery.clientPhone}</p>
                </div>
                <div className="p-3 rounded-lg bg-muted">
                  <div className="flex items-center gap-2 mb-1"><Truck className="h-3 w-3 text-muted-foreground" /><p className="text-xs text-muted-foreground">Transporteur</p></div>
                  <p className="font-medium text-sm">{selectedDelivery.transporterName}</p>
                </div>
                <div className="p-3 rounded-lg bg-muted col-span-2">
                  <div className="flex items-center gap-2 mb-1"><MapPin className="h-3 w-3 text-muted-foreground" /><p className="text-xs text-muted-foreground">Adresse</p></div>
                  <p className="font-medium text-sm">{selectedDelivery.adresseLivraison}</p>
                </div>
              </div>

              <div className="flex gap-4 text-sm">
                <span><strong>{selectedDelivery.nombreColis}</strong> colis</span>
                <span><strong>{selectedDelivery.poids}</strong></span>
              </div>

              {selectedDelivery.notes && (
                <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30">
                  <p className="text-sm"><strong>Note :</strong> {selectedDelivery.notes}</p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Deliveries;
