import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const ADMIN_USER_ID = "a975efe7-24a4-467d-97a7-d6d31c926b2e";
const ALLOWED_ORIGINS = new Set([
  "https://liveos-smart.github.io",
  "http://localhost:3000",
  "http://localhost:5173",
  "http://localhost:5500",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:5500",
]);
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function corsHeaders(origin: string | null) {
  const allowedOrigin = origin && ALLOWED_ORIGINS.has(origin)
    ? origin
    : "https://liveos-smart.github.io";
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
  };
}

function jsonResponse(status: number, body: Record<string, unknown>, headers: HeadersInit) {
  return new Response(JSON.stringify(body), { status, headers });
}

function readSecretMap(raw: string | undefined) {
  if (!raw) return "";
  try {
    const keys = JSON.parse(raw);
    if (typeof keys.default === "string") return keys.default;
    const first = Object.values(keys).find(value => typeof value === "string");
    return typeof first === "string" ? first : "";
  } catch {
    return "";
  }
}

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

function newBonusCode() {
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  const value = [...bytes].map(byte => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("");
  return "LIVEOS-" + value.slice(0, 5) + "-" + value.slice(5);
}

function serviceHeaders(serviceRoleKey: string, extra: Record<string, string> = {}) {
  return {
    apikey: serviceRoleKey,
    Authorization: "Bearer " + serviceRoleKey,
    "Content-Type": "application/json",
    ...extra,
  };
}

function validUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  const headers = corsHeaders(origin);

  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse(403, { error: "Diese Herkunft ist für LiveOS nicht freigegeben." }, headers);
  }
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return jsonResponse(405, { error: "Method not allowed." }, headers);

  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) {
    return jsonResponse(401, { error: "Bitte melde dich erneut bei LiveOS an." }, headers);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") || readSecretMap(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS"));
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || readSecretMap(Deno.env.get("SUPABASE_SECRET_KEYS"));
  if (!supabaseUrl || !publishableKey || !serviceRoleKey) {
    return jsonResponse(500, { error: "Die serverseitige Supabase-Konfiguration fehlt." }, headers);
  }

  let body: { action?: string; code?: string; targetUserId?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResponse(400, { error: "Ungültige Anfrage." }, headers);
  }

  const userResponse = await fetch(supabaseUrl + "/auth/v1/user", {
    headers: { apikey: publishableKey, Authorization: authorization },
  });
  if (!userResponse.ok) {
    return jsonResponse(401, { error: "Deine Anmeldung ist abgelaufen. Bitte melde dich erneut an." }, headers);
  }
  const user = await userResponse.json();
  const isAdmin = user.id === ADMIN_USER_ID;
  const action = String(body.action || "status");
  const tableUrl = new URL(supabaseUrl + "/rest/v1/liveos_ai_bonus_codes");

  if (action === "status") {
    const url = new URL(tableUrl);
    url.searchParams.set("select", "id");
    url.searchParams.set("redeemed_by", "eq." + user.id);
    url.searchParams.set("redeemed_at", "not.is.null");
    url.searchParams.set("revoked_at", "is.null");
    url.searchParams.set("limit", "1");
    const response = await fetch(url, { headers: serviceHeaders(serviceRoleKey) });
    if (!response.ok) return jsonResponse(503, { error: "Der Bonusstatus konnte gerade nicht geladen werden." }, headers);
    const rows = await response.json();
    return jsonResponse(200, {
      hasBonus: Array.isArray(rows) && rows.length > 0,
      isAdmin,
    }, headers);
  }

  if (action === "redeem") {
    const rawCode = String(body.code || "").trim().toUpperCase();
    const normalizedCode = rawCode.replace(/\s+/g, "");
    if (!/^LIVEOS-[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/.test(normalizedCode)) {
      return jsonResponse(400, { error: "Dieser Bonus-Code ist ungültig oder abgelaufen." }, headers);
    }

    const activeUrl = new URL(tableUrl);
    activeUrl.searchParams.set("select", "id");
    activeUrl.searchParams.set("redeemed_by", "eq." + user.id);
    activeUrl.searchParams.set("redeemed_at", "not.is.null");
    activeUrl.searchParams.set("revoked_at", "is.null");
    activeUrl.searchParams.set("limit", "1");
    const activeResponse = await fetch(activeUrl, { headers: serviceHeaders(serviceRoleKey) });
    if (!activeResponse.ok) return jsonResponse(503, { error: "Dein Bonusstatus konnte gerade nicht geprüft werden." }, headers);
    const activeRows = await activeResponse.json();
    if (Array.isArray(activeRows) && activeRows.length > 0) {
      return jsonResponse(200, { success: true, alreadyActive: true, hasBonus: true }, headers);
    }

    const codeHash = await sha256(normalizedCode);
    const redeemUrl = new URL(tableUrl);
    redeemUrl.searchParams.set("code_hash", "eq." + codeHash);
    redeemUrl.searchParams.set("redeemed_at", "is.null");
    redeemUrl.searchParams.set("revoked_at", "is.null");
    redeemUrl.searchParams.set("expires_at", "gt." + new Date().toISOString());
    const displayName = String(user.user_metadata?.display_name || user.user_metadata?.full_name || "").trim().slice(0, 80);
    const redeemedEmail = String(user.email || "").trim().slice(0, 254);
    const response = await fetch(redeemUrl, {
      method: "PATCH",
      headers: serviceHeaders(serviceRoleKey, { Prefer: "return=representation" }),
      body: JSON.stringify({
        redeemed_by: user.id,
        redeemed_at: new Date().toISOString(),
        redeemed_email: redeemedEmail || null,
        redeemed_name: displayName || null,
      }),
    });
    if (!response.ok) return jsonResponse(503, { error: "Der Bonus-Code konnte gerade nicht geprüft werden." }, headers);
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.length === 0) {
      return jsonResponse(400, { error: "Dieser Bonus-Code ist ungültig, abgelaufen oder wurde bereits eingelöst." }, headers);
    }
    return jsonResponse(200, { success: true, hasBonus: true, alreadyActive: false }, headers);
  }

  if (!isAdmin) {
    return jsonResponse(403, { error: "Diese Serverfunktion ist nur für den LiveOS-Administrator verfügbar." }, headers);
  }

  if (action === "admin-generate") {
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = newBonusCode();
      const codeHash = await sha256(code);
      const expiresAt = new Date(Date.now() + 30_000).toISOString();
      const response = await fetch(tableUrl, {
        method: "POST",
        headers: serviceHeaders(serviceRoleKey, { Prefer: "return=minimal" }),
        body: JSON.stringify({
          code_hash: codeHash,
          expires_at: expiresAt,
          created_by: user.id,
        }),
      });
      if (response.ok) {
        return jsonResponse(200, { code, expiresAt }, headers);
      }
      if (response.status !== 409) {
        console.error("LiveOS bonus code creation failed:", response.status, (await response.text()).slice(0, 300));
        return jsonResponse(503, { error: "Ein Bonus-Code konnte gerade nicht erstellt werden." }, headers);
      }
    }
    return jsonResponse(503, { error: "Bitte erstelle den Code noch einmal." }, headers);
  }

  if (action === "admin-list") {
    const url = new URL(tableUrl);
    url.searchParams.set("select", "id,redeemed_by,redeemed_email,redeemed_name,redeemed_at");
    url.searchParams.set("redeemed_at", "not.is.null");
    url.searchParams.set("revoked_at", "is.null");
    url.searchParams.set("order", "redeemed_at.desc");
    url.searchParams.set("limit", "200");
    const response = await fetch(url, { headers: serviceHeaders(serviceRoleKey) });
    if (!response.ok) return jsonResponse(503, { error: "Die aktiven Bonuszugänge konnten nicht geladen werden." }, headers);
    const rows = await response.json();
    return jsonResponse(200, {
      users: Array.isArray(rows) ? rows.map((row: any) => ({
        id: row.id,
        userId: row.redeemed_by,
        email: row.redeemed_email || "",
        name: row.redeemed_name || "",
        redeemedAt: row.redeemed_at,
      })) : [],
    }, headers);
  }

  if (action === "admin-revoke") {
    const targetUserId = String(body.targetUserId || "");
    if (!validUuid(targetUserId)) return jsonResponse(400, { error: "Der ausgewählte Nutzer ist ungültig." }, headers);
    const url = new URL(tableUrl);
    url.searchParams.set("redeemed_by", "eq." + targetUserId);
    url.searchParams.set("redeemed_at", "not.is.null");
    url.searchParams.set("revoked_at", "is.null");
    const response = await fetch(url, {
      method: "PATCH",
      headers: serviceHeaders(serviceRoleKey, { Prefer: "return=representation" }),
      body: JSON.stringify({ revoked_at: new Date().toISOString(), revoked_by: user.id }),
    });
    if (!response.ok) return jsonResponse(503, { error: "Der Bonuszugang konnte nicht entzogen werden." }, headers);
    const rows = await response.json();
    return jsonResponse(200, { revoked: Array.isArray(rows) ? rows.length : 0 }, headers);
  }

  return jsonResponse(400, { error: "Unbekannte Aktion." }, headers);
});
