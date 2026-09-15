import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { ROLES_CONFIG, UserRole } from '@/types/auth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import {
  Settings as SettingsIcon, Shield, Eye, EyeOff, LayoutDashboard, Loader2,
  User, Users, Globe, CheckCircle2, XCircle, Search, Power, Wifi, DollarSign, Save, Info,
} from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';
import { useRealtimeSettings, broadcastSettingsChange } from '@/hooks/useRealtimeSync';
import { DEFAULT_ROLE_MODULES } from '@/hooks/useModuleAccess';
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
  { key: 'subscriptions', label: 'Abonnements', section: 'operations' },
  { key: 'shops', label: 'Suivi Boutiques', section: 'operations' },
  { key: 'users', label: 'Utilisateurs', section: 'admin' },
  { key: 'countries', label: 'Pays', section: 'admin' },
  { key: 'reports', label: 'Rapports', section: 'finance' },
  { key: 'assistant', label: 'Assistant IA', section: 'operations' },
  { key: 'activity', label: 'Historique', section: 'admin' },
  { key: 'settings', label: 'Paramètres', section: 'admin' },
];

const SECTIONS = [
  { key: 'navigation', label: 'Navigation', icon: LayoutDashboard },
  { key: 'operations', label: 'Opérations', icon: Shield },
  { key: 'finance', label: 'Finance & Rapports', icon: Eye },
  { key: 'admin', label: 'Administration', icon: SettingsIcon },
];

const FORMULE_LABELS: Record<string, string> = {
  friendly: 'Friendly',
  queen: 'Queen',
  king: 'King',
};
const DECODER_ROLE_LABELS: Record<string, string> = {
  client_grossiste: 'Grossiste',
  point_de_vente: 'PDV',
  boutique: 'Boutique',
  commercial_terrain: 'Commercial terrain',
};

// Colonnes / KPI réellement contrôlables par module (alignées sur les clés
// effectivement utilisées dans chaque page via isColumnVisible). Seuls les
// modules qui consomment ces réglages figurent ici.
// Colonnes, KPI et Boutons d'action contrôlables par module.
// Préfixe 🔘 pour identifier immédiatement les boutons d'action configurables.
const MODULE_COLUMNS: Record<string, { key: string; label: string }[]> = {
  dashboard: [
    { key: 'total_commandes', label: 'KPI & Graphiques Commandes' },
    { key: 'total_livraisons', label: 'KPI & Graphique Livraisons' },
    { key: 'chiffre_affaires', label: "KPI & Graphique Chiffre d'affaires" },
    { key: 'stock_value', label: 'KPI & Graphique Valeur du stock' },
    { key: 'total_produits', label: 'KPI Total produits' },
    { key: 'alertes_stock', label: 'KPI Alertes stock' },
    { key: 'paiements_en_attente', label: 'KPI Paiements en attente' },
  ],
  orders: [
    { key: 'order_number', label: 'N° Commande' },
    { key: 'client', label: 'Client' },
    { key: 'client_type', label: 'Type client' },
    { key: 'categories', label: 'Catégories & Produits' },
    { key: 'total', label: 'Montant total' },
    { key: 'status', label: 'Statut' },
    { key: 'payment_status', label: 'Paiement' },
    { key: 'pays_id', label: 'Pays' },
    { key: 'kpi_total', label: 'KPI Total commandes' },
    { key: 'kpi_en_cours', label: 'KPI En cours' },
    { key: 'kpi_livrees', label: 'KPI Livrées' },
    { key: 'kpi_ca', label: "KPI Chiffre d'affaires" },
    { key: 'btn_nouvelle_commande', label: '🔘 Bouton Nouvelle commande' },
    { key: 'btn_telecharger_bon', label: '🔘 Bouton Télécharger bon de commande' },
    { key: 'btn_valider_do', label: '🔘 Bouton Valider (DO)' },
    { key: 'btn_valider_ventes', label: '🔘 Bouton Valider (Ventes)' },
    { key: 'btn_details', label: '🔘 Bouton Voir détails' },
  ],
  inventory: [
    { key: 'product_name', label: 'Produit' },
    { key: 'reference', label: 'Référence' },
    { key: 'category', label: 'Catégorie' },
    { key: 'quantite', label: 'Quantité' },
    { key: 'seuil_min', label: 'Seuil min' },
    { key: 'pays_id', label: 'Pays' },
    { key: 'kpi_references', label: 'KPI Références' },
    { key: 'kpi_cartons', label: 'KPI Cartons décodeurs' },
    { key: 'kpi_kits', label: 'KPI Kits paraboles' },
    { key: 'kpi_vouchers', label: 'KPI Vouchers' },
    { key: 'kpi_alertes', label: 'KPI Alertes stock bas' },
    { key: 'btn_nouveau_mouvement', label: '🔘 Bouton Nouveau mouvement' },
    { key: 'btn_import', label: '🔘 Bouton Importer CSV/Excel' },
  ],
  products: [
    { key: 'name', label: 'Nom' },
    { key: 'reference', label: 'Référence' },
    { key: 'category', label: 'Catégorie' },
    { key: 'prix_achat', label: 'Prix achat' },
    { key: 'prix_vente', label: 'Prix vente' },
    { key: 'pays_id', label: 'Pays' },
    { key: 'marge', label: 'Marge' },
    { key: 'kpi_total_produits', label: 'KPI Total produits' },
    { key: 'kpi_actifs', label: 'KPI Actifs' },
    { key: 'kpi_categories', label: 'KPI Catégories' },
    { key: 'kpi_marge_moy', label: 'KPI Marge moyenne' },
    { key: 'btn_ajouter', label: '🔘 Bouton Ajouter produit' },
    { key: 'btn_modifier', label: '🔘 Bouton Modifier produit' },
    { key: 'btn_supprimer', label: '🔘 Bouton Supprimer produit' },
  ],
  deliveries: [
    { key: 'order_number', label: 'N° Commande' },
    { key: 'client', label: 'Client' },
    { key: 'products', label: 'Catégorie & Produits' },
    { key: 'locality', label: 'Localité' },
    { key: 'total', label: 'Montant' },
    { key: 'status', label: 'Statut' },
    { key: 'pays_id', label: 'Pays' },
    { key: 'date', label: 'Date' },
    { key: 'kpi_en_cours', label: 'KPI En cours' },
    { key: 'kpi_livrees', label: 'KPI Livrées' },
    { key: 'kpi_conformes', label: 'KPI Conformes' },
    { key: 'btn_confirmer', label: '🔘 Bouton Expédier commande' },
    { key: 'btn_confirmer_reception', label: '🔘 Bouton Confirmer réception' },
  ],
  payments: [
    { key: 'numero', label: 'N° Paiement' },
    { key: 'commande', label: 'N° Commande' },
    { key: 'client', label: 'Client' },
    { key: 'montant', label: 'Montant' },
    { key: 'methode', label: 'Méthode / Opérateur' },
    { key: 'statut', label: 'Statut' },
    { key: 'date', label: 'Date' },
    { key: 'kpi_total_paiements', label: 'KPI Total paiements' },
    { key: 'kpi_valides', label: 'KPI Validés' },
    { key: 'kpi_en_attente', label: 'KPI En attente' },
    { key: 'kpi_rejetes', label: 'KPI Rejetés' },
    { key: 'btn_telecharger_facture', label: '🔘 Bouton Télécharger facture' },
    { key: 'btn_valider', label: '🔘 Bouton Valider paiement' },
    { key: 'btn_details', label: '🔘 Bouton Voir détails' },
    { key: 'btn_soumettre_paiement', label: '🔘 Bouton Déclarer paiement' },
  ],
  subscriptions: [
    { key: 'client_name', label: 'Client' },
    { key: 'formule', label: 'Formule' },
    { key: 'montant', label: 'Montant' },
    { key: 'status', label: 'Statut' },
    { key: 'voucher_number', label: 'N° Voucher' },
    { key: 'date_debut', label: 'Date début' },
    { key: 'pays_id', label: 'Pays' },
    { key: 'kpi_total', label: 'KPI Total abonnements' },
    { key: 'kpi_en_attente', label: 'KPI En attente' },
    { key: 'kpi_valides', label: 'KPI Validés' },
    { key: 'kpi_mensuels', label: 'KPI Abonnements ce mois' },
    { key: 'btn_nouveau', label: '🔘 Bouton Nouvel abonnement' },
  ],
  shops: [
    { key: 'kpi_total_boutiques', label: 'KPI Total boutiques' },
    { key: 'kpi_ca_total', label: "KPI Chiffre d'affaires" },
    { key: 'kpi_stock_total', label: 'KPI Stock décodeurs & kits' },
    { key: 'kpi_abonnements', label: 'KPI Abonnements vendus' },
    { key: 'shop_name', label: 'Nom de la boutique' },
    { key: 'manager', label: 'Gérant / Contact' },
    { key: 'locality', label: 'Localité / Ville' },
    { key: 'orders_count', label: 'Total Commandes' },
    { key: 'total_ca', label: "Chiffre d'affaires" },
    { key: 'stock_received', label: 'Stock reçu' },
    { key: 'subscriptions_count', label: 'Abonnements' },
    { key: 'payment_balance', label: 'Encours / Paiement' },
    { key: 'pays_id', label: 'Pays' },
    { key: 'status', label: 'Statut' },
    { key: 'btn_details', label: '🔘 Bouton Détails boutique' },
  ],
  documents: [
    { key: 'doc_name', label: 'Nom du fichier' },
    { key: 'doc_category', label: 'Catégorie' },
    { key: 'doc_size', label: 'Taille' },
    { key: 'doc_author', label: 'Auteur' },
    { key: 'doc_pays', label: 'Pays' },
    { key: 'doc_date', label: "Date d'ajout" },
    { key: 'btn_upload', label: '🔘 Bouton Ajouter un document' },
    { key: 'btn_download', label: '🔘 Bouton Télécharger document' },
    { key: 'btn_delete', label: '🔘 Bouton Supprimer document' },
  ],
  reports: [
    { key: 'tab_commandes', label: 'Onglet Commandes' },
    { key: 'tab_paiements', label: 'Onglet Paiements' },
    { key: 'tab_stocks', label: 'Onglet Stocks' },
    { key: 'tab_consolidation', label: 'Onglet Synthèse multi-pays' },
    { key: 'btn_export_csv', label: '🔘 Bouton Exporter CSV' },
    { key: 'btn_export_pdf', label: '🔘 Bouton Exporter PDF' },
  ],
  activity: [
    { key: 'kpi_total_activites', label: "KPI Total d'activités" },
    { key: 'col_utilisateur', label: 'Colonne Utilisateur' },
    { key: 'col_role', label: 'Colonne Rôle' },
    { key: 'col_action', label: 'Colonne Action' },
    { key: 'col_module', label: 'Colonne Module' },
    { key: 'col_date', label: 'Colonne Date & Heure' },
    { key: 'btn_export_csv', label: '🔘 Bouton Exporter CSV' },
  ],
};

const EDITABLE_ROLES: UserRole[] = [
  'manager_general',
  'directeur_operations',
  'responsable_regional',
  'responsable_operations_pays',
  'responsable_ventes',
  'comptable',
  'responsable_logistique',
  'audit_controle',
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
interface VoucherPrice { formule: string; prix_achat: number; prix_vente: number; }
interface DecoderPrice { role: string; prix_unite: number; prix_carton: number; }

const Settings = () => {
  const { toast } = useToast();
  const [moduleAccess, setModuleAccess] = useState<ModuleAccessRow[]>([]);
  const [viewSettings, setViewSettings] = useState<ViewSettingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [moduleMode, setModuleMode] = useState<'role' | 'user'>('role');
  const [selectedModuleUserId, setSelectedModuleUserId] = useState<string>('');
  const [activeRole, setActiveRole] = useState<UserRole>('responsable_operations_pays');
  const [selectedRole, setSelectedRole] = useState<UserRole>('responsable_operations_pays');
  const [viewMode, setViewMode] = useState<'role' | 'user'>('role');
  const [users, setUsers] = useState<UserOption[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [roleSearch, setRoleSearch] = useState('');
  const [colSearch, setColSearch] = useState('');
  const [voucherPrices, setVoucherPrices] = useState<VoucherPrice[]>([]);
  const [decoderPrices, setDecoderPrices] = useState<DecoderPrice[]>([]);
  const [editVoucher, setEditVoucher] = useState<Record<string, string>>({});
  const [editDecoder, setEditDecoder] = useState<Record<string, { unite: string; carton: string }>>({});
  const [savingPrices, setSavingPrices] = useState(false);

  useEffect(() => { fetchAll(); fetchPricing(); }, []);

  const fetchAll = async (silent = false) => {
    if (!silent) setLoading(true);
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
      setSelectedUserId(prev => prev || (mapped.length > 0 ? mapped[0].userId : ''));
    }
    if (!silent) setLoading(false);
  };

  const fetchPricing = async () => {
    const [{ data: vp }, { data: dp }] = await Promise.all([
      supabase.from('voucher_formule_prices').select('formule, prix_achat, prix_vente').order('formule'),
      supabase.from('decoder_role_prices').select('role, prix_unite, prix_carton').order('role'),
    ]);
    if (vp) {
      setVoucherPrices(vp as VoucherPrice[]);
      const ev: Record<string, string> = {};
      (vp as VoucherPrice[]).forEach(p => { ev[p.formule] = String(p.prix_vente); });
      setEditVoucher(ev);
    }
    if (dp) {
      setDecoderPrices(dp as DecoderPrice[]);
      const ed: Record<string, { unite: string; carton: string }> = {};
      (dp as DecoderPrice[]).forEach(p => { ed[p.role] = { unite: String(p.prix_unite), carton: String(p.prix_carton) }; });
      setEditDecoder(ed);
    }
  };

  const savePricing = async () => {
    setSavingPrices(true);
    try {
      for (const p of voucherPrices) {
        const newVal = parseInt(editVoucher[p.formule] || '0', 10);
        if (!isNaN(newVal) && newVal !== p.prix_vente) {
          await supabase.from('voucher_formule_prices').update({ prix_vente: newVal }).eq('formule', p.formule);
        }
      }
      for (const p of decoderPrices) {
        const ed = editDecoder[p.role];
        if (!ed) continue;
        const newUnite = parseInt(ed.unite || '0', 10);
        const newCarton = parseInt(ed.carton || '0', 10);
        if (!isNaN(newUnite) && !isNaN(newCarton) && (newUnite !== p.prix_unite || newCarton !== p.prix_carton)) {
          await supabase.from('decoder_role_prices').update({ prix_unite: newUnite, prix_carton: newCarton }).eq('role', p.role);
        }
      }
      await fetchPricing();
      toast({ title: 'Tarifs mis à jour', description: 'Les prix ont été enregistrés.' });
    } catch (err: any) {
      toast({ title: 'Erreur', description: err.message, variant: 'destructive' });
    }
    setSavingPrices(false);
  };

  // Garde la page synchronisée si un autre admin modifie les réglages en direct.
  useRealtimeSettings(() => fetchAll(true), () => fetchAll(true));

  const getAccess = (role: string, moduleKey: string): boolean => {
    const entry = moduleAccess.find(a => a.role === role && a.module_key === moduleKey);
    if (entry) return entry.is_enabled;
    return DEFAULT_ROLE_MODULES[role]?.includes(moduleKey) ?? false;
  };

  const toggleAccess = async (role: string, moduleKey: string) => {
    const existing = moduleAccess.find(a => a.role === role && a.module_key === moduleKey);
    const currentVal = existing ? existing.is_enabled : (DEFAULT_ROLE_MODULES[role]?.includes(moduleKey) ?? false);
    const newVal = !currentVal;

    if (existing) {
      await supabase.from('module_access').update({ is_enabled: newVal }).eq('id', existing.id);
      setModuleAccess(prev => prev.map(a => a.id === existing.id ? { ...a, is_enabled: newVal } : a));
    } else {
      const { data } = await supabase.from('module_access')
        .insert({ role: role as any, module_key: moduleKey, is_enabled: newVal })
        .select().single();
      if (data) setModuleAccess(prev => [...prev, data as ModuleAccessRow]);
    }
    broadcastSettingsChange({ type: 'module', role, moduleKey, value: newVal });
  };

  // Accès aux modules spécifiques par profil utilisateur individuel
  const getUserModuleAccess = (userId: string, role: string, moduleKey: string): boolean => {
    const override = viewSettings.find(
      v => (v as any).user_id === userId && v.module_key === 'app_modules' && v.column_key === moduleKey
    );
    if (override !== undefined) return override.is_visible;
    return getAccess(role, moduleKey);
  };

  const isModuleOverriddenForUser = (userId: string, moduleKey: string): boolean => {
    return viewSettings.some(
      v => (v as any).user_id === userId && v.module_key === 'app_modules' && v.column_key === moduleKey
    );
  };

  const toggleUserModuleAccess = async (userId: string, role: string, moduleKey: string) => {
    const existing = viewSettings.find(
      v => (v as any).user_id === userId && v.module_key === 'app_modules' && v.column_key === moduleKey
    );
    const currentVal = existing !== undefined ? existing.is_visible : getAccess(role, moduleKey);
    const newVal = !currentVal;

    if (existing) {
      await supabase.from('view_settings').update({ is_visible: newVal }).eq('id', existing.id);
      setViewSettings(prev => prev.map(v => v.id === existing.id ? { ...v, is_visible: newVal } : v));
    } else {
      const { data } = await supabase.from('view_settings')
        .insert({ role: role as any, module_key: 'app_modules', column_key: moduleKey, is_visible: newVal, user_id: userId } as any)
        .select().single();
      if (data) setViewSettings(prev => [...prev, data as ViewSettingRow]);
    }
    broadcastSettingsChange({ type: 'module', role, moduleKey, value: newVal });
  };

  const resetUserModuleOverrides = async (userId: string, role: string) => {
    const overrides = viewSettings.filter(
      v => (v as any).user_id === userId && v.module_key === 'app_modules'
    );
    if (overrides.length === 0) return;
    const ids = overrides.map(o => o.id);
    await supabase.from('view_settings').delete().in('id', ids);
    setViewSettings(prev => prev.filter(v => !ids.includes(v.id)));
    broadcastSettingsChange({ type: 'module', role });
    toast({ title: 'Réinitialisation effectuée', description: 'Les accès aux modules de cet utilisateur suivent désormais son rôle.' });
  };

  // Active/désactive plusieurs modules d'un coup pour un rôle (actions groupées).
  const setManyAccess = async (role: string, moduleKeys: string[], value: boolean) => {
    const updateIds: string[] = [];
    const toInsert: string[] = [];
    for (const key of moduleKeys) {
      const existing = moduleAccess.find(a => a.role === role && a.module_key === key);
      if (existing) { if (existing.is_enabled !== value) updateIds.push(existing.id); }
      else toInsert.push(key);
    }
    if (updateIds.length) {
      await supabase.from('module_access').update({ is_enabled: value }).in('id', updateIds);
    }
    let inserted: ModuleAccessRow[] = [];
    if (toInsert.length) {
      const { data } = await supabase.from('module_access')
        .insert(toInsert.map(k => ({ role: role as any, module_key: k, is_enabled: value })))
        .select();
      inserted = (data as ModuleAccessRow[]) || [];
    }
    setModuleAccess(prev => [
      ...prev.map(a => updateIds.includes(a.id) ? { ...a, is_enabled: value } : a),
      ...inserted,
    ]);
    broadcastSettingsChange({ type: 'module', role });
  };

  // Affiche/masque plusieurs colonnes d'un coup pour un rôle ou un utilisateur.
  const setManyColumns = async (role: string, moduleKey: string, columnKeys: string[], value: boolean, userId?: string) => {
    const updateIds: string[] = [];
    const toInsert: string[] = [];
    for (const key of columnKeys) {
      const existing = viewSettings.find(v =>
        v.module_key === moduleKey && v.column_key === key &&
        (userId ? (v as any).user_id === userId : !(v as any).user_id && v.role === role));
      if (existing) { if (existing.is_visible !== value) updateIds.push(existing.id); }
      else toInsert.push(key);
    }
    if (updateIds.length) {
      await supabase.from('view_settings').update({ is_visible: value }).in('id', updateIds);
    }
    let inserted: ViewSettingRow[] = [];
    if (toInsert.length) {
      const { data } = await supabase.from('view_settings')
        .insert(toInsert.map(k => ({ role: role as any, module_key: moduleKey, column_key: k, is_visible: value, ...(userId ? { user_id: userId } : {}) })) as any)
        .select();
      inserted = (data as ViewSettingRow[]) || [];
    }
    setViewSettings(prev => [
      ...prev.map(v => updateIds.includes(v.id) ? { ...v, is_visible: value } : v),
      ...inserted,
    ]);
    broadcastSettingsChange({ type: 'column', role, moduleKey });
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
        broadcastSettingsChange({ type: 'column', role, moduleKey, columnKey, value: newVal });
      } else {
        const { data } = await supabase.from('view_settings')
          .insert({ role: role as any, module_key: moduleKey, column_key: columnKey, is_visible: false, user_id: userId } as any)
          .select().single();
        if (data) setViewSettings(prev => [...prev, data as ViewSettingRow]);
        broadcastSettingsChange({ type: 'column', role, moduleKey, columnKey, value: false });
      }
    } else {
      const existing = viewSettings.find(v => v.role === role && v.module_key === moduleKey && v.column_key === columnKey && !(v as any).user_id);
      if (existing) {
        const newVal = !existing.is_visible;
        await supabase.from('view_settings').update({ is_visible: newVal }).eq('id', existing.id);
        setViewSettings(prev => prev.map(v => v.id === existing.id ? { ...v, is_visible: newVal } : v));
        broadcastSettingsChange({ type: 'column', role, moduleKey, columnKey, value: newVal });
      } else {
        const { data } = await supabase.from('view_settings')
          .insert({ role: role as any, module_key: moduleKey, column_key: columnKey, is_visible: false })
          .select().single();
        if (data) setViewSettings(prev => [...prev, data as ViewSettingRow]);
        broadcastSettingsChange({ type: 'column', role, moduleKey, columnKey, value: false });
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
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <SettingsIcon className="h-6 w-6" /> Paramètres
          </h1>
          <p className="text-muted-foreground text-sm">Accès aux modules, visibilité des vues, utilisateurs et pays</p>
        </div>
        <Badge variant="outline" className="gap-1.5 border-emerald-500/30 bg-emerald-500/10 text-emerald-600">
          <Wifi className="h-3.5 w-3.5" /> Synchronisation en temps réel
        </Badge>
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
          <TabsTrigger value="pricing" className="flex items-center gap-2">
            <DollarSign className="h-4 w-4" /> Tarification
          </TabsTrigger>
        </TabsList>

        {/* ── TAB 1 : ACCÈS AUX MODULES ── */}
        <TabsContent value="modules" className="space-y-4">
          {/* Note de gouvernance */}
          <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50/50 px-4 py-3 text-sm text-blue-700 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-300">
            <Info className="h-4 w-4 mt-0.5 shrink-0" />
            <span>
              L'administrateur technique conserve un accès inconditionnel aux Paramètres. Tous les profils métiers et utilisateurs (y compris Directeur des Opérations et Manager Général) peuvent avoir leurs accès aux modules, vues et boutons paramétrés et ajustés à tout moment.
            </span>
          </div>

          {/* Sélecteur de mode : Par rôle vs Par utilisateur */}
          <div className="flex gap-3 flex-wrap items-end">
            <div className="space-y-1">
              <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Mode de configuration</Label>
              <Select value={moduleMode} onValueChange={v => setModuleMode(v as 'role' | 'user')}>
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="role">
                    <div className="flex items-center gap-2"><Shield className="h-3.5 w-3.5" /> Par rôle / profil</div>
                  </SelectItem>
                  <SelectItem value="user">
                    <div className="flex items-center gap-2"><User className="h-3.5 w-3.5" /> Par utilisateur individuel</div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {moduleMode === 'role' ? (
              <div className="space-y-1 flex-1 min-w-[200px] max-w-xs">
                <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Recherche rôle</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Filtrer les rôles..."
                    className="pl-9 h-9"
                    value={roleSearch}
                    onChange={e => setRoleSearch(e.target.value)}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-1 flex-1 min-w-[240px]">
                <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Sélectionner un utilisateur</Label>
                <Select
                  value={selectedModuleUserId || (users[0]?.userId || '')}
                  onValueChange={setSelectedModuleUserId}
                >
                  <SelectTrigger className="w-full sm:w-80"><SelectValue placeholder="Choisir un utilisateur" /></SelectTrigger>
                  <SelectContent>
                    {users.map(u => (
                      <SelectItem key={u.userId} value={u.userId}>
                        {u.firstName} {u.lastName}
                        <span className="text-muted-foreground ml-1">({ROLES_CONFIG[u.role]?.label || u.role})</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {moduleMode === 'role' ? (
            <>
              {/* Role pills */}
              <div className="flex flex-wrap gap-2">
                {EDITABLE_ROLES.filter(role =>
                  (ROLES_CONFIG[role]?.label || role).toLowerCase().includes(roleSearch.toLowerCase())
                ).map(role => {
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
                      {ROLES_CONFIG[role]?.label || role}
                      <span className={`text-xs px-1.5 py-0.5 rounded-full font-semibold
                        ${isActive ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                        {activeCount}/{MODULES.length}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Bulk actions for the active role */}
              <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-4 py-2.5">
                <span className="text-sm text-muted-foreground">
                  Action groupée pour <span className="font-medium text-foreground">{ROLES_CONFIG[activeRole]?.label || activeRole}</span>
                </span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="h-8"
                    onClick={() => setManyAccess(activeRole, MODULES.map(m => m.key), true)}>
                    <Power className="h-3.5 w-3.5 text-emerald-500" /> Tout activer
                  </Button>
                  <Button variant="outline" size="sm" className="h-8"
                    onClick={() => setManyAccess(activeRole, MODULES.map(m => m.key), false)}>
                    <Power className="h-3.5 w-3.5 text-muted-foreground" /> Tout désactiver
                  </Button>
                </div>
              </div>

              {/* Module grid for the active role */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {SECTIONS.map(section => {
                  const sectionModules = MODULES.filter(m => m.section === section.key);
                  const enabledCount = sectionModules.filter(m => getAccess(activeRole, m.key)).length;
                  const allOn = enabledCount === sectionModules.length;
                  return (
                    <Card key={section.key}>
                      <CardHeader className="pb-3">
                        <CardTitle className="flex items-center justify-between text-sm font-semibold">
                          <span className="flex items-center gap-2">
                            <section.icon className="h-4 w-4 text-muted-foreground" />
                            {section.label}
                          </span>
                          <div className="flex items-center gap-2">
                            <Badge variant="secondary" className="text-xs">
                              {enabledCount}/{sectionModules.length} actif{enabledCount > 1 ? 's' : ''}
                            </Badge>
                            <button
                              type="button"
                              onClick={() => setManyAccess(activeRole, sectionModules.map(m => m.key), !allOn)}
                              className="text-xs font-normal text-primary hover:underline"
                            >
                              {allOn ? 'Tout désact.' : 'Tout act.'}
                            </button>
                          </div>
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
            </>
          ) : (
            (() => {
              const currentUserId = selectedModuleUserId || users[0]?.userId || '';
              const targetUser = users.find(u => u.userId === currentUserId);
              const userRole = targetUser?.role || 'client_direct';
              const hasCustomOverrides = MODULES.some(m => isModuleOverriddenForUser(currentUserId, m.key));

              return (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-muted/40 rounded-lg p-3 border border-border">
                    <div className="flex items-center gap-2">
                      <User className="h-4 w-4 text-primary" />
                      <span className="font-medium text-sm">
                        {targetUser ? `${targetUser.firstName} ${targetUser.lastName}` : 'Utilisateur sélectionné'}
                      </span>
                      <Badge variant="outline">{ROLES_CONFIG[userRole]?.label || userRole}</Badge>
                      {hasCustomOverrides && (
                        <Badge className="bg-amber-500/15 text-amber-700 border-amber-300 text-xs">
                          Accès personnalisés actifs
                        </Badge>
                      )}
                    </div>
                    {hasCustomOverrides && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs text-muted-foreground hover:text-foreground"
                        onClick={() => resetUserModuleOverrides(currentUserId, userRole)}
                      >
                        Réinitialiser sur le rôle
                      </Button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {SECTIONS.map(section => {
                      const sectionModules = MODULES.filter(m => m.section === section.key);
                      const enabledCount = sectionModules.filter(m => getUserModuleAccess(currentUserId, userRole, m.key)).length;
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
                              const enabled = getUserModuleAccess(currentUserId, userRole, mod.key);
                              const isOverridden = isModuleOverriddenForUser(currentUserId, mod.key);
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
                                    {isOverridden && (
                                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-medium">
                                        personnalisé
                                      </span>
                                    )}
                                  </div>
                                  <Switch
                                    checked={enabled}
                                    onCheckedChange={() => toggleUserModuleAccess(currentUserId, userRole, mod.key)}
                                  />
                                </div>
                              );
                            })}
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                </div>
              );
            })()
          )}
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

            <div className="space-y-1 flex-1 min-w-[180px]">
              <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Recherche</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Filtrer les colonnes, KPI, boutons..."
                  className="pl-9"
                  value={colSearch}
                  onChange={e => setColSearch(e.target.value)}
                />
              </div>
            </div>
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
            {Object.entries(MODULE_COLUMNS).map(([moduleKey, allCols]) => {
              const cols = allCols.filter(c => c.label.toLowerCase().includes(colSearch.toLowerCase()));
              if (cols.length === 0) return null;
              const moduleLabel = MODULES.find(m => m.key === moduleKey)?.label ?? moduleKey;
              const visibleCount = cols.filter(c => getColumnVisible(viewRole, moduleKey, c.key, viewUserId)).length;
              const allVisible = visibleCount === cols.length;
              return (
                <AccordionItem key={moduleKey} value={moduleKey} className="border rounded-lg px-4">
                  <AccordionTrigger className="hover:no-underline py-3">
                    <div className="flex items-center gap-3 flex-1">
                      <span className="font-medium text-sm">{moduleLabel}</span>
                      <Badge variant="secondary" className="text-xs">
                        {visibleCount}/{cols.length} visible{visibleCount > 1 ? 's' : ''}
                      </Badge>
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => { e.stopPropagation(); setManyColumns(viewRole, moduleKey, cols.map(c => c.key), !allVisible, viewUserId); }}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); setManyColumns(viewRole, moduleKey, cols.map(c => c.key), !allVisible, viewUserId); } }}
                        className="ml-auto mr-2 inline-flex items-center gap-1 text-xs font-normal text-primary hover:underline"
                      >
                        {allVisible ? <><EyeOff className="h-3.5 w-3.5" /> Tout masquer</> : <><Eye className="h-3.5 w-3.5" /> Tout afficher</>}
                      </span>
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

        {/* ── TAB 5 : TARIFICATION ── */}
        <TabsContent value="pricing" className="space-y-6">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Configurez les prix de vente des vouchers et des décodeurs par rôle acheteur.
            </p>
            <Button onClick={savePricing} disabled={savingPrices} className="gap-2">
              {savingPrices ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Enregistrer les tarifs
            </Button>
          </div>

          {/* Voucher prices */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-muted-foreground" />
                Prix des vouchers (par formule)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {(['friendly', 'queen', 'king'] as const).map(formule => (
                <div key={formule} className="flex items-center justify-between gap-4 rounded-md border px-4 py-3">
                  <div className="flex-1">
                    <p className="text-sm font-medium">{FORMULE_LABELS[formule]}</p>
                    <p className="text-xs text-muted-foreground">Prix de vente unitaire (F CFA)</p>
                  </div>
                  <div className="flex items-center gap-2 w-48">
                    <Input
                      type="number"
                      min={0}
                      value={editVoucher[formule] ?? ''}
                      onChange={e => setEditVoucher(prev => ({ ...prev, [formule]: e.target.value }))}
                      className="text-right h-9"
                    />
                    <span className="text-xs text-muted-foreground shrink-0">F CFA</span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Decoder prices */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-muted-foreground" />
                Prix des décodeurs (par rôle acheteur)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-[1fr_160px_160px] gap-x-4 gap-y-1 text-xs font-semibold text-muted-foreground uppercase tracking-wide px-4 pb-2">
                <span>Rôle</span>
                <span className="text-right">Prix unitaire</span>
                <span className="text-right">Prix carton (×20)</span>
              </div>
              <Separator className="mb-3" />
              <div className="space-y-2">
                {decoderPrices.map(p => (
                  <div key={p.role} className="grid grid-cols-[1fr_160px_160px] items-center gap-x-4 rounded-md border px-4 py-3">
                    <p className="text-sm font-medium">{DECODER_ROLE_LABELS[p.role] ?? p.role}</p>
                    <div className="flex items-center gap-1">
                      <Input
                        type="number"
                        min={0}
                        value={editDecoder[p.role]?.unite ?? ''}
                        onChange={e => setEditDecoder(prev => ({ ...prev, [p.role]: { ...prev[p.role], unite: e.target.value } }))}
                        className="text-right h-9"
                      />
                      <span className="text-[10px] text-muted-foreground shrink-0">F</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Input
                        type="number"
                        min={0}
                        value={editDecoder[p.role]?.carton ?? ''}
                        onChange={e => setEditDecoder(prev => ({ ...prev, [p.role]: { ...prev[p.role], carton: e.target.value } }))}
                        className="text-right h-9"
                      />
                      <span className="text-[10px] text-muted-foreground shrink-0">F</span>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Settings;
