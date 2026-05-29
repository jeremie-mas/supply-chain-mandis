// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const mandis_API_KEY = Deno.env.get("mandis_API_KEY")!;

type Ctx = { userId: string; role: string; paysId: string | null };

function canSeeAllCountries(role: string) {
  return ["manager_general", "directeur_operations", "comptable"].includes(role);
}

function applyCountryFilter(q: any, ctx: Ctx, requestedPays?: string | null) {
  if (canSeeAllCountries(ctx.role)) {
    if (requestedPays) q = q.eq("pays_id", requestedPays);
  } else if (ctx.paysId) {
    q = q.eq("pays_id", ctx.paysId);
  }
  return q;
}

const tools = [
  {
    type: "function",
    function: {
      name: "query_orders",
      description: "Liste les commandes filtrées par statut, statut de paiement, pays, ou client. Retourne au max 20 commandes.",
      parameters: {
        type: "object",
        properties: {
          status: { type: "string", enum: ["en_attente", "validee", "annulee"], description: "Statut de la commande" },
          payment_status: { type: "string", enum: ["en_attente", "paye", "partiel"], description: "Statut du paiement" },
          pays_id: { type: "string", description: "Code pays: ci, sn, ml, bf, tg, bj" },
          client: { type: "string", description: "Filtre partiel par nom de client" },
          limit: { type: "number", description: "Nombre max (défaut 20, max 50)" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "query_low_stock",
      description: "Liste les produits dont le stock est en dessous du seuil minimum.",
      parameters: {
        type: "object",
        properties: { pays_id: { type: "string" } },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "query_top_products",
      description: "Top produits les plus vendus (par quantité) sur les N derniers jours.",
      parameters: {
        type: "object",
        properties: {
          days: { type: "number", description: "Période en jours (défaut 30)" },
          pays_id: { type: "string" },
          limit: { type: "number", description: "Top N (défaut 5)" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_kpis",
      description: "Retourne les KPIs globaux: nb commandes, CA, paiements en attente, stock bas.",
      parameters: {
        type: "object",
        properties: {
          days: { type: "number", description: "Période (défaut 30)" },
          pays_id: { type: "string" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "query_pending_payments",
      description: "Commandes validées avec paiement en attente.",
      parameters: {
        type: "object",
        properties: { pays_id: { type: "string" } },
      },
    },
  },
];

async function executeTool(name: string, args: any, ctx: Ctx, db: any) {
  const requestedPays = args?.pays_id ?? null;

  if (name === "query_orders") {
    let q = db.from("orders").select("order_number, client, client_type, status, payment_status, total, pays_id, delivery_date, created_at")
      .order("created_at", { ascending: false })
      .limit(Math.min(args?.limit ?? 20, 50));
    if (args?.status) q = q.eq("status", args.status);
    if (args?.payment_status) q = q.eq("payment_status", args.payment_status);
    if (args?.client) q = q.ilike("client", `%${args.client}%`);
    q = applyCountryFilter(q, ctx, requestedPays);
    const { data, error } = await q;
    if (error) return { error: error.message };
    return { count: data?.length ?? 0, orders: data };
  }

  if (name === "query_low_stock") {
    let q = db.from("stock").select("product_id, quantite, seuil_min, entrepot, pays_id, products(name, reference, unite)");
    q = applyCountryFilter(q, ctx, requestedPays);
    const { data, error } = await q;
    if (error) return { error: error.message };
    const low = (data ?? []).filter((s: any) => s.quantite <= s.seuil_min);
    return { count: low.length, items: low };
  }

  if (name === "query_top_products") {
    const days = args?.days ?? 30;
    const since = new Date(Date.now() - days * 86400000).toISOString();
    let oq = db.from("orders").select("id, pays_id").eq("status", "validee").gte("created_at", since);
    oq = applyCountryFilter(oq, ctx, requestedPays);
    const { data: orders } = await oq;
    const ids = (orders ?? []).map((o: any) => o.id);
    if (!ids.length) return { items: [] };
    const { data: items } = await db.from("order_items").select("product_name, quantity, unit_price").in("order_id", ids);
    const map = new Map<string, { quantity: number; revenue: number }>();
    for (const it of items ?? []) {
      const cur = map.get(it.product_name) ?? { quantity: 0, revenue: 0 };
      cur.quantity += it.quantity;
      cur.revenue += it.quantity * it.unit_price;
      map.set(it.product_name, cur);
    }
    const top = [...map.entries()]
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, args?.limit ?? 5);
    return { period_days: days, items: top };
  }

  if (name === "get_kpis") {
    const days = args?.days ?? 30;
    const since = new Date(Date.now() - days * 86400000).toISOString();
    let oq = db.from("orders").select("status, payment_status, total, pays_id").gte("created_at", since);
    oq = applyCountryFilter(oq, ctx, requestedPays);
    const { data: orders } = await oq;
    const validated = (orders ?? []).filter((o: any) => o.status === "validee");
    const revenue = validated.reduce((s: number, o: any) => s + (o.total ?? 0), 0);
    const pendingPay = (orders ?? []).filter((o: any) => o.status === "validee" && o.payment_status !== "paye");
    let sq = db.from("stock").select("quantite, seuil_min, pays_id");
    sq = applyCountryFilter(sq, ctx, requestedPays);
    const { data: stocks } = await sq;
    const low = (stocks ?? []).filter((s: any) => s.quantite <= s.seuil_min).length;
    return {
      period_days: days,
      total_orders: orders?.length ?? 0,
      validated_orders: validated.length,
      revenue_fcfa: revenue,
      pending_payments_count: pendingPay.length,
      pending_payments_amount: pendingPay.reduce((s: number, o: any) => s + (o.total ?? 0), 0),
      low_stock_items: low,
    };
  }

  if (name === "query_pending_payments") {
    let q = db.from("orders").select("order_number, client, total, pays_id, delivery_date, payment_status")
      .eq("status", "validee").neq("payment_status", "paye").order("created_at", { ascending: false }).limit(50);
    q = applyCountryFilter(q, ctx, requestedPays);
    const { data, error } = await q;
    if (error) return { error: error.message };
    return { count: data?.length ?? 0, orders: data };
  }

  return { error: `Unknown tool ${name}` };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return new Response(JSON.stringify({ error: "Non authentifié" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const userClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } },
    });
    const { data: { user }, error: uErr } = await userClient.auth.getUser();
    if (uErr || !user) return new Response(JSON.stringify({ error: "Non authentifié" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const db = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data: roleRow } = await db.from("user_roles").select("role").eq("user_id", user.id).limit(1).maybeSingle();
    const { data: profile } = await db.from("profiles").select("pays_id, first_name, last_name").eq("user_id", user.id).maybeSingle();
    const ctx: Ctx = { userId: user.id, role: roleRow?.role ?? "client_direct", paysId: profile?.pays_id ?? null };

    const allowedRoles = ["manager_general", "directeur_operations", "responsable_operations_pays", "responsable_ventes", "comptable", "responsable_logistique"];
    if (!allowedRoles.includes(ctx.role)) {
      return new Response(JSON.stringify({ error: "Accès refusé à l'assistant" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const body = await req.json();
    const userMessages = Array.isArray(body?.messages) ? body.messages : [];

    const scope = canSeeAllCountries(ctx.role) ? "tous les pays" : `uniquement le pays ${ctx.paysId ?? "(non défini)"}`;
    const systemPrompt = `Tu es l'assistant SCM Pro, intégré à un outil de Supply Chain multi-pays (Afrique de l'Ouest, devise F CFA).
L'utilisateur "${profile?.first_name ?? ""} ${profile?.last_name ?? ""}" a le rôle "${ctx.role}" et accède à ${scope}.
Tu dois UNIQUEMENT répondre via les outils fournis (query_orders, query_low_stock, query_top_products, get_kpis, query_pending_payments). Ne jamais inventer de données.
Si l'utilisateur demande des données hors de son périmètre (autre pays alors qu'il n'est pas admin), explique poliment la restriction.
Réponds en français, de façon concise et structurée (listes, tableaux markdown si pertinent). Montants en F CFA avec séparateurs de milliers.`;

    const messages: any[] = [{ role: "system", content: systemPrompt }, ...userMessages];

    // Tool-calling loop (max 4 iterations)
    for (let i = 0; i < 4; i++) {
      const resp = await fetch("https://ai.gateway.mandis.dev/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${mandis_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: "google/gemini-2.5-flash", messages, tools, tool_choice: "auto" }),
      });
      if (!resp.ok) {
        if (resp.status === 429) return new Response(JSON.stringify({ error: "Trop de requêtes, réessayez dans un instant." }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        if (resp.status === 402) return new Response(JSON.stringify({ error: "Crédits IA épuisés. Ajoutez des fonds dans Settings > Workspace > Usage." }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        const t = await resp.text();
        console.error("AI gateway error", resp.status, t);
        return new Response(JSON.stringify({ error: "Erreur IA" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const data = await resp.json();
      const msg = data?.choices?.[0]?.message;
      if (!msg) return new Response(JSON.stringify({ error: "Réponse IA vide" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });

      const toolCalls = msg.tool_calls;
      if (!toolCalls || toolCalls.length === 0) {
        return new Response(JSON.stringify({ reply: msg.content ?? "" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      messages.push(msg);
      for (const tc of toolCalls) {
        let parsed: any = {};
        try { parsed = JSON.parse(tc.function?.arguments ?? "{}"); } catch { /* ignore */ }
        const result = await executeTool(tc.function.name, parsed, ctx, db);
        messages.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify(result) });
      }
    }

    return new Response(JSON.stringify({ reply: "Je n'ai pas pu finaliser la réponse, reformulez svp." }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("scm-assistant error", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Erreur" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});