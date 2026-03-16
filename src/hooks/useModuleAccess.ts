import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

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

export function useModuleAccess() {
  const { user } = useAuth();
  const [moduleAccess, setModuleAccess] = useState<ModuleAccessEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAccess();
  }, [user]);

  const fetchAccess = async () => {
    const { data } = await supabase.from('module_access').select('role, module_key, is_enabled');
    if (data) setModuleAccess(data);
    setLoading(false);
  };

  const hasModuleAccess = (moduleKey: string): boolean => {
    if (!user) return false;
    const entry = moduleAccess.find(a => a.role === user.role && a.module_key === moduleKey);
    if (!entry) return false;
    return entry.is_enabled;
  };

  return { moduleAccess, hasModuleAccess, loading, refetch: fetchAccess };
}

export function useViewSettings(moduleKey: string) {
  const { user } = useAuth();
  const [settings, setSettings] = useState<ViewSettingEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user || !moduleKey) return;
    fetchSettings();
  }, [user, moduleKey]);

  const fetchSettings = async () => {
    const { data } = await supabase
      .from('view_settings')
      .select('role, module_key, column_key, is_visible, user_id')
      .eq('module_key', moduleKey);
    if (data) setSettings(data as ViewSettingEntry[]);
    setLoading(false);
  };

  const isColumnVisible = (columnKey: string): boolean => {
    if (!user) return true;
    // Check user-level override first
    const userEntry = settings.find(
      s => s.user_id === user.id && s.column_key === columnKey
    );
    if (userEntry) return userEntry.is_visible;
    // Fall back to role-level setting
    const roleEntry = settings.find(
      s => s.role === user.role && s.column_key === columnKey && !s.user_id
    );
    if (roleEntry) return roleEntry.is_visible;
    return true;
  };

  return { settings, isColumnVisible, loading, refetch: fetchSettings };
}
