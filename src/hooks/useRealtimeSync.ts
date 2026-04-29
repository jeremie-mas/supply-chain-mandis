import { useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';

export function useRealtimeSettings(onModuleAccessChange: () => void, onViewSettingsChange: () => void) {
  const onModuleAccessChangeRef = useRef(onModuleAccessChange);
  const onViewSettingsChangeRef = useRef(onViewSettingsChange);

  useEffect(() => {
    onModuleAccessChangeRef.current = onModuleAccessChange;
  }, [onModuleAccessChange]);

  useEffect(() => {
    onViewSettingsChangeRef.current = onViewSettingsChange;
  }, [onViewSettingsChange]);

  useEffect(() => {
    const channelName = `settings-sync-${Math.random().toString(36).slice(2)}`;
    const channel = supabase
      .channel(channelName)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'module_access' }, () => {
        onModuleAccessChangeRef.current();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'view_settings' }, () => {
        onViewSettingsChangeRef.current();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);
}
