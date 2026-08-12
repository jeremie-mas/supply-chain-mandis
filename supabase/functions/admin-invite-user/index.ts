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

    // Vérifier le rôle via user_roles directement (plus robuste)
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

    const { email, firstName, lastName, role, paysId } = await req.json();
    if (!email) throw new Error("L'email est requis");

    const { data: inviteData, error: inviteError } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
      data: { first_name: firstName, last_name: lastName },
    });
    if (inviteError) throw new Error(`Invitation: ${inviteError.message}`);

    const userId = inviteData.user.id;

    // Attendre le trigger de création de profil
    await new Promise(resolve => setTimeout(resolve, 500));

    // Upsert profil
    const { error: profileErr } = await supabaseAdmin.from("profiles").upsert({
      user_id: userId,
      first_name: firstName || "",
      last_name: lastName || "",
      email: email,
      pays_id: paysId || null,
      is_active: true,
    }, { onConflict: "user_id" });
    if (profileErr) throw new Error(`Profil: ${profileErr.message}`);

    // Upsert rôle
    const { error: roleUpdateErr } = await supabaseAdmin.from("user_roles").upsert({
      user_id: userId,
      role: role || "client_direct",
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
