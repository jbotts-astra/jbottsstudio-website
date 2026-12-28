const MAX_BODY = 8192;
const MAX_DAILY_IP = 6;
const MAX_DAILY_ALL = 200;
const CONSENT_VERSION = "2026-12-28";
const PLATFORMS = new Set(["YouTube", "TikTok", "Twitch", "Instagram", "Other"]);

const encoder = new TextEncoder();
function permittedOrigin(request, env) {
  const origin = request.headers.get("Origin");
  if (!origin || !String(env.ALLOWED_ORIGINS ?? "").split(",").map(s => s.trim()).includes(origin)) return null;
  return origin;
}
function response(status, body, origin, extra = {}) {
  const headers = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Vary": "Origin",
    ...(origin ? { "Access-Control-Allow-Origin": origin } : {}),
    ...extra,
  };
  if (body === null) return new Response(null, { status, headers });
  headers["Content-Type"] = "application/json; charset=utf-8";
  return new Response(JSON.stringify(body), { status, headers });
}
class InvalidApplication extends Error {}
class PayloadTooLarge extends Error {}
async function readBody(request) {
  const declared = request.headers.get("Content-Length");
  if (declared && Number(declared) > MAX_BODY) throw new PayloadTooLarge();
  if (!request.body) throw new InvalidApplication();
  const reader = request.body.getReader();
  let total = 0;
  const chunks = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY) {
        await reader.cancel();
        throw new PayloadTooLarge();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const joined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(joined));
  } catch {
    throw new InvalidApplication();
  }
}
function cleanText(value, min, max) {
  if (typeof value !== "string") throw new InvalidApplication();
  const clean = value.trim();
  if (clean.length < min || clean.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(clean)) throw new InvalidApplication();
  return clean;
}
function cleanChannelUrl(value) {
  const text = cleanText(value, 9, 400);
  let parsed;
  try {
    parsed = new URL(text);
  } catch {
    throw new InvalidApplication();
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || !parsed.hostname.includes(".") || parsed.port) throw new InvalidApplication();
  // Never fetch the submitted URL. Strip tracking and fragments.
  parsed.search = "";
  parsed.hash = "";
  return parsed.href.replace(/\/$/, "");
}
export function validateApplication(body) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) throw new InvalidApplication();
  if (body.website) return null; // Honeypot; indistinguishable accepted response.
  const creator = cleanText(body.creator, 2, 80);
  if (!PLATFORMS.has(body.platform)) throw new InvalidApplication();
  const channelUrl = cleanChannelUrl(body.channelUrl);
  const email = cleanText(body.email, 3, 254).toLowerCase();
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) throw new InvalidApplication();
  const reason = cleanText(body.reason ?? "", 0, 600);
  if (body.consent !== true) throw new InvalidApplication();
  return { creator, platform: body.platform, channelUrl, email, reason };
}
async function hashMarker(secret, day, ip) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(day + "|" + ip));
  return Array.from(new Uint8Array(sig), b => b.toString(16).padStart(2, "0")).join("");
}
async function reserveRate(db, day, marker, limit) {
  const result = await db.prepare(`
    INSERT INTO application_rate_limits (day, marker, count)
      VALUES (?, ?, 1)
      ON CONFLICT(day, marker) DO UPDATE SET count=count+1
      WHERE count < ?
      RETURNING count`).bind(day, marker, limit).first();
  return Number.isInteger(result?.count);
}
async function submit(request, env, origin) {
  if (env.APPLICATIONS_ENABLED !== "true" || typeof env.RATE_SECRET !== "string" || env.RATE_SECRET.length < 32 || !env.DB)
    return response(503, { ok: false, error: "unavailable" }, origin);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") ?? ""))
    return response(415, { ok: false, error: "invalid" }, origin);
  let value;
  try {
    value = validateApplication(await readBody(request));
  } catch (err) {
    return response(err instanceof PayloadTooLarge ? 413 : 400, { ok: false, error: "invalid" }, origin);
  }
  if (!value) return response(202, { ok: true }, origin);
  // Cloudflare supplies the connecting IP, which is never written to D1.
  const ip = request.headers.get("CF-Connecting-IP");
  if (!ip) return response(503, { ok: false, error: "unavailable" }, origin);
  try {
    const now = new Date().toISOString();
    const day = now.slice(0, 10);
    const marker = await hashMarker(env.RATE_SECRET, day, ip);
    if (!(await reserveRate(env.DB, day, marker, MAX_DAILY_IP)) ||
        !(await reserveRate(env.DB, day, "global", MAX_DAILY_ALL))) {
      return response(429, { ok: false, error: "rate_limited" }, origin, { "Retry-After": "86400" });
    }
    // No email sends, no creator code updates, no public list. A repeated application
    // has the same response as a new one to avoid disclosing prior applicants.
    await env.DB.prepare(`
      INSERT INTO creator_applications
      (id, creator, platform, channel_url, contact_email, reason, consent_version, submitted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(contact_email, channel_url) DO NOTHING`)
      .bind(crypto.randomUUID(), value.creator, value.platform, value.channelUrl,
        value.email, value.reason, CONSENT_VERSION, now).run();
    return response(202, { ok: true }, origin);
  } catch {
    // Don't log the request or application fields.
    return response(503, { ok: false, error: "unavailable" }, origin);
  }
}
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const origin = permittedOrigin(request, env);
    if (path !== "/v1/applications") return response(404, { ok: false, error: "not_found" }, origin);
    if (!origin) return response(403, { ok: false, error: "forbidden" }, null);
    if (request.method === "OPTIONS") return response(204, null, origin, {
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "600",
    });
    if (request.method !== "POST") return response(405, { ok: false, error: "method_not_allowed" }, origin, { Allow: "POST, OPTIONS" });
    return submit(request, env, origin);
  },
  async scheduled(_controller, env, ctx) {
    // Store application contact details no longer than 90 days. Short-lived rate
    // markers are kept for at most two UTC days. Only Cloudflare account members
    // with database access can read application rows.
    if (env.DB) ctx.waitUntil(env.DB.batch([
      env.DB.prepare("DELETE FROM creator_applications WHERE submitted_at < ?").bind(new Date(Date.now()-90*86400000).toISOString()),
      env.DB.prepare("DELETE FROM application_rate_limits WHERE day < ?").bind(new Date(Date.now()-86400000).toISOString().slice(0,10)),
    ]));
  },
};
