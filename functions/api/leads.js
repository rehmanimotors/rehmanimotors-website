import { adminOk as sharedAdminOk } from "./_admin-auth.js";
import { once } from "./_schema.js";
// Cloudflare Pages Function: /api/leads
// POST -> save Buy/Sell lead in D1. Sell leads may include up to 6 car photos
//   (data URLs), stored PRIVATE in seller_photos as 'pending' — never public.
//   Admin approval keeps them; rejection deletes photo data from D1 at once.
//   Returns {ok,id,photoStatus,photoCount,submissionToken}; token (hashed in
//   DB) lets seller check status / delete own submission.
// GET -> admin (x-admin-key): latest 200 leads + photo status;
//   ?pendingPhotos=1 -> pending seller submissions WITH photos (admin page +
//   Muse lead check shows them to Zeb on WhatsApp for approval).
//   Seller: ?id=&token= -> status only.
// PATCH -> admin: ?id=&action=approve|reject seller photos.
// DELETE -> admin ?id=, or seller ?id=&token= : deletes lead + photos.
// Spam guards: origin check, honeypot "website", body cap, per-IP rate limit
// (IP hashed), image-only validation (mime + size + magic bytes).

const REQUIRED = {
  buy: ["name", "whatsapp", "location", "carWanted", "budget"],
  sell: ["name", "whatsapp", "location", "car", "year", "fuel", "transmission", "km", "owner", "loanRunning", "inspection"],
};
const MAX_PHOTOS = 6;
const MAX_PHOTO_BYTES = 250 * 1024;
const MAX_BODY_BYTES = 2400000;
const RATE_LIMIT = 8;
const RATE_WINDOW_MIN = 10;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
function cleanPhone(v) {
  let digits = String(v || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}
function originOk(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try { return new URL(origin).host === new URL(request.url).host; } catch { return false; }
}
async function sha256Hex(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function ipHash(request) {
  const ip = request.headers.get("CF-Connecting-IP") ||
    (request.headers.get("X-Forwarded-For") || "").split(",")[0].trim() || "unknown";
  return sha256Hex("rm-leads:" + ip);
}
async function adminOk(request, env) { return sharedAdminOk(request, env); }
async function ensureTablesRaw(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS leads (
        id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL,
        name TEXT NOT NULL, whatsapp TEXT NOT NULL, location TEXT NOT NULL,
        data TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS seller_photos (
        lead_id INTEGER PRIMARY KEY, photos_json TEXT NOT NULL DEFAULT '[]',
        photo_count INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'pending', token_hash TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')), reviewed_at TEXT)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_seller_photos_status
       ON seller_photos (status, lead_id DESC)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS lead_rate (
        ip_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_lead_rate_ip
       ON lead_rate (ip_hash, created_at)`),
  ]);
  for (const col of ["lead_status TEXT", "admin_notes TEXT"]) {
    try { await db.prepare(`ALTER TABLE leads ADD COLUMN ${col}`).run(); } catch {}
  }
}
function validatePhotos(photos) {
  if (photos === undefined || photos === null) return { photos: [] };
  if (!Array.isArray(photos) || photos.length > MAX_PHOTOS) {
    return { error: `Please add at most ${MAX_PHOTOS} photos.` };
  }
  for (const p of photos) {
    if (typeof p !== "string") return { error: "One of the photos is not valid." };
    const m = p.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!m) return { error: "Only JPG, PNG or WebP car photos are allowed." };
    if (Math.floor((m[2].length * 3) / 4) > MAX_PHOTO_BYTES) {
      return { error: "Each photo must be 250 KB or smaller after compression." };
    }
    let head;
    try {
      const bin = atob(m[2].slice(0, 24));
      head = [...bin].map((c) => c.charCodeAt(0));
    } catch { return { error: "One of the photos is not valid." }; }
    const t = m[1];
    const ok =
      (t === "jpeg" && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) ||
      (t === "png" && head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) ||
      (t === "webp" && head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46 &&
        head[8] === 0x57 && head[9] === 0x45 && head[10] === 0x42 && head[11] === 0x50);
    if (!ok) return { error: "Only JPG, PNG or WebP car photos are allowed." };
  }
  return { photos };
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "Lead storage is not set up yet. Please call 9833464845." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  const len = Number(request.headers.get("content-length") || 0);
  if (len > MAX_BODY_BYTES) return json({ error: "Photos are too large. Please use smaller photos." }, 413);
  let body;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return json({ error: "Photos are too large. Please use smaller photos." }, 413);
    body = JSON.parse(text || "{}");
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("bad");
  } catch { return json({ error: "Invalid request." }, 400); }

  if (String(body.website || "").trim()) return json({ ok: true, id: null }, 201); // honeypot

  const type = body.type === "sell" ? "sell" : body.type === "buy" ? "buy" : null;
  if (!type) return json({ error: "Invalid form type." }, 400);

  const photoCheck = validatePhotos(body.photos);
  if (photoCheck.error) return json({ error: photoCheck.error }, 400);
  if (type === "buy" && photoCheck.photos.length) {
    return json({ error: "Photos can only be added on the Sell form." }, 400);
  }

  const data = {};
  for (const [k, v] of Object.entries(body)) {
    if (k === "type" || k === "photos" || k === "website") continue;
    if (v !== null && typeof v === "object") continue;
    data[k] = String(v ?? "").trim().slice(0, 1000);
  }
  data.whatsapp = cleanPhone(data.whatsapp);
  for (const field of REQUIRED[type]) {
    if (!data[field]) return json({ error: "Please fill all required fields." }, 400);
  }
  if (!/^[6-9]\d{9}$/.test(data.whatsapp)) {
    return json({ error: "Please enter a valid 10-digit WhatsApp number." }, 400);
  }

  await ensureTables(env.DB);
  const hash = await ipHash(request);
  const recent = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM lead_rate WHERE ip_hash = ? AND created_at >= datetime('now', ?)`
  ).bind(hash, "-" + RATE_WINDOW_MIN + " minutes").first();
  if (recent && recent.n >= RATE_LIMIT) {
    return json({ error: "You have submitted several times. Please wait a few minutes, or call 9833464845." }, 429);
  }
  await env.DB.prepare("INSERT INTO lead_rate (ip_hash) VALUES (?)").bind(hash).run();
  await env.DB.prepare("DELETE FROM lead_rate WHERE created_at < datetime('now', '-1 day')").run();

  const photos = photoCheck.photos;
  if (type === "sell") {
    data.photoCount = String(photos.length);
    data.photoStatus = photos.length ? "pending" : "none";
  }
  const result = await env.DB.prepare(
    "INSERT INTO leads (type, name, whatsapp, location, data) VALUES (?, ?, ?, ?, ?)"
  ).bind(type, data.name, data.whatsapp, data.location, JSON.stringify(data)).run();
  const leadId = result.meta?.last_row_id ?? null;

  let submissionToken = null;
  if (type === "sell" && leadId) {
    submissionToken = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
    await env.DB.prepare(
      `INSERT INTO seller_photos (lead_id, photos_json, photo_count, status, token_hash)
       VALUES (?, ?, ?, ?, ?)`
    ).bind(leadId, JSON.stringify(photos), photos.length,
      photos.length ? "pending" : "none", await sha256Hex(submissionToken)).run();
  }
  return json({
    ok: true, id: leadId,
    photoStatus: type === "sell" ? data.photoStatus : undefined,
    photoCount: photos.length, submissionToken,
  }, 201);
}

function parseLead(row) {
  let data = {};
  try { data = JSON.parse(row.data); } catch {}
  return {
    id: row.id, type: row.type, name: row.name, whatsapp: row.whatsapp,
    location: row.location, data, created_at: row.created_at,
    photoStatus: row.photo_status || (row.type === "sell" ? "none" : undefined),
    photoCount: row.photo_count || 0,
    lead_status: row.lead_status || "", admin_notes: row.admin_notes || "",
  };
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "Lead storage is not set up yet." }, 503);
  const url = new URL(request.url);
  await ensureTables(env.DB);

  const token = url.searchParams.get("token") || "";
  if (token) {
    const id = Number(url.searchParams.get("id"));
    if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid lead id." }, 400);
    const row = await env.DB.prepare(
      "SELECT status, photo_count, token_hash FROM seller_photos WHERE lead_id = ?"
    ).bind(id).first();
    if (!row || !row.token_hash || row.token_hash !== (await sha256Hex(token))) {
      return json({ error: "Unauthorized" }, 401);
    }
    return json({ ok: true, id, photoStatus: row.status, photoCount: row.photo_count });
  }

  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);

  if (url.searchParams.get("pendingPhotos")) {
    const { results } = await env.DB.prepare(
      `SELECT l.id, l.type, l.name, l.whatsapp, l.location, l.data, l.created_at,
              s.photos_json, s.photo_count, s.status AS photo_status
       FROM seller_photos s JOIN leads l ON l.id = s.lead_id
       WHERE s.status = 'pending' ORDER BY l.id DESC LIMIT 50`
    ).all();
    const pending = (results || []).map((row) => {
      let photos = [];
      try { photos = JSON.parse(row.photos_json || "[]"); } catch {}
      return { ...parseLead(row), photos };
    });
    return json({ pending });
  }

  const { results } = await env.DB.prepare(
    `SELECT l.id, l.type, l.name, l.whatsapp, l.location, l.data, l.created_at, l.lead_status, l.admin_notes,
            s.status AS photo_status, s.photo_count
     FROM leads l LEFT JOIN seller_photos s ON s.lead_id = l.id
     ORDER BY l.id DESC LIMIT 200`
  ).all();
  return json({ leads: (results || []).map(parseLead) });
}

export async function onRequestPatch({ request, env }) {
  if (!env.DB) return json({ error: "Lead storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  const action = url.searchParams.get("action");
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid lead id." }, 400);
  await ensureTables(env.DB);
  if (action === "update") {
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid request." }, 400); }
    const status = String(body.lead_status ?? "").toLowerCase();
    if (!["", "hot", "warm", "cold"].includes(status)) return json({ error: "Status hot, warm, cold ya auto hona chahiye." }, 400);
    const notes = String(body.admin_notes ?? "").slice(0, 2000);
    const r = await env.DB.prepare("UPDATE leads SET lead_status = ?, admin_notes = ? WHERE id = ?")
      .bind(status || null, notes, id).run();
    if (!(r.meta?.changes)) return json({ error: "Lead not found." }, 404);
    return json({ ok: true, id, lead_status: status, admin_notes: notes });
  }
  if (action !== "approve" && action !== "reject") return json({ error: "Invalid action." }, 400);

  const row = await env.DB.prepare(
    "SELECT status FROM seller_photos WHERE lead_id = ?"
  ).bind(id).first();
  if (!row) return json({ error: "Seller submission not found." }, 404);
  if (row.status !== "pending") return json({ error: "Photos already " + row.status + "." }, 409);

  if (action === "approve") {
    await env.DB.prepare(
      `UPDATE seller_photos SET status = 'approved', reviewed_at = datetime('now') WHERE lead_id = ?`
    ).bind(id).run();
    return json({ ok: true, id, photoStatus: "approved" });
  }
  await env.DB.prepare(
    `UPDATE seller_photos SET status = 'rejected', photos_json = '[]', photo_count = 0,
     reviewed_at = datetime('now') WHERE lead_id = ?`
  ).bind(id).run();
  return json({ ok: true, id, photoStatus: "rejected", photosDeleted: true });
}

export async function onRequestDelete({ request, env }) {
  if (!env.DB) return json({ error: "Lead storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid lead id." }, 400);
  await ensureTables(env.DB);

  const token = url.searchParams.get("token") || "";
  if (token) {
    const row = await env.DB.prepare(
      "SELECT token_hash FROM seller_photos WHERE lead_id = ?"
    ).bind(id).first();
    if (!row || !row.token_hash || row.token_hash !== (await sha256Hex(token))) {
      return json({ error: "Unauthorized" }, 401);
    }
  } else if (!(await adminOk(request, env))) {
    return json({ error: "Unauthorized" }, 401);
  }
  await env.DB.prepare("DELETE FROM seller_photos WHERE lead_id = ?").bind(id).run();
  const result = await env.DB.prepare("DELETE FROM leads WHERE id = ?").bind(id).run();
  const deleted = result.meta?.changes ?? 0;
  if (!deleted) return json({ error: "Lead not found." }, 404);
  return json({ ok: true, deleted });
}
// Speed: schema ensure once per warm isolate, not every request.
const ensureTables = once(ensureTablesRaw);
