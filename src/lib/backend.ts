/**
 * Client du backend Django, avec la même interface que le client Supabase utilisé par les pages :
 *   backend.from('orders').select('*, order_items(*)').eq('pays_id', 'tg')   → /rest/v1 (PostgREST)
 *   backend.rpc('update_order_with_items', {...})                           → /rest/v1/rpc
 *   backend.auth.signInWithPassword / signOut / getSession / onAuthStateChange / updateUser…
 *   backend.functions.invoke('admin-create-user', { body })                  → /api/v1/auth/admin/…
 *   backend.storage.from('documents').upload / remove / createSignedUrl…     → /storage/v1
 *   backend.channel('x').on('postgres_changes', {table: 'orders'}, cb)       → /realtime/v1 (toutes les 3 s)
 *
 * Les requêtes de données sont construites par @supabase/postgrest-js (le moteur de
 * `supabase.from`), et Django répond au même format (apps/common/postgrest.py) : les pages
 * n'ont pas à être réécrites.
 *
 * Session : jetons JWT Django (accès 1 h, rafraîchissement 7 j) dans le localStorage,
 * rafraîchis automatiquement quand le serveur répond 401.
 */
import { PostgrestClient } from '@supabase/postgrest-js';
import type { Database } from '@/integrations/supabase/types';

const API_ORIGIN = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || window.location.origin;
const AUTH_URL = `${API_ORIGIN}/api/v1/auth`;
const STORAGE_KEY = 'mandis.session';

// ------------------------------------------------------------------ session

export interface BackendUser {
  id: string;
  email: string;
  role?: string;
  [key: string]: unknown;
}

export interface Session {
  access_token: string;
  refresh_token: string;
  user: BackendUser;
}

export type AuthEvent = 'INITIAL_SESSION' | 'SIGNED_IN' | 'SIGNED_OUT' | 'TOKEN_REFRESHED' | 'USER_UPDATED' | 'PASSWORD_RECOVERY';
type Listener = (event: AuthEvent, session: Session | null) => void;

function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

let session: Session | null = readSession();
const listeners = new Set<Listener>();

function setSession(next: Session | null, event: AuthEvent) {
  session = next;
  if (next) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  else localStorage.removeItem(STORAGE_KEY);
  listeners.forEach((listener) => listener(event, next));
}

// Lien de réinitialisation : /reset-password?uid=…&token=… (voir backend/apps/accounts/emails.py)
const recoveryParams = (() => {
  const params = new URLSearchParams(window.location.search);
  const uid = params.get('uid');
  const token = params.get('token');
  return uid && token ? { uid, token } : null;
})();

// ------------------------------------------------------------------ requêtes

interface AuthError {
  message: string;
  status?: number;
}

async function readJson(res: Response): Promise<any> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

/** Message lisible d'une réponse d'erreur Django (DRF ou nos vues). */
function errorMessage(body: any, fallback: string): string {
  if (!body) return fallback;
  if (typeof body === 'string') return body;
  if (body.error) return String(body.error);
  if (body.message) return String(body.message);
  if (body.detail) return String(body.detail);
  const first = Object.values(body)[0];
  if (Array.isArray(first)) return String(first[0]);
  if (first) return String(first);
  return fallback;
}

let refreshing: Promise<boolean> | null = null;

/** Rafraîchit le jeton d'accès (une seule requête à la fois, partagée). */
function refreshSession(): Promise<boolean> {
  if (!session?.refresh_token) return Promise.resolve(false);
  if (!refreshing) {
    const current = session;
    refreshing = fetch(`${AUTH_URL}/token/refresh/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh: current.refresh_token }),
    })
      .then(async (res) => {
        if (!res.ok) {
          setSession(null, 'SIGNED_OUT');
          return false;
        }
        const body = await res.json();
        setSession({ ...current, access_token: body.access, refresh_token: body.refresh ?? current.refresh_token }, 'TOKEN_REFRESHED');
        return true;
      })
      .catch(() => false)
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

/** fetch avec le jeton JWT, et un nouvel essai après rafraîchissement si le serveur répond 401. */
export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const send = () => {
    const headers = new Headers(init.headers);
    if (session?.access_token) headers.set('Authorization', `Bearer ${session.access_token}`);
    return fetch(input, { ...init, headers });
  };
  const res = await send();
  if (res.status === 401 && session && (await refreshSession())) return send();
  return res;
}

async function postJson(url: string, body: unknown, authenticated = false) {
  const init: RequestInit = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) };
  const res = authenticated ? await authFetch(url, init) : await fetch(url, init);
  const data = await readJson(res);
  return { res, data };
}

// ------------------------------------------------------------------ auth (interface de supabase.auth)

const auth = {
  async signInWithPassword({ email, password }: { email: string; password: string }) {
    const { res, data } = await postJson(`${AUTH_URL}/token/`, { email, password });
    if (!res.ok) {
      const error: AuthError = { message: res.status === 401 ? 'Invalid login credentials' : errorMessage(data, 'Connexion impossible'), status: res.status };
      return { data: { user: null, session: null }, error };
    }
    const next: Session = { access_token: data.access, refresh_token: data.refresh, user: data.user };
    setSession(next, 'SIGNED_IN');
    return { data: { user: next.user, session: next }, error: null };
  },

  async signUp({ email, password, options }: { email: string; password: string; options?: { data?: Record<string, unknown>; emailRedirectTo?: string } }) {
    const { res, data } = await postJson(`${AUTH_URL}/register/`, {
      email,
      password,
      first_name: options?.data?.first_name ?? '',
      last_name: options?.data?.last_name ?? '',
    });
    if (!res.ok) return { data: { user: null, session: null }, error: { message: errorMessage(data, 'Inscription impossible'), status: res.status } as AuthError };
    // Comme Supabase sans confirmation d'email : le compte est connecté tout de suite
    const login = await auth.signInWithPassword({ email, password });
    return { data: { user: login.data.user ?? data, session: login.data.session }, error: login.error };
  },

  async signOut() {
    const refresh = session?.refresh_token;
    if (refresh) await postJson(`${AUTH_URL}/logout/`, { refresh }, true).catch(() => undefined);
    setSession(null, 'SIGNED_OUT');
    return { error: null };
  },

  async getSession() {
    return { data: { session }, error: null };
  },

  async getUser() {
    return { data: { user: session?.user ?? null }, error: null };
  },

  onAuthStateChange(callback: Listener) {
    listeners.add(callback);
    // Supabase émet l'état initial à l'abonnement, puis PASSWORD_RECOVERY si on arrive d'un lien
    setTimeout(() => {
      if (!listeners.has(callback)) return;
      callback('INITIAL_SESSION', session);
      if (recoveryParams) callback('PASSWORD_RECOVERY', session);
    }, 0);
    return { data: { subscription: { unsubscribe: () => { listeners.delete(callback); } } } };
  },

  async resetPasswordForEmail(email: string, _options?: { redirectTo?: string }) {
    const { res, data } = await postJson(`${AUTH_URL}/password/reset/`, { email });
    return { data: {}, error: res.ok ? null : ({ message: errorMessage(data, 'Envoi impossible'), status: res.status } as AuthError) };
  },

  /** updateUser({ password }) : depuis un lien de réinitialisation, ou pour l'utilisateur connecté. */
  async updateUser(attributes: { password?: string; data?: Record<string, unknown> }) {
    if (!attributes.password) return { data: { user: session?.user ?? null }, error: { message: 'Seul le mot de passe peut être modifié ici.' } as AuthError };
    const { res, data } = recoveryParams
      ? await postJson(`${AUTH_URL}/password/reset/confirm/`, { ...recoveryParams, password: attributes.password })
      : await postJson(`${AUTH_URL}/me/password/`, { password: attributes.password }, true);
    if (!res.ok) return { data: { user: null }, error: { message: errorMessage(data, 'Modification impossible'), status: res.status } as AuthError };
    if (session) listeners.forEach((listener) => listener('USER_UPDATED', session));
    return { data: { user: session?.user ?? null }, error: null };
  },
};

// ------------------------------------------------------------------ fonctions (ex-edge functions)

const FUNCTIONS: Record<string, string> = {
  'admin-create-user': `${AUTH_URL}/admin/create-user/`,
  'admin-invite-user': `${AUTH_URL}/admin/invite-user/`,
  'admin-update-user': `${AUTH_URL}/admin/update-user/`,
  'scm-assistant': `${API_ORIGIN}/api/v1/assistant/`,
};

const functions = {
  async invoke(name: string, options: { body?: unknown } = {}) {
    const url = FUNCTIONS[name];
    if (!url) return { data: null, error: { message: `La fonction « ${name} » n'est pas encore disponible sur le serveur Django.` } };
    const { res, data } = await postJson(url, options.body, true);
    if (!res.ok) {
      return { data: null, error: { message: errorMessage(data, `Erreur ${res.status}`), context: new Response(JSON.stringify(data ?? {}), { status: res.status }) } };
    }
    return { data, error: null };
  },
};

// ------------------------------------------------------------------ fichiers (interface de supabase.storage)

const STORAGE_URL = `${API_ORIGIN}/storage/v1`;

function objectPath(path: string) {
  return path.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
}

async function storageResult<T>(res: Response, pick: (body: any) => T) {
  const body = await readJson(res);
  if (!res.ok) return { data: null, error: { message: errorMessage(body, `Erreur ${res.status}`), statusCode: String(res.status) } };
  return { data: pick(body), error: null };
}

const storage = {
  from(bucket: string) {
    return {
      async upload(path: string, file: Blob | File, options: { upsert?: boolean; contentType?: string; cacheControl?: string } = {}) {
        const form = new FormData();
        form.append('file', file, (file as File).name ?? path.split('/').pop() ?? 'fichier');
        const res = await authFetch(`${STORAGE_URL}/object/${bucket}/${objectPath(path)}`, {
          method: 'POST',
          body: form,
          headers: options.upsert ? { 'x-upsert': 'true' } : {},
        });
        return storageResult(res, (body) => ({ path: body?.path ?? path, fullPath: body?.Key ?? `${bucket}/${path}` }));
      },
      async remove(paths: string[]) {
        const res = await authFetch(`${STORAGE_URL}/object/${bucket}`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prefixes: paths }),
        });
        return storageResult(res, (body) => body as { name: string; bucket_id: string }[]);
      },
      async createSignedUrl(path: string, expiresIn: number) {
        const res = await authFetch(`${STORAGE_URL}/object/sign/${bucket}/${objectPath(path)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ expiresIn }),
        });
        return storageResult(res, (body) => ({ signedUrl: `${STORAGE_URL}${body.signedURL}` }));
      },
      getPublicUrl(path: string) {
        return { data: { publicUrl: `${STORAGE_URL}/object/public/${bucket}/${objectPath(path)}` } };
      },
    };
  },
};

// ------------------------------------------------------------------ temps réel
//
// Même interface que Supabase Realtime (`channel(...).on('postgres_changes', …).subscribe()`),
// mais par interrogation : un seul minuteur pour tous les canaux lit toutes les 3 s les
// changements publiés par Django (GET /realtime/v1/changes), déjà filtrés par les règles
// d'accès. Onglet masqué : pas d'interrogation, rattrapage au retour (curseur conservé).
// `broadcast` : accepté mais jamais reçu. Dans l'application, l'émetteur et les abonnés
// n'utilisaient pas le même nom de canal, donc Supabase ne le délivrait pas non plus ;
// les changements de paramètres arrivent par `postgres_changes`.

const REALTIME_URL = `${API_ORIGIN}/realtime/v1/changes`;
const POLL_MS = 3000;

type ChangeType = 'INSERT' | 'UPDATE' | 'DELETE';

export interface RealtimePostgresChangesPayload<T = Record<string, any>> {
  schema: string;
  table: string;
  commit_timestamp: string;
  eventType: ChangeType;
  new: T;
  old: Partial<T>;
  errors: null;
}

interface ChangesFilter {
  event: '*' | ChangeType;
  schema?: string;
  table?: string;
  filter?: string;
}

interface Binding {
  filter: ChangesFilter;
  callback: (payload: RealtimePostgresChangesPayload) => void;
}

/** Filtre Supabase `colonne=op.valeur` (eq, neq, lt, lte, gt, gte, in). */
function matchesFilter(row: Record<string, unknown>, filter?: string): boolean {
  if (!filter) return true;
  const match = /^([^=]+)=(eq|neq|lt|lte|gt|gte|in)\.(.*)$/.exec(filter);
  if (!match) return true;
  const [, column, op, raw] = match;
  const value = row[column];
  const text = value === null || value === undefined ? 'null' : String(value);
  switch (op) {
    case 'eq': return text === raw;
    case 'neq': return text !== raw;
    case 'in': return raw.replace(/^\(|\)$/g, '').split(',').map(v => v.trim().replace(/^"|"$/g, '')).includes(text);
    default: {
      const a = Number(value), b = Number(raw);
      const [x, y] = Number.isNaN(a) || Number.isNaN(b) ? [text, raw] : [a, b];
      return op === 'lt' ? x < y : op === 'lte' ? x <= y : op === 'gt' ? x > y : x >= y;
    }
  }
}

export class RealtimeChannel {
  private bindings: Binding[] = [];
  private joined = false;

  constructor(public topic: string) {}

  on(type: string, filter: Record<string, unknown>, callback: (payload: any) => void): RealtimeChannel {
    if (type === 'postgres_changes') this.bindings.push({ filter: filter as unknown as ChangesFilter, callback });
    return this;
  }

  subscribe(callback?: (status: 'SUBSCRIBED' | 'CLOSED' | 'CHANNEL_ERROR' | 'TIMED_OUT', err?: Error) => void): RealtimeChannel {
    if (!this.joined) {
      this.joined = true;
      poller.add(this);
    }
    callback?.('SUBSCRIBED');
    return this;
  }

  async send(_message: unknown): Promise<'ok' | 'timed out' | 'error'> {
    return 'ok';
  }

  async unsubscribe(): Promise<'ok'> {
    this.joined = false;
    poller.remove(this);
    return 'ok';
  }

  tables(): string[] {
    return this.bindings.map(b => b.filter.table).filter((t): t is string => !!t);
  }

  dispatch(payload: RealtimePostgresChangesPayload) {
    for (const { filter, callback } of this.bindings) {
      if (filter.table && filter.table !== payload.table) continue;
      if (filter.event !== '*' && filter.event !== payload.eventType) continue;
      const row = payload.eventType === 'DELETE' ? payload.old : payload.new;
      if (!matchesFilter(row as Record<string, unknown>, filter.filter)) continue;
      try {
        callback(payload);
      } catch (err) {
        console.error('[realtime]', err);
      }
    }
  }
}

const poller = {
  channels: new Set<RealtimeChannel>(),
  cursor: null as number | null,
  userId: null as string | null,
  timer: null as ReturnType<typeof setTimeout> | null,
  running: false,

  add(ch: RealtimeChannel) {
    this.channels.add(ch);
    if (!this.timer && !this.running) this.schedule(0);
  },

  remove(ch: RealtimeChannel) {
    this.channels.delete(ch);
    if (!this.channels.size && this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  },

  schedule(delay: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; void this.tick(); }, delay);
  },

  async tick() {
    if (!this.channels.size) return;
    const tables = [...new Set([...this.channels].flatMap(ch => ch.tables()))];
    if (!session || !tables.length || document.hidden) {
      this.schedule(POLL_MS);
      return;
    }
    if (this.userId !== session.user.id) {
      this.userId = session.user.id;
      this.cursor = null; // nouvel utilisateur : on repart de maintenant
    }
    this.running = true;
    let more = false;
    try {
      const params = new URLSearchParams({ tables: tables.join(',') });
      if (this.cursor !== null) params.set('since', String(this.cursor));
      const res = await authFetch(`${REALTIME_URL}?${params}`);
      if (res.ok) {
        const body = await res.json();
        const fresh = this.cursor !== null;
        this.cursor = body.cursor;
        more = body.more;
        if (fresh) {
          for (const ev of body.events) {
            const payload: RealtimePostgresChangesPayload = {
              schema: 'public', table: ev.table, commit_timestamp: ev.commit_timestamp,
              eventType: ev.eventType, new: ev.new, old: ev.old, errors: null,
            };
            for (const ch of [...this.channels]) ch.dispatch(payload);
          }
        }
      }
    } catch {
      // réseau indisponible : nouvel essai au prochain tour
    } finally {
      this.running = false;
    }
    if (this.channels.size) this.schedule(more ? 0 : POLL_MS);
  },
};

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && poller.channels.size && !poller.running) poller.schedule(0);
  });
}

function channel(name: string): RealtimeChannel {
  return new RealtimeChannel(name);
}

async function removeChannel(ch: RealtimeChannel): Promise<'ok'> {
  return ch.unsubscribe();
}

// ------------------------------------------------------------------ client

const rest = new PostgrestClient<Database>(`${API_ORIGIN}/rest/v1`, {
  fetch: (input, init) => authFetch(input, init),
});

export const backend = {
  from: rest.from.bind(rest) as typeof rest.from,
  rpc: rest.rpc.bind(rest) as typeof rest.rpc,
  auth,
  functions,
  storage,
  channel,
  removeChannel,
  removeAllChannels: async () => { await Promise.all([...poller.channels].map(ch => ch.unsubscribe())); return ['ok' as const]; },
};
