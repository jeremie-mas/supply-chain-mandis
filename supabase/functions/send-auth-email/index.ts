import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// ─── Email templates ────────────────────────────────────────────────────────

const brandedWrap = (content: string) => `
<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
  <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 8px 8px 0 0;">
    <h1 style="color: white; margin: 0; font-size: 28px;">SCM Pro</h1>
    <p style="color: rgba(255,255,255,0.85); margin: 8px 0 0;">Gestion de la chaîne d'approvisionnement</p>
  </div>
  <div style="background: #ffffff; padding: 40px; border: 1px solid #e0e0e0; border-top: none; border-radius: 0 0 8px 8px;">
    ${content}
    <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;">
    <p style="color: #bbb; font-size: 12px; text-align: center; margin: 0;">
      SCM Pro — Solution de gestion de la chaîne d'approvisionnement
    </p>
  </div>
</div>`;

const ctaButton = (label: string, href: string) => `
<div style="text-align: center; margin: 32px 0;">
  <a href="${href}" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 14px 36px; text-decoration: none; border-radius: 6px; font-size: 16px; font-weight: bold; display: inline-block;">
    ${label}
  </a>
</div>`;

const expiryNote = (duration: string, extra = "") => `
<p style="color: #999; font-size: 14px; line-height: 1.6;">
  Ce lien est valable pendant <strong>${duration}</strong>.${extra ? " " + extra : ""}
</p>`;

interface Template { subject: string; html: string }

function getTemplate(
  type: string,
  link: string,
  params: { newEmail?: string; firstName?: string } = {},
): Template {
  switch (type) {
    case "recovery":
      return {
        subject: "Réinitialisation de votre mot de passe - SCM Pro",
        html: brandedWrap(`
          <h2 style="color:#333;margin-top:0;">Réinitialisation de votre mot de passe</h2>
          <p style="color:#666;line-height:1.6;">
            Vous avez demandé la réinitialisation de votre mot de passe.
            Cliquez sur le bouton ci-dessous pour en choisir un nouveau.
          </p>
          ${ctaButton("Réinitialiser mon mot de passe", link)}
          ${expiryNote("1 heure", "Si vous n'avez pas fait cette demande, ignorez cet email.")}
        `),
      };

    case "signup":
      return {
        subject: "Confirmez votre adresse email - SCM Pro",
        html: brandedWrap(`
          <h2 style="color:#333;margin-top:0;">Bienvenue sur SCM Pro !</h2>
          <p style="color:#666;line-height:1.6;">
            Merci de vous être inscrit. Confirmez votre adresse email pour activer votre compte.
          </p>
          ${ctaButton("Confirmer mon adresse email", link)}
          ${expiryNote("24 heures", "Si vous n'avez pas créé de compte, ignorez cet email.")}
        `),
      };

    case "magiclink":
      return {
        subject: "Votre lien de connexion - SCM Pro",
        html: brandedWrap(`
          <h2 style="color:#333;margin-top:0;">Votre lien de connexion</h2>
          <p style="color:#666;line-height:1.6;">
            Cliquez sur le bouton ci-dessous pour vous connecter sans mot de passe.
          </p>
          ${ctaButton("Me connecter", link)}
          ${expiryNote("1 heure", "Ce lien ne peut être utilisé qu'une seule fois. Si vous n'avez pas fait cette demande, ignorez cet email.")}
        `),
      };

    case "invite":
      return {
        subject: "Vous êtes invité à rejoindre SCM Pro",
        html: brandedWrap(`
          <h2 style="color:#333;margin-top:0;">
            ${params.firstName ? `Bonjour ${params.firstName},` : "Bienvenue !"}
          </h2>
          <p style="color:#666;line-height:1.6;">
            Vous avez été invité à rejoindre <strong>SCM Pro</strong>, la plateforme de gestion de la chaîne d'approvisionnement.
            Cliquez sur le bouton ci-dessous pour créer votre mot de passe et accéder à votre espace.
          </p>
          ${ctaButton("Accepter l'invitation", link)}
          ${expiryNote("24 heures", "Si vous ne souhaitez pas rejoindre SCM Pro, ignorez cet email.")}
        `),
      };

    case "email_change_current":
      return {
        subject: "Confirmez votre changement d'email - SCM Pro",
        html: brandedWrap(`
          <h2 style="color:#333;margin-top:0;">Confirmation depuis votre adresse actuelle</h2>
          <p style="color:#666;line-height:1.6;">
            Vous avez demandé le changement de votre adresse email
            ${params.newEmail ? `vers <strong>${params.newEmail}</strong>` : ""}.
            Confirmez depuis votre adresse actuelle en cliquant ci-dessous.
          </p>
          ${ctaButton("Confirmer le changement", link)}
          ${expiryNote("1 heure", "Si vous n'avez pas fait cette demande, ignorez cet email — votre adresse restera inchangée.")}
        `),
      };

    case "email_change_new":
      return {
        subject: "Vérifiez votre nouvelle adresse email - SCM Pro",
        html: brandedWrap(`
          <h2 style="color:#333;margin-top:0;">Vérification de votre nouvelle adresse</h2>
          <p style="color:#666;line-height:1.6;">
            Cette adresse email a été désignée comme nouvelle adresse de connexion pour SCM Pro.
            Cliquez ci-dessous pour la vérifier et finaliser le changement.
          </p>
          ${ctaButton("Vérifier ma nouvelle adresse", link)}
          ${expiryNote("1 heure", "Si vous n'avez pas fait cette demande, contactez immédiatement votre administrateur.")}
        `),
      };

    default:
      return {
        subject: "Action requise - SCM Pro",
        html: brandedWrap(`
          <h2 style="color:#333;margin-top:0;">Action requise</h2>
          ${ctaButton("Continuer", link)}
        `),
      };
  }
}

// ─── Redirect URLs par type ──────────────────────────────────────────────────

const defaultRedirect: Record<string, string> = {
  recovery: "/reset-password",
  signup: "/dashboard",
  magiclink: "/dashboard",
  invite: "/reset-password",
  email_change_current: "/dashboard/profile",
  email_change_new: "/dashboard/profile",
};

// ─── Handler ─────────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const {
      type,
      email,
      redirectTo,
      newEmail,
      firstName,
    }: {
      type: string;
      email: string;
      redirectTo?: string;
      newEmail?: string;
      firstName?: string;
    } = await req.json();

    const supported = ["recovery", "signup", "magiclink", "invite", "email_change_current", "email_change_new"];

    if (!email || !type) {
      return new Response(JSON.stringify({ error: "email et type sont requis" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!supported.includes(type)) {
      return new Response(
        JSON.stringify({ error: `Type invalide. Supportés : ${supported.join(", ")}` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const siteUrl = Deno.env.get("SITE_URL") ?? "";
    const finalRedirect = redirectTo ?? siteUrl + (defaultRedirect[type] ?? "/");

    // Build generateLink params
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const linkParams: any = {
      type,
      email,
      options: { redirectTo: finalRedirect },
    };
    if (newEmail) linkParams.options.newEmail = newEmail;

    const { data, error: linkError } = await supabaseAdmin.auth.admin.generateLink(linkParams);
    if (linkError) console.error("generateLink:", linkError.message);

    if (data?.properties?.action_link) {
      const gmailUser = Deno.env.get("GMAIL_USER")!;
      const transporter = nodemailer.createTransport({
        host: "smtp.gmail.com",
        port: 587,
        secure: false,
        auth: { user: gmailUser, pass: Deno.env.get("GMAIL_APP_PASSWORD")! },
      });

      const { subject, html } = getTemplate(type, data.properties.action_link, {
        newEmail,
        firstName,
      });

      await transporter.sendMail({
        from: `"SCM Pro" <${gmailUser}>`,
        to: email,
        subject,
        html,
      });
    }

    // Always success — prevents email enumeration
    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("send-auth-email:", error.message);
    return new Response(JSON.stringify({ error: "Une erreur est survenue" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
