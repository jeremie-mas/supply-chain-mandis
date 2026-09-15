import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useRealtimeSettings } from '@/hooks/useRealtimeSync';
import { isGlobalRole } from '@/lib/roles';
import type { UserRole } from '@/types/auth';

export interface ModuleAccessEntry {
  role: string;
  module_key: string;
  is_enabled: boolean;
}

export interface ViewSettingEntry {
  role: string;
  module_key: string;
  column_key: string;
  is_visible: boolean;
  user_id?: string | null;
}

/**
 * Baseline default module access per role when no explicit configuration
 * row exists in the module_access table.
 * If an admin explicitly toggles a module in Settings, the database row
 * (is_enabled = true or false) always takes precedence.
 */
export const DEFAULT_ROLE_MODULES: Record<string, string[]> = {
  administrateur: [
    'dashboard', 'orders', 'inventory', 'products', 'deliveries', 'payments',
    'documents', 'subscriptions', 'shops', 'users', 'countries', 'reports', 'assistant', 'activity', 'settings'
  ],
  manager_general: [
    'dashboard', 'orders', 'inventory', 'products', 'deliveries', 'payments',
    'documents', 'subscriptions', 'shops', 'users', 'countries', 'reports', 'assistant', 'activity', 'settings'
  ],
  directeur_operations: [
    'dashboard', 'orders', 'inventory', 'products', 'deliveries', 'payments',
    'documents', 'subscriptions', 'shops', 'users', 'countries', 'reports', 'assistant', 'activity', 'settings'
  ],
  responsable_regional: [
    'dashboard', 'orders', 'inventory', 'deliveries', 'payments',
    'documents', 'subscriptions', 'shops', 'reports', 'assistant'
  ],
  responsable_operations_pays: [
    'dashboard', 'orders', 'inventory', 'deliveries', 'payments',
    'documents', 'subscriptions', 'shops', 'reports', 'assistant', 'activity'
  ],
  responsable_ventes: [
    'dashboard', 'orders', 'deliveries', 'payments',
    'subscriptions', 'shops', 'reports', 'assistant'
  ],
  comptable: [
    'dashboard', 'orders', 'payments', 'reports'
  ],
  responsable_logistique: [
    'dashboard', 'inventory', 'products', 'deliveries'
  ],
  audit_controle: [
    'dashboard', 'orders', 'inventory', 'products', 'deliveries', 'payments',
    'documents', 'subscriptions', 'shops', 'reports', 'activity'
  ],
  commercial_terrain: [
    'dashboard', 'orders', 'subscriptions'
  ],
  point_de_vente: [
    'dashboard', 'orders', 'inventory', 'deliveries', 'payments', 'subscriptions'
  ],
  boutique: [
    'dashboard', 'orders', 'inventory', 'deliveries', 'payments', 'subscriptions'
  ],
  vendeur: [
    'dashboard', 'products', 'subscriptions'
  ],
  client_grossiste: [
    'dashboard', 'orders', 'inventory', 'deliveries', 'payments'
  ],
  client_direct: [
    'dashboard', 'orders'
  ],
};

export function useModuleAccess() {
  const { user } = useAuth();
  const [moduleAccess, setModuleAccess] = useState<ModuleAccessEntry[]>([]);
  const [userOverrides, setUserOverrides] = useState<{ module_key: string; is_enabled: boolean }[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchAccess = useCallback(async () => {
    const promises: Promise<any>[] = [
      supabase.from('module_access').select('role, module_key, is_enabled'),
    ];
    if (user?.id) {
      promises.push(
        supabase
          .from('view_settings')
          .select('column_key, is_visible')
          .eq('module_key', 'app_modules')
          .eq('user_id', user.id)
      );
    }
    const [roleRes, userRes] = await Promise.all(promises);
    if (roleRes.data) setModuleAccess(roleRes.data);
    if (userRes?.data) {
      setUserOverrides(
        userRes.data.map((r: any) => ({ module_key: r.column_key, is_enabled: r.is_visible }))
      );
    }
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    fetchAccess();
  }, [fetchAccess]);

  // Realtime sync (listens to local window events, realtime broadcast, and postgres CDC)
  useRealtimeSettings(fetchAccess, fetchAccess);

  const hasModuleAccess = (moduleKey: string): boolean => {
    if (!user) return false;
    // Seul le super-administrateur technique a un accès inconditionnel garanti
    if (user.role === 'administrateur') return true;

    // 1. Dérogation spécifique par utilisateur (profil individuel)
    const userOverride = userOverrides.find(o => o.module_key === moduleKey);
    if (userOverride !== undefined) return userOverride.is_enabled;

    // 2. Paramétrage explicite par rôle en base de données
    const roleEntry = moduleAccess.find(a => a.role === user.role && a.module_key === moduleKey);
    if (roleEntry !== undefined) return roleEntry.is_enabled;

    // 3. Cadres dirigeants (MG, DO) : actifs par défaut sauf si explicitement désactivés ci-dessus
    if (user.role === 'manager_general' || user.role === 'directeur_operations') return true;

    // 4. Réglages de base par défaut selon le rôle
    const roleDefaults = DEFAULT_ROLE_MODULES[user.role];
    if (roleDefaults) return roleDefaults.includes(moduleKey);
    return false;
  };

  return { moduleAccess, hasModuleAccess, loading, refetch: fetchAccess };
}

export function useViewSettings(moduleKey: string) {
  const { user } = useAuth();
  const [settings, setSettings] = useState<ViewSettingEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchSettings = useCallback(async () => {
    if (!user || !moduleKey) return;
    const { data } = await supabase
      .from('view_settings')
      .select('role, module_key, column_key, is_visible, user_id')
      .eq('module_key', moduleKey);
    if (data) setSettings(data as ViewSettingEntry[]);
    setLoading(false);
  }, [user, moduleKey]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  // Realtime sync
  useRealtimeSettings(() => {}, fetchSettings);

  const isColumnVisible = (columnKey: string): boolean => {
    if (!user) return true;
    // 1. Dérogation au niveau de l'utilisateur (profil individuel)
    const userEntry = settings.find(
      s => s.user_id === user.id && s.column_key === columnKey
    );
    if (userEntry) return userEntry.is_visible;

    // 2. Paramétrage explicite au niveau du rôle
    const roleEntry = settings.find(
      s => s.role === user.role && s.column_key === columnKey && !s.user_id
    );
    if (roleEntry) return roleEntry.is_visible;

    // 3. Par défaut : visible pour tous
    return true;
  };

  return { settings, isColumnVisible, loading, refetch: fetchSettings };
}
