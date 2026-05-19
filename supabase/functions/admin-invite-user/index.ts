import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Verify caller is manager_general
    const authHeader = req.headers.get("Authorization")!;
    const token = authHeader.replace("Bearer ", "");
    const { data: { user: caller } } = await supabaseAdmin.auth.getUser(token);
    if (!caller) throw new Error("Non authentifié");

    const { data: callerRole } = await supabaseAdmin.rpc("get_user_role", { _user_id: caller.id });
    if (callerRole !== "manager_general") {
      return new Response(JSON.stringify({ error: "Accès refusé" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { email, firstName, lastName, role, paysId } = await req.json();
    if (!email) throw new Error("L'email est requis");

    const siteUrl = Deno.env.get("SITE_URL") ?? "";

    // Generate invite link via Admin API (creates the user, no email sent by Supabase)
    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: "invite",
      email,
      options: { redirectTo: `${siteUrl}/reset-password` },
    });
    if (linkError) throw linkError;

    const userId = linkData.user.id;
    const inviteLink = linkData.properties.action_link;

    // Update profile
    await supabaseAdmin.from("profiles").update({
      first_name: firstName || "",
      last_name: lastName || "",
      pays_id: paysId || null,
    }).eq("user_id", userId);

    // Update role
    await supabaseAdmin.from("user_roles").update({ role }).eq("user_id", userId);

    // Send invite email via Gmail
    const gmailUser = Deno.env.get("GMAIL_USER")!;
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      auth: { user: gmailUser, pass: Deno.env.get("GMAIL_APP_PASSWORD")! },
    });

    const displayName = firstName ? firstName : email;

    await transporter.sendMail({
      from: `"SCM Pro" <${gmailUser}>`,
      to: email,
      subject: "Vous êtes invité à rejoindre SCM Pro",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 8px 8px 0 0;">
            <h1 style="color: white; margin: 0; font-size: 28px;">SCM Pro</h1>
            <p style="color: rgba(255,255,255,0.85); margin: 8px 0 0;">Gestion de la chaîne d'approvisionnement</p>
          </div>
          <div style="background: #ffffff; padding: 40px; border: 1px solid #e0e0e0; border-top: none; border-radius: 0 0 8px 8px;">
            <h2 style="color: #333; margin-top: 0;">Bonjour ${displayName},</h2>
            <p style="color: #666; line-height: 1.6;">
              Vous avez été invité à rejoindre <strong>SCM Pro</strong>, la plateforme de gestion de la chaîne d'approvisionnement.
              Cliquez sur le bouton ci-dessous pour créer votre mot de passe et accéder à votre espace.
            </p>
            <div style="text-align: center; margin: 32px 0;">
              <a href="${inviteLink}" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-size: 16px; font-weight: bold; display: inline-block;">
                Accepter l'invitation
              </a>
            </div>
            <p style="color: #999; font-size: 14px; line-height: 1.6;">
              Ce lien est valable pendant <strong>24 heures</strong>. Si vous ne souhaitez pas rejoindre SCM Pro, ignorez cet email.
            </p>
            <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;">
            <p style="color: #bbb; font-size: 12px; text-align: center; margin: 0;">
              SCM Pro — Solution de gestion de la chaîne d'approvisionnement
            </p>
          </div>
        </div>
      `,
    });

    return new Response(JSON.stringify({ success: true, userId }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
