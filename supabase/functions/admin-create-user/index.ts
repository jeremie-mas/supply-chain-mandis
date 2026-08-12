// @ts-ignore: unresolved remote module in this environment
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

declare const Deno: any;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function jwtSub(token: string): string | null {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const pad = "=".repeat((4 - b64.length % 4) % 4);
    const payload = JSON.parse(atob(b64 + pad));
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Non authentifié" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const callerId = jwtSub(authHeader.slice(7));
    if (!callerId) {
      return new Response(JSON.stringify({ error: "Token invalide" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Vérifier le rôle de l'appelant via user_roles (plus fiable que RPC)
    const { data: callerRoleRow, error: roleErr } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", callerId)
      .single();

    if (roleErr || !callerRoleRow) throw new Error("Impossible de vérifier vos permissions");

    const ALLOWED_CALLER_ROLES = [
      "manager_general", "administrateur", "directeur_operations",
      "manager_pays", "superviseur_regional",
    ];
    if (!ALLOWED_CALLER_ROLES.includes(callerRoleRow.role)) {
      return new Response(JSON.stringify({ error: "Accès refusé — rôle insuffisant" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { email, password, firstName, lastName, role, paysId } = await req.json();
    if (!email || !password) throw new Error("Email et mot de passe requis");
    if (!role) throw new Error("Le rôle est requis");

    // Création du compte Auth
    const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        first_name: firstName || "",
        last_name: lastName || "",
      },
    });
    if (createError) throw new Error(`Création compte: ${createError.message}`);

    const userId = newUser.user.id;

    // Attendre un court délai pour laisser le trigger de création de profil s'exécuter
    await new Promise(resolve => setTimeout(resolve, 500));

    // Upsert le profil (crée ou met à jour, évite l'échec si le trigger n'a pas encore tourné)
    const { error: profileErr } = await supabaseAdmin.from("profiles").upsert({
      user_id: userId,
      first_name: firstName || "",
      last_name: lastName || "",
      email: email,
      pays_id: paysId || null,
      is_active: true,
    }, { onConflict: "user_id" });
    if (profileErr) throw new Error(`Profil: ${profileErr.message}`);

    // Upsert le rôle
    const { error: roleUpdateErr } = await supabaseAdmin.from("user_roles").upsert({
      user_id: userId,
      role: role,
    }, { onConflict: "user_id" });
    if (roleUpdateErr) throw new Error(`Rôle: ${roleUpdateErr.message}`);

    return new Response(JSON.stringify({ success: true, userId }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
