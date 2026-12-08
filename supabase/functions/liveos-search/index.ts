import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const ALLOWED_ORIGINS = new Set([
  "https://liveos-smart.github.io",
  "http://localhost:3000",
  "http://localhost:5173",
  "http://localhost:5500",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:5500",
]);

const ADMIN_USER_ID = "a975efe7-24a4-467d-97a7-d6d31c926b2e";
const MAX_FEED_BYTES = 1_500_000;
const REQUEST_TIMEOUT_MS = 12_000;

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

function respond(status: number, payload: Record<string, unknown>, headers: HeadersInit) {
  return new Response(JSON.stringify(payload), { status, headers });
}

function decodeXml(value: string) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/(?:p|div|li|br|h[1-6])\s*>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n) => {
      const code = Number(n);
      return Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, n) => {
      const code = Number.parseInt(n, 16);
      return Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
    })
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function readTag(block: string, names: string[]) {
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp("<" + escaped + "\\b[^>]*>([\\s\\S]*?)<\\/" + escaped + "\\s*>", "i");
    const match = block.match(pattern);
    if (match?.[1]) return decodeXml(match[1]);
  }
  return "";
}

function readLink(block: string, feedUrl: string) {
  const hrefMatch = block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?\s*>/i);
  const textLink = readTag(block, ["link"]);
  const raw = hrefMatch?.[1] || textLink;
  if (!raw) return "";
  try {
    const url = new URL(raw, feedUrl);
    if (url.protocol !== "https:" || url.username || url.password) return "";
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_.+|fbclid|gclid|mc_cid|mc_eid)$/i.test(key)) url.searchParams.delete(key);
    }
    return url.toString();
  } catch {
    return "";
  }
}

function parseFeed(xml: string, source: any) {
  const blocks = [...xml.matchAll(/<(item|entry)\b[^>]*>[\s\S]*?<\/\1\s*>/gi)]
    .slice(0, Math.min(Number(source.max_items) || 25, 50));
  const output: any[] = [];
  const seen = new Set<string>();

  for (const found of blocks) {
    const block = found[0];
    const title = readTag(block, ["title"]).slice(0, 300);
    const url = readLink(block, String(source.feed_url));
    if (!title || !url || seen.has(url)) continue;

    const summary = readTag(block, ["description", "summary", "content:encoded", "content"]).slice(0, 5000);
    const rawDate = readTag(block, ["pubDate", "published", "updated", "dc:date", "date"]);
    const parsedDate = rawDate ? new Date(rawDate) : null;
    const publishedAt = parsedDate && Number.isFinite(parsedDate.getTime())
      ? parsedDate.toISOString()
      : null;
    const author = readTag(block, ["dc:creator", "author", "name"]).slice(0, 160);

    seen.add(url);
    output.push({
      source_id: source.id,
      title,
      canonical_url: url,
      summary,
      author: author || null,
      published_at: publishedAt,
      language: String(source.language || "de").slice(0, 8),
      category: String(source.category || "general").slice(0, 40),
      fetched_at: new Date().toISOString(),
    });
  }
  return output;
}

async function supabaseRequest(url: string, key: string, method = "GET", body?: unknown, prefer?: string) {
  const headers: Record<string, string> = {
    apikey: key,
    Authorization: "Bearer " + key,
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (prefer) headers["Prefer"] = prefer;
  return await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function syncFeeds(supabaseUrl: string, serviceRoleKey: string) {
  const sourcesResponse = await supabaseRequest(
    supabaseUrl + "/rest/v1/liveos_search_sources?select=id,name,feed_url,site_url,language,category,max_items&enabled=eq.true&order=trust_score.desc",
    serviceRoleKey,
  );
  if (!sourcesResponse.ok) throw new Error("Die LiveOS-Quellenliste konnte nicht geladen werden.");
  const sources = await sourcesResponse.json();
  if (!Array.isArray(sources)) throw new Error("Die LiveOS-Quellenliste ist ungültig.");

  const results = await Promise.all(sources.map(async (source: any) => {
    const startedAt = new Date().toISOString();
    try {
      const response = await fetch(String(source.feed_url), {
        method: "GET",
        headers: {
          "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5",
          "User-Agent": "LiveOS-Search/1.0 (+https://liveos-smart.github.io/LiveOS/)",
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error("Feed antwortete mit HTTP " + response.status + ".");
      const declaredLength = Number(response.headers.get("content-length") || 0);
      if (declaredLength > MAX_FEED_BYTES) throw new Error("Feed überschreitet das Größenlimit.");
      const xml = await response.text();
      if (new TextEncoder().encode(xml).byteLength > MAX_FEED_BYTES) {
        throw new Error("Feed überschreitet das Größenlimit.");
      }
      if (!/<(?:rss|feed|rdf:RDF)\b/i.test(xml)) throw new Error("Die Antwort sieht nicht wie ein RSS-/Atom-Feed aus.");

      const items = parseFeed(xml, source);
      let stored = 0;
      for (let offset = 0; offset < items.length; offset += 25) {
        const batch = items.slice(offset, offset + 25);
        if (!batch.length) continue;
        const upsert = await supabaseRequest(
          supabaseUrl + "/rest/v1/liveos_search_documents?on_conflict=canonical_url",
          serviceRoleKey,
          "POST",
          batch,
          "resolution=merge-duplicates,return=minimal",
        );
        if (!upsert.ok) {
          const detail = await upsert.text().catch(() => "");
          throw new Error("Index konnte nicht aktualisiert werden (" + upsert.status + "): " + detail.slice(0, 180));
        }
        stored += batch.length;
      }

      await supabaseRequest(
        supabaseUrl + "/rest/v1/liveos_search_sources?id=eq." + encodeURIComponent(source.id),
        serviceRoleKey,
        "PATCH",
        { last_checked_at: startedAt, last_success_at: new Date().toISOString(), last_error: null, updated_at: new Date().toISOString() },
        "return=minimal",
      );
      return { source: source.name, fetched: items.length, stored, ok: true };
    } catch (error) {
      const message = String((error as Error)?.message || "Unbekannter Feed-Fehler").slice(0, 500);
      await supabaseRequest(
        supabaseUrl + "/rest/v1/liveos_search_sources?id=eq." + encodeURIComponent(source.id),
        serviceRoleKey,
        "PATCH",
        { last_checked_at: startedAt, last_error: message, updated_at: new Date().toISOString() },
        "return=minimal",
      ).catch(() => null);
      return { source: source.name, fetched: 0, stored: 0, ok: false, error: message };
    }
  }));

  const totalStored = results.reduce((sum: number, item: any) => sum + item.stored, 0);
  return {
    sources: results,
    totalSources: results.length,
    successfulSources: results.filter((item: any) => item.ok).length,
    totalIndexed: totalStored,
  };
}


function extractBackupResults(payload: any, requestedLanguage: string | null, requestedCategory: string | null, maxResults: number) {
  const results = payload?.results || {};
  const news = Array.isArray(results.news) ? results.news : [];
  const web = Array.isArray(results.web) ? results.web : [];
  const output: any[] = [];
  const seen = new Set<string>();

  for (const item of [...news, ...web]) {
    if (output.length >= maxResults) break;
    if (typeof item?.url !== "string") continue;
    try {
      const url = new URL(item.url);
      if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || seen.has(url.href)) continue;
      seen.add(url.href);
      const highlights = Array.isArray(item?.contents?.highlights) ? item.contents.highlights : [];
      const snippets = Array.isArray(item?.snippets) ? item.snippets : [];
      const excerpt = (highlights.length ? highlights : snippets)
        .filter((entry: unknown) => typeof entry === "string")
        .slice(0, 3)
        .map((entry: string) => entry.trim())
        .filter(Boolean)
        .join("\\n\\n");
      output.push({
        title: String(item.title || url.hostname).trim().slice(0, 180),
        url: url.href,
        summary: String(excerpt || item.description || "Kein Textauszug verfügbar.").trim().slice(0, 2600),
        source: url.hostname.replace(/^www\\./i, ""),
        publishedAt: typeof item.page_age === "string" ? item.page_age : null,
        language: requestedLanguage || "de",
        category: requestedCategory || "general",
      });
    } catch {
      // Ignore malformed, unsafe or duplicate provider URLs.
    }
  }
  return output;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  const headers = corsHeaders(origin);

  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return respond(403, { error: "Diese Herkunft ist für LiveOS nicht freigegeben." }, headers);
  }
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return respond(405, { error: "Method not allowed." }, headers);

  const authorization = req.headers.get("Authorization") || "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") || readSecretMap(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS"));
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || readSecretMap(Deno.env.get("SUPABASE_SECRET_KEYS"));
  if (!supabaseUrl || !publishableKey || !serviceRoleKey) {
    return respond(500, { error: "Die serverseitige Supabase-Konfiguration fehlt." }, headers);
  }

  let user: any = null;
  if (authorization.startsWith("Bearer ")) {
    const authResponse = await fetch(supabaseUrl + "/auth/v1/user", {
      headers: { apikey: publishableKey, Authorization: authorization },
    });
    if (!authResponse.ok) {
      return respond(401, { error: "Deine Anmeldung ist abgelaufen. Bitte melde dich erneut an." }, headers);
    }
    user = await authResponse.json();
  }

  let body: any;
  try { body = await req.json(); }
  catch { return respond(400, { error: "Ungültige Anfrage." }, headers); }

  const action = String(body.action || "search");
  if (action === "sync") {
    let cronAuthorized = false;
    if (!user && req.headers.get("x-liveos-cron")) {
      const providedToken = req.headers.get("x-liveos-cron") || "";
      const configResponse = await supabaseRequest(
        supabaseUrl + "/rest/v1/liveos_search_sync_config?id=eq.cron&select=token_hash,enabled",
        serviceRoleKey,
      );
      if (!configResponse.ok) return respond(503, { error: "Die geplante Synchronisierung konnte nicht autorisiert werden." }, headers);
      const configRows = await configResponse.json();
      const expectedHash = Array.isArray(configRows) && configRows[0]?.enabled === true
        ? String(configRows[0].token_hash || "")
        : "";
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(providedToken));
      const actualHash = Array.from(new Uint8Array(digest)).map(value => value.toString(16).padStart(2, "0")).join("");
      if (expectedHash.length === 64 && actualHash.length === expectedHash.length) {
        let difference = 0;
        for (let i = 0; i < expectedHash.length; i++) difference |= expectedHash.charCodeAt(i) ^ actualHash.charCodeAt(i);
        cronAuthorized = difference === 0;
      }
    }
    if (!cronAuthorized && user?.id !== ADMIN_USER_ID) {
      return respond(403, { error: "Keine Berechtigung für die Quellen-Synchronisierung." }, headers);
    }
    try {
      const result = await syncFeeds(supabaseUrl, serviceRoleKey);
      return respond(200, { ok: true, ...result }, headers);
    } catch (error) {
      return respond(502, { error: String((error as Error)?.message || "Die Synchronisierung ist fehlgeschlagen.") }, headers);
    }
  }

  if (action !== "search") return respond(400, { error: "Unbekannte Aktion." }, headers);
  if (!user) return respond(401, { error: "Bitte melde dich zuerst bei LiveOS an." }, headers);
  const query = typeof body.query === "string" ? body.query.trim().replace(/[\\u0000-\\u001f]/g, " ").slice(0, 200) : "";
  if (query.length < 2) return respond(400, { error: "Bitte gib mindestens zwei Zeichen für die Suche ein." }, headers);

  const limit = Math.max(1, Math.min(Number.isFinite(Number(body.limit)) ? Number(body.limit) : 8, 15));
  const language = typeof body.language === "string" && /^[a-z]{2,8}$/i.test(body.language) ? body.language.toLowerCase() : null;
  const category = typeof body.category === "string" && /^[a-z0-9_-]{2,40}$/i.test(body.category) ? body.category.toLowerCase() : null;
  const freshness = ["day", "week", "month", "year"].includes(String(body.freshness || "")) ? String(body.freshness) : null;

  let localResults: any[] = [];
  let localSearchUnavailable = "";
  try {
    const searchResponse = await supabaseRequest(
      supabaseUrl + "/rest/v1/rpc/search_liveos_documents",
      serviceRoleKey,
      "POST",
      { p_query: query, p_limit: limit, p_language: language, p_category: category },
    );
    if (!searchResponse.ok) {
      const detail = await searchResponse.text().catch(() => "");
      console.error("LiveOS primary search failed:", searchResponse.status, detail.slice(0, 300));
      localSearchUnavailable = "liveos_search_error";
    } else {
      const payload = await searchResponse.json();
      localResults = Array.isArray(payload) ? payload : [];
    }
  } catch (error) {
    console.error("LiveOS primary search request failed:", String((error as Error)?.message || "Unknown error").slice(0, 300));
    localSearchUnavailable = "liveos_search_error";
  }

  if (freshness) {
    const ageMs = freshness === "day" ? 24 * 60 * 60 * 1000
      : freshness === "week" ? 7 * 24 * 60 * 60 * 1000
      : freshness === "month" ? 31 * 24 * 60 * 60 * 1000
      : 366 * 24 * 60 * 60 * 1000;
    const cutoff = Date.now() - ageMs;
    localResults = localResults.filter((item: any) => {
      const published = Date.parse(String(item.published_at || ""));
      return Number.isFinite(published) && published >= cutoff;
    });
  }

  if (localResults.length > 0) {
    return respond(200, {
      ok: true,
      query,
      provider: "liveos",
      fallbackUsed: false,
      resultCount: localResults.length,
      results: localResults.map((item: any) => ({
        title: item.title,
        url: item.url,
        summary: item.summary,
        source: item.source_name,
        publishedAt: item.published_at,
        language: item.language,
        category: item.category,
      })),
    }, headers);
  }

  // Local-first KI darf bei einem leeren LiveOS-Index niemals einen kostenpflichtigen Drittanbieter aufrufen.
  if (body.localOnly === true) {
    return respond(200, {
      ok: true,
      query,
      provider: "none",
      fallbackUsed: false,
      fallbackStatus: localSearchUnavailable || "local_index_empty",
      resultCount: 0,
      results: [],
    }, headers);
  }

  // The curated LiveOS index returned no hits. Only now may You.com be called.
  const ydcApiKey = Deno.env.get("YDC_API_KEY") || "";
  if (!ydcApiKey) {
    return respond(200, {
      ok: true, query, provider: "none", fallbackUsed: false,
      fallbackStatus: "missing_key", resultCount: 0, results: [],
    }, headers);
  }

  try {
    const rateLimitResponse = await fetch(supabaseUrl + "/rest/v1/rpc/consume_liveos_provider_rate_limit", {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        Authorization: "Bearer " + serviceRoleKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        p_provider: "you_web_search",
        p_limit: 10,
        p_window_ms: 1000,
        p_daily_limit: 100,
      }),
    });

    if (!rateLimitResponse.ok) {
      throw new Error("Die You.com-Nutzungsgrenze konnte nicht geprüft werden.");
    }
    const allowed = await rateLimitResponse.json().catch(() => false);
    if (allowed !== true) {
      return respond(200, {
        ok: true, query, provider: "none", fallbackUsed: false,
        fallbackStatus: "liveos_rate_limit", resultCount: 0, results: [],
      }, headers);
    }

    const backupResponse = await fetch("https://ydc-index.io/v1/search", {
      method: "POST",
      headers: {
        "X-API-Key": ydcApiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query,
        count: limit,
        country: "DE",
        language: (language || "de").toUpperCase(),
        ...(freshness ? { freshness } : {}),
        extraction: { extraction_mode: "highlights" },
      }),
    });

    if (!backupResponse.ok) {
      const providerError = await backupResponse.text().catch(() => "");
      console.warn("LiveOS You.com backup failed:", backupResponse.status, providerError.slice(0, 300));
      const status = backupResponse.status === 429
        ? "provider_rate_limit"
        : backupResponse.status === 401 || backupResponse.status === 403
        ? "provider_auth_or_scope"
        : "provider_error";
      return respond(200, {
        ok: true, query, provider: "none", fallbackUsed: false,
        fallbackStatus: status, resultCount: 0, results: [],
      }, headers);
    }

    const backupPayload = await backupResponse.json();
    const backupResults = extractBackupResults(backupPayload, language, category, limit);
    return respond(200, {
      ok: true,
      query,
      provider: backupResults.length ? "you.com" : "none",
      fallbackUsed: backupResults.length > 0,
      fallbackStatus: backupResults.length ? null : "empty_results",
      localSearchUnavailable: localSearchUnavailable || null,
      resultCount: backupResults.length,
      results: backupResults,
    }, headers);
  } catch (error) {
    console.warn("LiveOS You.com backup request failed:", String((error as Error)?.message || "Unknown error").slice(0, 300));
    return respond(200, {
      ok: true,
      query,
      provider: "none",
      fallbackUsed: false,
      fallbackStatus: "search_request_failed",
      localSearchUnavailable: localSearchUnavailable || null,
      resultCount: 0,
      results: [],
    }, headers);
  }
});
