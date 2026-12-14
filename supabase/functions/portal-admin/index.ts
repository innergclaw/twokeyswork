// Two Keys portal: one-time setup links (invites and password resets).
// Actions:
//   create_invite (admins only): makes a 7-day link for a client or teammate.
//   redeem (anyone holding a valid link): creates the account if needed, joins
//     the project, and returns a short-lived sign-in token so the person can set
//     their own password. Admins never see or choose anyone's password.
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE = "https://twokeyswork.com/portal/";
const ALLOWED = new Set([
  "https://twokeyswork.com",
  "https://www.twokeyswork.com",
  "https://innergclaw.github.io",
  "http://127.0.0.1:8765",
]);

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

function cors(req: Request) {
  const origin = req.headers.get("origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ALLOWED.has(origin) ? origin : "https://twokeyswork.com",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function reply(req: Request, status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(req), "Content-Type": "application/json" },
  });
}

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

async function callerIsAdmin(req: Request) {
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt) return null;
  const { data, error } = await admin.auth.getUser(jwt);
  if (error || !data.user) return null;
  const { data: prof } = await admin.from("profiles").select("id, role").eq("id", data.user.id).maybeSingle();
  return prof?.role === "admin" ? prof.id as string : null;
}

async function createInvite(req: Request, body: Record<string, unknown>) {
  const adminId = await callerIsAdmin(req);
  if (!adminId) return reply(req, 403, { error: "Only Two Keys admins can create links." });

  const email = String(body.email ?? "").trim().toLowerCase();
  const fullName = String(body.full_name ?? "").trim().slice(0, 120) || null;
  const role = body.role === "admin" ? "admin" : "client";
  const projectId = body.project_id ? String(body.project_id) : null;
  if (!EMAIL.test(email) || email.length > 254) return reply(req, 400, { error: "Enter a valid email address." });
  if (role === "client" && !projectId) return reply(req, 400, { error: "Choose the client's project." });

  if (projectId) {
    const { data: proj } = await admin.from("projects").select("id").eq("id", projectId).maybeSingle();
    if (!proj) return reply(req, 404, { error: "Project not found." });
  }

  const token = randomToken();
  const { error } = await admin.from("portal_invites").insert({
    token_hash: await sha256(token),
    email,
    full_name: fullName,
    role,
    project_id: projectId,
    created_by: adminId,
  });
  if (error) return reply(req, 500, { error: "Could not create the link. Try again." });

  const { data: existing } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
  return reply(req, 200, { link: `${SITE}?invite=${token}`, expires_in_days: 7, existing_account: !!existing });
}

async function redeem(req: Request, body: Record<string, unknown>) {
  const token = String(body.token ?? "");
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return reply(req, 400, { error: "This link isn't valid." });

  const { data: inv } = await admin.from("portal_invites").select("*")
    .eq("token_hash", await sha256(token)).is("used_at", null).gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (!inv) {
    return reply(req, 410, { error: "This link has expired or was already used. Ask Two Keys for a new one." });
  }

  // Claim the invite first so a link can only ever be used once.
  const { data: claimed } = await admin.from("portal_invites").update({ used_at: new Date().toISOString() })
    .eq("id", inv.id).is("used_at", null).select("id").maybeSingle();
  if (!claimed) return reply(req, 410, { error: "This link was already used. Ask Two Keys for a new one." });

  let { data: prof } = await admin.from("profiles").select("id, role").eq("email", inv.email).maybeSingle();
  if (!prof) {
    const { data: created, error } = await admin.auth.admin.createUser({
      email: inv.email,
      email_confirm: true,
      user_metadata: inv.full_name ? { full_name: inv.full_name } : {},
    });
    if (error || !created.user) {
      await admin.from("portal_invites").update({ used_at: null }).eq("id", inv.id);
      return reply(req, 500, { error: "Could not set up the account. Try the link again." });
    }
    prof = { id: created.user.id, role: "client" };
  }

  const updates: Record<string, unknown> = { must_set_password: true };
  if (inv.role === "admin") updates.role = "admin";
  if (inv.full_name) updates.full_name = inv.full_name;
  await admin.from("profiles").update(updates).eq("id", prof.id);
  if (inv.project_id) {
    await admin.from("project_members").upsert({ project_id: inv.project_id, user_id: prof.id });
  }
  await admin.from("portal_invites").update({ user_id: prof.id }).eq("id", inv.id);

  const { data: link, error: linkErr } = await admin.auth.admin.generateLink({ type: "recovery", email: inv.email });
  if (linkErr || !link.properties?.hashed_token) {
    await admin.from("portal_invites").update({ used_at: null }).eq("id", inv.id);
    return reply(req, 500, { error: "Could not sign you in. Try the link again." });
  }
  return reply(req, 200, { token_hash: link.properties.hashed_token, email: inv.email });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return reply(req, 405, { error: "Method not allowed" });
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return reply(req, 400, { error: "Bad request" });
  }
  try {
    if (body.action === "create_invite") return await createInvite(req, body);
    if (body.action === "redeem") return await redeem(req, body);
    return reply(req, 400, { error: "Unknown action" });
  } catch (_e) {
    return reply(req, 500, { error: "Something went wrong. Try again." });
  }
});
