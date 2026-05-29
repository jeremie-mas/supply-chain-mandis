import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

/**
 * Subscribe to realtime changes on module_access and view_settings.
 * When the admin updates settings, all connected users get refreshed data.
 */
export function useRealtimeSettings(onModuleAccessChange: () => void, onViewSettingsChange: () => void) {
  useEffect(() => {
    const channel = supabase
      .channel('settings-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'module_access' }, () => {
        onModuleAccessChange();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'view_settings' }, () => {
        onViewSettingsChange();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [onModuleAccessChange, onViewSettingsChange]);
}
