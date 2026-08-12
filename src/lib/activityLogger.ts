import { supabase } from '@/integrations/supabase/client';

export interface LogActivityParams {
  module: 'orders' | 'order_items' | 'stock' | 'products' | 'payments' | 'documents' | 'deliveries' | 'auth';
  action: 'create' | 'update' | 'delete' | 'validate' | 'cancel' | 'status_change';
  entity_id?: string | null;
  entity_label?: string | null;
  pays_id?: string | null;
  details?: Record<string, any>;
  user?: {
    id: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    role?: string;
    paysId?: string;
  } | null;
}

/**
 * Helper d'enregistrement automatique dans l'historique d'activité (activity_logs).
 */
export async function logActivity(params: LogActivityParams) {
  try {
    const userName = params.user
      ? [params.user.firstName, params.user.lastName].filter(Boolean).join(' ') || params.user.email || 'Utilisateur'
      : 'Système';

    const payload = {
      user_id: params.user?.id || null,
      user_name: userName,
      user_role: params.user?.role || null,
      module: params.module,
      action: params.action,
      entity_id: params.entity_id ? String(params.entity_id) : null,
      entity_label: params.entity_label || null,
      pays_id: params.pays_id || params.user?.paysId || null,
      details: params.details || {},
    };

    // Tenter l'insertion directe dans activity_logs
    const { error } = await supabase.from('activity_logs').insert(payload as any);

    if (error) {
      // Si RLS bloque l'insert direct, tenter l'appel de fonction RPC log_activity
      const rpcRes = await supabase.rpc('log_activity' as any, {
        p_module: params.module,
        p_action: params.action,
        p_user_name: userName,
        p_user_role: params.user?.role || null,
        p_entity_id: params.entity_id ? String(params.entity_id) : null,
        p_entity_label: params.entity_label || null,
        p_details: params.details || {},
      });
      if (rpcRes.error) {
        console.warn('Trace activity log:', error.message);
      }
    }
  } catch (err) {
    console.warn('Erreur lors du suivi de l\'activité:', err);
  }
}
