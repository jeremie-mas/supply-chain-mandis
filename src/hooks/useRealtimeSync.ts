import { useEffect, useRef } from 'react';
import { backend } from '@/lib/backend';

export interface SettingsSyncPayload {
  type?: 'module' | 'column' | 'all';
  role?: string;
  moduleKey?: string;
  columnKey?: string;
  value?: boolean;
  timestamp?: number;
}

// Shared broadcast channel instance
let broadcastChannel: ReturnType<typeof backend.channel> | null = null;

function getBroadcastChannel() {
  if (!broadcastChannel) {
    broadcastChannel = backend.channel('settings-broadcast-channel');
    broadcastChannel.subscribe();
  }
  return broadcastChannel;
}

/**
 * Broadcast an instant settings change to all connected tabs and clients.
 */
export async function broadcastSettingsChange(payload: SettingsSyncPayload = { type: 'all' }) {
  // 1. Local event for current window (0ms instant sync)
  window.dispatchEvent(new CustomEvent('mandis_settings_sync', { detail: payload }));

  // 2. Realtime broadcast for all other clients/browsers
  try {
    const channel = getBroadcastChannel();
    await channel.send({
      type: 'broadcast',
      event: 'settings_updated',
      payload: { ...payload, timestamp: Date.now() },
    });
  } catch (err) {
    console.warn('[RealtimeSync] Broadcast failed:', err);
  }
}

/**
 * Subscribe to realtime changes on module_access and view_settings.
 * Listens to:
 * - Local window events (0ms within the same window)
 * - Realtime broadcasts (accepted by the backend client but never delivered)
 * - Row changes on module_access and view_settings (backend polling, every 3 s)
 */
export function useRealtimeSettings(onModuleAccessChange: () => void, onViewSettingsChange: () => void) {
  const onModuleAccessRef = useRef(onModuleAccessChange);
  const onViewSettingsRef = useRef(onViewSettingsChange);
  onModuleAccessRef.current = onModuleAccessChange;
  onViewSettingsRef.current = onViewSettingsChange;

  useEffect(() => {
    // 1. Local in-tab / in-window event
    const handleLocalEvent = (e: Event) => {
      const detail = (e as CustomEvent<SettingsSyncPayload>).detail;
      if (!detail || detail.type === 'module' || detail.type === 'all') {
        onModuleAccessRef.current();
      }
      if (!detail || detail.type === 'column' || detail.type === 'all') {
        onViewSettingsRef.current();
      }
    };
    window.addEventListener('mandis_settings_sync', handleLocalEvent);

    // 2. Realtime listener: unique channel name without colons
    const uniqueChannelName = `settings-sync-${Math.random().toString(36).slice(2, 9)}`;
    const channel = backend
      .channel(uniqueChannelName)
      .on('broadcast', { event: 'settings_updated' }, ({ payload }) => {
        const detail = payload as SettingsSyncPayload;
        if (!detail || detail.type === 'module' || detail.type === 'all') {
          onModuleAccessRef.current();
        }
        if (!detail || detail.type === 'column' || detail.type === 'all') {
          onViewSettingsRef.current();
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'module_access' }, () => {
        onModuleAccessRef.current();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'view_settings' }, () => {
        onViewSettingsRef.current();
      })
      .subscribe();

    return () => {
      window.removeEventListener('mandis_settings_sync', handleLocalEvent);
      backend.removeChannel(channel);
    };
  }, []);
}

