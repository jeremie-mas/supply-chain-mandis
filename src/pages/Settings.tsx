import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { ROLES_CONFIG, UserRole } from '@/types/auth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import {
  Settings as SettingsIcon, Shield, Eye, LayoutDashboard, Loader2,
  User, Users, Globe, CheckCircle2, XCircle,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import UsersAdmin from './UsersAdmin';
import Countries from './Countries';

const MODULES = [
  { key: 'dashboard', label: 'Tableau de bord', section: 'navigation' },
  { key: 'orders', label: 'Commandes', section: 'operations' },
  { key: 'inventory', label: 'Stocks', section: 'operations' },
  { key: 'products', label: 'Produits', section: 'operations' },
  { key: 'deliveries', label: 'Livraisons', section: 'operations' },
  { key: 'payments', label: 'Paiements', section: 'finance' },
  { key: 'documents', label: 'Documents', section: 'operations' },
  { key: 'users', label: 'Utilisateurs', section: 'admin' },
  { key: 'countries', label: 'Pays', section: 'admin' },
  { key: 'reports', label: 'Rapports', section: 'finance' },
  { key: 'settings', label: 'Paramètres', section: 'admin' },
];

const SECTIONS = [
  { key: 'navigation', label: 'Navigation', icon: LayoutDashboard },
  { key: 'operations', label: 'Opérations', icon: Shield },
  { key: 'finance', label: 'Finance & Rapports', icon: Eye },
  { key: 'admin', label: 'Administration', icon: SettingsIcon },
];

const MODULE_COLUMNS: Record<string, { key: string; label: string }[]> = {
  dashboard: [
    { key: 'total_commandes', label: 'Commandes actives' },
    { key: 'total_produits', label: 'Produits' },
    { key: 'alertes_stock', label: 'Alertes stock' },
    { key: 'chiffre_affaires', label: "Chiffre d'affaires" },
    { key: 'total_livraisons', label: 'Total livraisons' },
    { key: 'paiements_en_attente', label: 'Paiements en attente' },
    { key: 'stock_value', label: 'Valeur du stock' },
  ],
  orders: [
    { key: 'order_number', label: 'N° Commande' },
    { key: 'client', label: 'Client' },
    { key: 'client_type', label: 'Type client' },
    { key: 'total', label: 'Montant total' },
    { key: 'status', label: 'Statut' },
    { key: 'payment_status', label: 'Paiement' },
    { key: 'pays_id', label: 'Pays' },
    { key: 'delivery_date', label: 'Date livraison' },
    { key: 'notes', label: 'Notes' },
    { key: 'chiffre_affaires', label: "Chiffre d'affaires" },
    { key: 'kpi_total', label: 'KPI Total commandes' },
    { key: 'kpi_en_cours', label: 'KPI En cours' },
    { key: 'kpi_livrees', label: 'KPI Livrées' },
    { key: 'kpi_ca', label: "KPI Chiffre d'affaires" },
    { key: 'btn_ajouter', label: '🔘 Bouton Ajouter' },
    { key: 'btn_valider', label: '🔘 Bouton Valider' },
    { key: 'btn_modifier', label: '🔘 Bouton Modifier' },
  ],
  inventory: [
    { key: 'product_name', label: 'Produit' },
    { key: 'reference', label: 'Référence' },
    { key: 'category', label: 'Catégorie' },
    { key: 'quantite', label: 'Quantité' },
    { key: 'seuil_min', label: 'Seuil min' },
    { key: 'entrepot', label: 'Entrepôt' },
    { key: 'pays_id', label: 'Pays' },
    { key: 'valeur_stock', label: 'Valeur du stock' },
    { key: 'kpi_references', label: 'KPI Références' },
    { key: 'kpi_cartons', label: 'KPI Cartons décodeurs' },
    { key: 'kpi_vouchers', label: 'KPI Vouchers' },
    { key: 'kpi_alertes', label: 'KPI Alertes stock bas' },
    { key: 'btn_ajouter', label: '🔘 Bouton Ajouter mouvement' },
  ],
  products: [
    { key: 'name', label: 'Nom' },
    { key: 'reference', label: 'Référence' },
    { key: 'category', label: 'Catégorie' },
    { key: 'prix_achat', label: 'Prix achat' },
    { key: 'prix_vente', label: 'Prix vente' },
    { key: 'unite', label: 'Unité' },
    { key: 'pays_id', label: 'Pays' },
    { key: 'marge', label: 'Marge' },
    { key: 'chiffre_affaires', label: "Chiffre d'affaires" },
    { key: 'kpi_total_produits', label: 'KPI Total produits' },
    { key: 'kpi_actifs', label: 'KPI Actifs' },
    { key: 'kpi_categories', label: 'KPI Catégories' },
    { key: 'kpi_marge_moy', label: 'KPI Marge moyenne' },
    { key: 'btn_ajouter', label: '🔘 Bouton Ajouter' },
    { key: 'btn_modifier', label: '🔘 Bouton Modifier' },
    { key: 'btn_supprimer', label: '🔘 Bouton Supprimer' },
  ],
  payments: [
    { key: 'order_number', label: 'N° Commande' },
    { key: 'client', label: 'Client' },
    { key: 'total', label: 'Montant' },
    { key: 'payment_status', label: 'Statut paiement' },
    { key: 'pays_id', label: 'Pays' },
    { key: 'montant_paye', label: 'Montant payé' },
    { key: 'solde_restant', label: 'Solde restant' },
    { key: 'kpi_total_paiements', label: 'KPI Total paiements' },
    { key: 'kpi_valides', label: 'KPI Validés' },
    { key: 'kpi_en_attente', label: 'KPI En attente' },
    { key: 'kpi_rejetes', label: 'KPI Rejetés' },
    { key: 'btn_valider_paiement', label: '🔘 Bouton Valider paiement' },
  ],
  deliveries: [
    { key: 'order_number', label: 'N° Commande' },
    { key: 'client', label: 'Client' },
    { key: 'status', label: 'Statut' },
    { key: 'delivery_date', label: 'Date livraison' },
    { key: 'pays_id', label: 'Pays' },
    { key: 'montant_livraison', label: 'Montant livraison' },
    { key: 'kpi_total', label: 'KPI Total livraisons' },
    { key: 'kpi_preparation', label: 'KPI En préparation' },
    { key: 'kpi_transit', label: 'KPI En transit' },
    { key: 'kpi_livrees', label: 'KPI Livrées' },
    { key: 'kpi_echouees', label: 'KPI Échouées' },
    { key: 'btn_changer_statut', label: '🔘 Bouton Changer statut' },
  ],
  users: [
    { key: 'name', label: 'Nom' },
    { key: 'email', label: 'Email' },
    { key: 'role', label: 'Rôle' },
    { key: 'pays', label: 'Pays' },
    { key: 'status', label: 'Statut' },
    { key: 'created_at', label: 'Date création' },
  ],
  countries: [
    { key: 'nom', label: 'Nom du pays' },
    { key: 'code', label: 'Code' },
    { key: 'devise', label: 'Devise' },
    { key: 'users_count', label: 'Utilisateurs' },
    { key: 'orders_count', label: 'Commandes' },
    { key: 'stock_count', label: 'Produits en stock' },
    { key: 'chiffre_affaires', label: "Chiffre d'affaires" },
  ],
};

const EDITABLE_ROLES: UserRole[] = [
  'responsable_operations_pays',
  'responsable_ventes',
  'comptable',
  'responsable_logistique',
  'vendeur',
  'point_de_vente',
  'commercial_terrain',
  'boutique',
  'client_grossiste',
  'client_direct',
];

interface ModuleAccessRow { id: string; role: string; module_key: string; is_enabled: boolean; }
interface ViewSettingRow { id: string; role: string; module_key: string; column_key: string; is_visible: boolean; user_id?: string | null; }
interface UserOption { id: string; userId: string; firstName: string; lastName: string; email: string; role: UserRole; }

const Settings = () => {
  const { toast } = useToast();
  const [moduleAccess, setModuleAccess] = useState<ModuleAccessRow[]>([]);
  const [viewSettings, setViewSettings] = useState<ViewSettingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeRole, setActiveRole] = useState<UserRole>('responsable_operations_pays');
  const [selectedRole, setSelectedRole] = useState<UserRole>('responsable_operations_pays');
  const [viewMode, setViewMode] = useState<'role' | 'user'>('role');
  const [users, setUsers] = useState<UserOption[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>('');

  useEffect(() => { fetchAll(); }, []);

  const fetchAll = async () => {
    setLoading(true);
    const [{ data: access }, { data: views }, { data: profiles }, { data: roles }] = await Promise.all([
      supabase.from('module_access').select('*'),
      supabase.from('view_settings').select('*'),
      supabase.from('profiles').select('*'),
      supabase.from('user_roles').select('*'),
    ]);
    if (access) setModuleAccess(access as ModuleAccessRow[]);
    if (views) setViewSettings(views as ViewSettingRow[]);
    if (profiles && roles) {
      const roleMap = new Map(roles.map((r: any) => [r.user_id, r.role as UserRole]));
      const mapped: UserOption[] = profiles.map((p: any) => ({
        id: p.id,
        userId: p.user_id,
        firstName: p.first_name,
        lastName: p.last_name,
        email: p.email || '',
        role: roleMap.get(p.user_id) || 'client_direct',
      }));
      setUsers(mapped);
      if (mapped.length > 0) setSelectedUserId(mapped[0].userId);
    }
    setLoading(false);
  };

  const getAccess = (role: string, moduleKey: string): boolean => {
    const entry = moduleAccess.find(a => a.role === role && a.module_key === moduleKey);
    return entry?.is_enabled ?? false;
  };

  const toggleAccess = async (role: string, moduleKey: string) => {
    const existing = moduleAccess.find(a => a.role === role && a.module_key === moduleKey);
    if (existing) {
      const newVal = !existing.is_enabled;
      await supabase.from('module_access').update({ is_enabled: newVal }).eq('id', existing.id);
      setModuleAccess(prev => prev.map(a => a.id === existing.id ? { ...a, is_enabled: newVal } : a));
    } else {
      const { data } = await supabase.from('module_access')
        .insert({ role: role as any, module_key: moduleKey, is_enabled: true })
        .select().single();
      if (data) setModuleAccess(prev => [...prev, data as ModuleAccessRow]);
    }
  };

  const getColumnVisible = (role: string, moduleKey: string, columnKey: string, userId?: string): boolean => {
    if (userId) {
      const userEntry = viewSettings.find(v => (v as any).user_id === userId && v.module_key === moduleKey && v.column_key === columnKey);
      if (userEntry) return userEntry.is_visible;
    }
    const entry = viewSettings.find(v => v.role === role && v.module_key === moduleKey && v.column_key === columnKey && !(v as any).user_id);
    return entry?.is_visible ?? true;
  };

  const toggleColumn = async (role: string, moduleKey: string, columnKey: string, userId?: string) => {
    if (userId) {
      const existing = viewSettings.find(v => (v as any).user_id === userId && v.module_key === moduleKey && v.column_key === columnKey);
      if (existing) {
        const newVal = !existing.is_visible;
        await supabase.from('view_settings').update({ is_visible: newVal }).eq('id', existing.id);
        setViewSettings(prev => prev.map(v => v.id === existing.id ? { ...v, is_visible: newVal } : v));
      } else {
        const { data } = await supabase.from('view_settings')
          .insert({ role: role as any, module_key: moduleKey, column_key: columnKey, is_visible: false, user_id: userId } as any)
          .select().single();
        if (data) setViewSettings(prev => [...prev, data as ViewSettingRow]);
      }
    } else {
      const existing = viewSettings.find(v => v.role === role && v.module_key === moduleKey && v.column_key === columnKey && !(v as any).user_id);
      if (existing) {
        const newVal = !existing.is_visible;
        await supabase.from('view_settings').update({ is_visible: newVal }).eq('id', existing.id);
        setViewSettings(prev => prev.map(v => v.id === existing.id ? { ...v, is_visible: newVal } : v));
      } else {
        const { data } = await supabase.from('view_settings')
          .insert({ role: role as any, module_key: moduleKey, column_key: columnKey, is_visible: false })
          .select().single();
        if (data) setViewSettings(prev => [...prev, data as ViewSettingRow]);
      }
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const selectedUser = users.find(u => u.userId === selectedUserId);
  const viewRole = viewMode === 'user' ? (selectedUser?.role || 'client_direct') : selectedRole;
  const viewUserId = viewMode === 'user' ? selectedUserId : undefined;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <SettingsIcon className="h-6 w-6" /> Paramètres
        </h1>
        <p className="text-muted-foreground text-sm">Accès aux modules, visibilité des vues, utilisateurs et pays</p>
      </div>

      <Tabs defaultValue="modules" className="space-y-4">
        <TabsList>
          <TabsTrigger value="modules" className="flex items-center gap-2">
            <Shield className="h-4 w-4" /> Accès aux modules
          </TabsTrigger>
          <TabsTrigger value="views" className="flex items-center gap-2">
            <Eye className="h-4 w-4" /> Visibilité des vues
          </TabsTrigger>
          <TabsTrigger value="users" className="flex items-center gap-2">
            <Users className="h-4 w-4" /> Utilisateurs
          </TabsTrigger>
          <TabsTrigger value="countries" className="flex items-center gap-2">
            <Globe className="h-4 w-4" /> Pays
          </TabsTrigger>
        </TabsList>

        {/* ── TAB 1 : ACCÈS AUX MODULES ── */}
        <TabsContent value="modules" className="space-y-4">
          {/* Role pills */}
          <div className="flex flex-wrap gap-2">
            {EDITABLE_ROLES.map(role => {
              const activeCount = MODULES.filter(m => getAccess(role, m.key)).length;
              const isActive = activeRole === role;
              return (
                <button
                  key={role}
                  onClick={() => setActiveRole(role)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm font-medium transition-all
                    ${isActive
                      ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                      : 'bg-background text-foreground border-border hover:border-primary/50 hover:bg-muted/50'
                    }`}
                >
                  {ROLES_CONFIG[role].label}
                  <span className={`text-xs px-1.5 py-0.5 rounded-full font-semibold
                    ${isActive ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                    {activeCount}/{MODULES.length}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Module grid for the active role */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SECTIONS.map(section => {
              const sectionModules = MODULES.filter(m => m.section === section.key);
              const enabledCount = sectionModules.filter(m => getAccess(activeRole, m.key)).length;
              return (
                <Card key={section.key}>
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center justify-between text-sm font-semibold">
                      <span className="flex items-center gap-2">
                        <section.icon className="h-4 w-4 text-muted-foreground" />
                        {section.label}
                      </span>
                      <Badge variant="secondary" className="text-xs">
                        {enabledCount}/{sectionModules.length} actif{enabledCount > 1 ? 's' : ''}
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0 space-y-1">
                    {sectionModules.map(mod => {
                      const enabled = getAccess(activeRole, mod.key);
                      return (
                        <div
                          key={mod.key}
                          className={`flex items-center justify-between px-3 py-2 rounded-md transition-colors
                            ${enabled ? 'bg-primary/5' : 'bg-muted/30'}`}
                        >
                          <div className="flex items-center gap-2">
                            {enabled
                              ? <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0" />
                              : <XCircle className="h-3.5 w-3.5 text-muted-foreground/40 shrink-0" />
                            }
                            <span className={`text-sm ${enabled ? 'text-foreground' : 'text-muted-foreground'}`}>
                              {mod.label}
                            </span>
                          </div>
                          <Switch
                            checked={enabled}
                            onCheckedChange={() => toggleAccess(activeRole, mod.key)}
                          />
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* ── TAB 2 : VISIBILITÉ DES VUES ── */}
        <TabsContent value="views" className="space-y-4">
          {/* Selector row */}
          <div className="flex gap-3 flex-wrap items-end">
            <div className="space-y-1">
              <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Mode</Label>
              <Select value={viewMode} onValueChange={v => setViewMode(v as 'role' | 'user')}>
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="role">
                    <div className="flex items-center gap-2"><Shield className="h-3 w-3" /> Par rôle</div>
                  </SelectItem>
                  <SelectItem value="user">
                    <div className="flex items-center gap-2"><User className="h-3 w-3" /> Par utilisateur</div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {viewMode === 'role' ? (
              <div className="space-y-1">
                <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Rôle</Label>
                <Select value={selectedRole} onValueChange={v => setSelectedRole(v as UserRole)}>
                  <SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {EDITABLE_ROLES.map(role => (
                      <SelectItem key={role} value={role}>{ROLES_CONFIG[role].label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-1">
                <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Utilisateur</Label>
                <Select value={selectedUserId} onValueChange={setSelectedUserId}>
                  <SelectTrigger className="w-72"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {users.map(u => (
                      <SelectItem key={u.userId} value={u.userId}>
                        {u.firstName} {u.lastName}
                        <span className="text-muted-foreground ml-1">({ROLES_CONFIG[u.role]?.label})</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {viewMode === 'user' && selectedUser && (
            <div className="text-sm text-muted-foreground bg-muted/40 rounded-lg px-4 py-2.5 border border-border">
              Les réglages de cet utilisateur remplacent ceux de son rôle&nbsp;
              <Badge variant="outline" className="mx-1">{ROLES_CONFIG[selectedUser.role]?.label}</Badge>.
              Sans réglage utilisateur, c'est le rôle qui s'applique.
            </div>
          )}

          {/* All modules as accordion — no separate module selector needed */}
          <Accordion type="multiple" defaultValue={Object.keys(MODULE_COLUMNS)} className="space-y-2">
            {Object.entries(MODULE_COLUMNS).map(([moduleKey, cols]) => {
              const moduleLabel = MODULES.find(m => m.key === moduleKey)?.label ?? moduleKey;
              const visibleCount = cols.filter(c => getColumnVisible(viewRole, moduleKey, c.key, viewUserId)).length;
              return (
                <AccordionItem key={moduleKey} value={moduleKey} className="border rounded-lg px-4">
                  <AccordionTrigger className="hover:no-underline py-3">
                    <div className="flex items-center gap-3">
                      <span className="font-medium text-sm">{moduleLabel}</span>
                      <Badge variant="secondary" className="text-xs">
                        {visibleCount}/{cols.length} visible{visibleCount > 1 ? 's' : ''}
                      </Badge>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="pb-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {cols.map(col => {
                        const visible = getColumnVisible(viewRole, moduleKey, col.key, viewUserId);
                        return (
                          <div
                            key={col.key}
                            className={`flex items-center justify-between px-3 py-2 rounded-md transition-colors
                              ${visible ? 'bg-primary/5' : 'bg-muted/30'}`}
                          >
                            <span className={`text-sm ${visible ? 'text-foreground' : 'text-muted-foreground'}`}>
                              {col.label}
                            </span>
                            <Switch
                              checked={visible}
                              onCheckedChange={() => toggleColumn(viewRole, moduleKey, col.key, viewUserId)}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        </TabsContent>

        {/* ── TAB 3 : UTILISATEURS ── */}
        <TabsContent value="users">
          <UsersAdmin />
        </TabsContent>

        {/* ── TAB 4 : PAYS ── */}
        <TabsContent value="countries">
          <Countries />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Settings;
