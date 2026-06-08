import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/** Extracts the `sub` (user_id) from a JWT payload without signature verification. */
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

    const { data: callerRole, error: roleErr } = await supabaseAdmin.rpc("get_user_role", { _user_id: callerId });
    if (roleErr) throw new Error(`Vérification rôle: ${roleErr.message}`);
    if (callerRole !== "manager_general" && callerRole !== "administrateur" && callerRole !== "directeur_operations") {
      return new Response(JSON.stringify({ error: "Accès refusé" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { userId, firstName, lastName, role, paysId, isActive } = await req.json();
    if (!userId) throw new Error("userId requis");

    const { error: profileErr } = await supabaseAdmin.from("profiles").update({
      first_name: firstName,
      last_name: lastName,
      pays_id: paysId || null,
      is_active: isActive,
    }).eq("user_id", userId);
    if (profileErr) throw new Error(`Profil: ${profileErr.message}`);

    if (role) {
      const { error: roleUpdateErr } = await supabaseAdmin.from("user_roles").update({ role }).eq("user_id", userId);
      if (roleUpdateErr) throw new Error(`Rôle: ${roleUpdateErr.message}`);
    }

    if (typeof isActive === "boolean") {
      const { error: banErr } = await supabaseAdmin.auth.admin.updateUserById(userId, {
        ban_duration: isActive ? "none" : "876600h",
      });
      if (banErr) throw new Error(`Auth ban: ${banErr.message}`);
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
