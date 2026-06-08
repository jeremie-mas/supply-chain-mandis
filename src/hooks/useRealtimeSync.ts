import { useEffect, useId, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';

/**
 * Subscribe to realtime changes on module_access and view_settings.
 * When the admin updates settings, all connected users get refreshed data.
 */
export function useRealtimeSettings(onModuleAccessChange: () => void, onViewSettingsChange: () => void) {
  // Keep latest callbacks in refs so the effect can run once without
  // re-subscribing every render when inline callbacks change identity.
  const onModuleAccessRef = useRef(onModuleAccessChange);
  const onViewSettingsRef = useRef(onViewSettingsChange);
  onModuleAccessRef.current = onModuleAccessChange;
  onViewSettingsRef.current = onViewSettingsChange;

  // Unique per hook instance so multiple consumers (and StrictMode remounts)
  // never collide on a single, already-subscribed channel.
  const channelId = useId();

  useEffect(() => {
    const channel = supabase
      .channel(`settings-sync:${channelId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'module_access' }, () => {
        onModuleAccessRef.current();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'view_settings' }, () => {
        onViewSettingsRef.current();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [channelId]);
}
