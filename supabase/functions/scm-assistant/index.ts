// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
const GEMINI_MODEL = "gemini-2.0-flash";

type Ctx = { userId: string; role: string; paysId: string | null };

function canSeeAllCountries(role: string) {
  return ["administrateur", "manager_general", "directeur_operations", "comptable"].includes(role);
}

function applyCountryFilter(q: any, ctx: Ctx, requestedPays?: string | null) {
  if (canSeeAllCountries(ctx.role)) {
    if (requestedPays) q = q.eq("pays_id", requestedPays);
  } else if (ctx.paysId) {
    q = q.eq("pays_id", ctx.paysId);
  }
  return q;
}

// Déclarations des outils au format Gemini (types en MAJUSCULES)
const functionDeclarations = [
  {
    name: "query_orders",
    description: "Liste les commandes filtrées par statut, statut de paiement, pays ou client.",
    parameters: {
      type: "OBJECT",
      properties: {
        status: { type: "STRING", description: "Statut : en_attente | validee | annulee" },
        payment_status: { type: "STRING", description: "Paiement : en_attente | paye | partiel" },
        pays_id: { type: "STRING", description: "Code pays : ci, sn, ml, bf, tg, bj" },
        client: { type: "STRING", description: "Filtre partiel sur le nom du client" },
        limit: { type: "NUMBER", description: "Nombre max de résultats (défaut 20, max 50)" },
      },
    },
  },
  {
    name: "query_low_stock",
    description: "Liste les produits dont le stock est en dessous du seuil minimum d'alerte.",
    parameters: {
      type: "OBJECT",
      properties: {
        pays_id: { type: "STRING", description: "Code pays (optionnel)" },
      },
    },
  },
  {
    name: "query_top_products",
    description: "Top produits les plus vendus (par quantité commandée) sur une période donnée.",
    parameters: {
      type: "OBJECT",
      properties: {
        days: { type: "NUMBER", description: "Nombre de jours à analyser (défaut 30)" },
        pays_id: { type: "STRING" },
        limit: { type: "NUMBER", description: "Top N résultats (défaut 5)" },
      },
    },
  },
  {
    name: "get_kpis",
    description: "Retourne les KPIs globaux : commandes, chiffre d'affaires, paiements en attente, alertes stock.",
    parameters: {
      type: "OBJECT",
      properties: {
        days: { type: "NUMBER", description: "Période en jours (défaut 30)" },
        pays_id: { type: "STRING" },
      },
    },
  },
  {
    name: "query_pending_payments",
    description: "Commandes validées dont le paiement est encore en attente.",
    parameters: {
      type: "OBJECT",
      properties: {
        pays_id: { type: "STRING" },
      },
    },
  },
];

async function executeTool(name: string, args: any, ctx: Ctx, db: any): Promise<any> {
  const requestedPays = args?.pays_id ?? null;

  if (name === "query_orders") {
    let q = db
      .from("orders")
      .select("order_number, client, client_type, status, payment_status, total, pays_id, created_at")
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
    let q = db
      .from("stock")
      .select("quantite, seuil_min, entrepot, pays_id, products(name, reference, unite)");
    q = applyCountryFilter(q, ctx, requestedPays);
    const { data, error } = await q;
    if (error) return { error: error.message };
    const low = (data ?? []).filter((s: any) => s.quantite <= s.seuil_min);
    return { count: low.length, items: low };
  }

  if (name === "query_top_products") {
    const days = args?.days ?? 30;
    const since = new Date(Date.now() - days * 86400000).toISOString();
    let oq = db.from("orders").select("id").eq("status", "validee").gte("created_at", since);
    oq = applyCountryFilter(oq, ctx, requestedPays);
    const { data: orders } = await oq;
    const ids = (orders ?? []).map((o: any) => o.id);
    if (!ids.length) return { items: [], period_days: days };
    const { data: items } = await db
      .from("order_items").select("product_name, quantity, unit_price").in("order_id", ids);
    const map = new Map<string, { quantity: number; revenue: number }>();
    for (const it of items ?? []) {
      const cur = map.get(it.product_name) ?? { quantity: 0, revenue: 0 };
      cur.quantity += it.quantity;
      cur.revenue += it.quantity * it.unit_price;
      map.set(it.product_name, cur);
    }
    const top = [...map.entries()]
      .map(([n, v]) => ({ name: n, ...v }))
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
    const pendingPay = validated.filter((o: any) => o.payment_status !== "paye");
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
    let q = db
      .from("orders")
      .select("order_number, client, total, pays_id, payment_status")
      .eq("status", "validee").neq("payment_status", "paye")
      .order("created_at", { ascending: false }).limit(50);
    q = applyCountryFilter(q, ctx, requestedPays);
    const { data, error } = await q;
    if (error) return { error: error.message };
    return { count: data?.length ?? 0, orders: data };
  }

  return { error: `Outil inconnu : ${name}` };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { status: 200, headers: corsHeaders });

  try {
    // ── Auth ──────────────────────────────────────────────────────────────
    const auth = req.headers.get("Authorization");
    if (!auth) {
      return new Response(JSON.stringify({ error: "Non authentifié" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } },
    });
    const { data: { user }, error: uErr } = await userClient.auth.getUser();
    if (uErr || !user) {
      return new Response(JSON.stringify({ error: "Non authentifié" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── Rôle & profil ─────────────────────────────────────────────────────
    const db = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data: roleRow } = await db
      .from("user_roles").select("role").eq("user_id", user.id).limit(1).maybeSingle();
    const { data: profile } = await db
      .from("profiles").select("pays_id, first_name, last_name").eq("user_id", user.id).maybeSingle();
    const ctx: Ctx = {
      userId: user.id,
      role: roleRow?.role ?? "client_direct",
      paysId: profile?.pays_id ?? null,
    };

    const allowedRoles = [
      "administrateur", "manager_general", "directeur_operations",
      "responsable_operations_pays", "responsable_ventes",
      "comptable", "responsable_logistique", "responsable_regional",
    ];
    if (!allowedRoles.includes(ctx.role)) {
      return new Response(JSON.stringify({ error: "Accès refusé à l'assistant" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── Clé API ───────────────────────────────────────────────────────────
    if (!GEMINI_API_KEY) {
      return new Response(
        JSON.stringify({ error: "Clé Gemini non configurée. Ajoutez le secret GEMINI_API_KEY dans Supabase > Project Settings > Edge Functions > Secrets." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ── Messages ──────────────────────────────────────────────────────────
    const body = await req.json();
    const userMessages: any[] = Array.isArray(body?.messages) ? body.messages : [];

    const scope = canSeeAllCountries(ctx.role)
      ? "tous les pays"
      : `uniquement le pays ${ctx.paysId ?? "(non défini)"}`;

    const systemInstruction = `Tu es l'assistant SCM Pro, intégré à un outil de gestion de chaîne d'approvisionnement multi-pays (Afrique de l'Ouest, devise F CFA).
L'utilisateur "${profile?.first_name ?? ""} ${profile?.last_name ?? ""}" a le rôle "${ctx.role}" et a accès à ${scope}.
RÈGLES :
- Utilise TOUJOURS les outils disponibles pour obtenir des données réelles. Ne jamais inventer de chiffres.
- Si l'utilisateur demande des données hors de son périmètre pays, explique-lui poliment la restriction.
- Réponds en français, de façon concise et structurée (listes, tableaux markdown si pertinent).
- Affiche les montants en F CFA avec séparateurs de milliers (ex : 1 500 000 F CFA).
- Si le résultat est vide, dis-le clairement.`;

    // Convertit l'historique au format Gemini : user/model (pas user/assistant)
    const contents: any[] = userMessages
      .filter((m: any) => m.role === "user" || m.role === "assistant")
      .map((m: any) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: String(m.content) }],
      }));

    // ── Helpers ───────────────────────────────────────────────────────────
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;

    const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

    // Appel Gemini avec retry automatique sur 429 (3 tentatives, backoff 3s / 6s)
    const callGemini = async (requestBody: any): Promise<{ ok: boolean; status: number; data?: any; errText?: string }> => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const resp = await fetch(apiUrl, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(requestBody),
        });
        if (resp.status === 429) {
          if (attempt < 2) {
            console.warn(`Gemini 429 — retry ${attempt + 1} dans ${(attempt + 1) * 3}s`);
            await sleep((attempt + 1) * 3000);
            continue;
          }
          return { ok: false, status: 429, errText: "rate_limit" };
        }
        if (!resp.ok) {
          const errText = await resp.text();
          return { ok: false, status: resp.status, errText };
        }
        const data = await resp.json();
        return { ok: true, status: 200, data };
      }
      return { ok: false, status: 429, errText: "rate_limit" };
    };

    // ── Boucle outil (max 5 tours) ─────────────────────────────────────────
    for (let i = 0; i < 5; i++) {
      const { ok, status, data, errText } = await callGemini({
        system_instruction: { parts: [{ text: systemInstruction }] },
        contents,
        tools: [{ function_declarations: functionDeclarations }],
        generationConfig: { maxOutputTokens: 2048, temperature: 0.2 },
      });

      if (!ok) {
        console.error("Gemini API error", status, errText);
        if (status === 429) {
          return new Response(JSON.stringify({ error: "Le service IA est temporairement surchargé. Patientez quelques secondes et réessayez." }), {
            status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        if (status === 400 || status === 403) {
          return new Response(JSON.stringify({ error: "Clé API Gemini invalide. Vérifiez le secret GEMINI_API_KEY." }), {
            status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify({ error: `Erreur Gemini (${status})` }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const candidate = data!.candidates?.[0];
      if (!candidate) {
        return new Response(JSON.stringify({ reply: "Réponse vide de l'IA, reformulez svp." }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const parts: any[] = candidate.content?.parts ?? [];
      const functionCalls = parts.filter((p: any) => p.functionCall);
      const textParts = parts.filter((p: any) => p.text);

      // Si appels d'outils
      if (functionCalls.length > 0) {
        // Ajoute la réponse du modèle à l'historique
        contents.push({ role: "model", parts });

        // Exécute les outils
        const responseParts: any[] = [];
        for (const fc of functionCalls) {
          const result = await executeTool(fc.functionCall.name, fc.functionCall.args ?? {}, ctx, db);
          responseParts.push({
            functionResponse: {
              name: fc.functionCall.name,
              response: { result },
            },
          });
        }
        contents.push({ role: "user", parts: responseParts });
        continue;
      }

      // Réponse texte finale
      if (textParts.length > 0) {
        const reply = textParts.map((p: any) => p.text).join("\n");
        return new Response(JSON.stringify({ reply }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      break;
    }

    return new Response(
      JSON.stringify({ reply: "Je n'ai pas pu finaliser la réponse. Pouvez-vous reformuler votre question ?" }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (e) {
    console.error("scm-assistant error", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Erreur interne" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
