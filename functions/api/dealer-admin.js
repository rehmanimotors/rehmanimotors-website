// Cloudflare Pages Function: /api/dealer-admin
// Private moderation endpoint for Rehmani Motors. Every request must carry
// header x-admin-key matching the ADMIN_KEY secret (same key as /api/leads).
// The key is compared via SHA-256 digests (constant-time-ish) and is never
// logged or returned.
//
// POST {action:"list"}              -> {listings:[pending first, then recent]}
// POST {action:"approve"|"reject", id} -> {ok:true}

const MAX_BODY_BYTES = 4096;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

async function ensureTables(db) {
  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        role TEXT NOT NULL CHECK (role IN ('customer','dealer')),
        name TEXT NOT NULL,
        mobile TEXT NOT NULL,
        email TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        salt TEXT NOT NULL,
        dealership_name TEXT,
        area TEXT,
        city TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(role, email)
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS dealer_listings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        dealer_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        year INTEGER NOT NULL,
        variant TEXT,
        fuel TEXT NOT NULL,
        transmission TEXT NOT NULL,
        km INTEGER NOT NULL,
        owner_count INTEGER NOT NULL,
        price_rupees INTEGER NOT NULL,
        location TEXT NOT NULL,
        service_history TEXT,
        description TEXT,
        seats INTEGER,
        body_type TEXT,
        photos_json TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'pending',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    ),
  ]);
}

async function sha256Bytes(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return new Uint8Array(digest);
}

async function adminKeyOk(request, env) {
  if (!env.ADMIN_KEY) return false;
  const provided = request.headers.get("x-admin-key") || "";
  if (!provided || provided.length > 512) return false;
  const [a, b] = await Promise.all([sha256Bytes(provided), sha256Bytes(env.ADMIN_KEY)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function shapeListing(row) {
  let photos = [];
  try {
    const parsed = JSON.parse(row.photos_json || "[]");
    if (Array.isArray(parsed)) {
      photos = parsed.filter(
        (p) => typeof p === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(p)
      );
    }
  } catch {}
  return {
    id: `dealer-${row.id}`,
    dealerName: row.dealership_name || "",
    dealerArea: row.area || "",
    dealerCity: row.city || "",
    dealerOwner: row.dealer_owner || "",
    dealerMobile: row.dealer_mobile || "",
    dealerEmail: row.dealer_email || "",
    title: row.title,
    year: row.year,
    variant: row.variant || "",
    fuel: row.fuel,
    transmission: row.transmission,
    km: row.km,
    ownerCount: row.owner_count,
    priceRupees: row.price_rupees,
    location: row.location,
    serviceHistory: row.service_history || "",
    verified: false,
    dealerType: "dealer",
    photo: photos[0] || null,
    photos,
    videoUrl: "",
    description: row.description || "",
    status: row.status,
    seats: row.seats ?? null,
    bodyType: row.body_type || "",
    createdAt: row.created_at || "",
  };
}

export async function onRequestPost({ env, request }) {
  if (!(await adminKeyOk(request, env))) return json({ error: "Unauthorized" }, 401);
  if (!env.DB) return json({ error: "Listing storage is not set up yet." }, 503);

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return json({ error: "Invalid request." }, 400);
  let body;
  try {
    body = JSON.parse(text || "{}");
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ error: "Invalid request." }, 400);
  }

  await ensureTables(env.DB);

  if (body.action === "list") {
    const { results } = await env.DB
      .prepare(
        `SELECT l.*, u.dealership_name AS dealership_name, u.area AS area, u.city AS city,
                u.name AS dealer_owner, u.mobile AS dealer_mobile, u.email AS dealer_email
         FROM dealer_listings l JOIN users u ON u.id = l.dealer_id
         ORDER BY CASE l.status WHEN 'pending' THEN 0 ELSE 1 END, l.id DESC
         LIMIT 100`
      )
      .all();
    return json({ listings: (results || []).map(shapeListing) });
  }

  if (body.action === "approve" || body.action === "reject") {
    const raw = String(body.id ?? "").trim();
    const numeric = raw.startsWith("dealer-") ? raw.slice("dealer-".length) : raw;
    const id = Number(numeric);
    if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid listing." }, 400);
    const status = body.action === "approve" ? "approved" : "rejected";
    const result = await env.DB
      .prepare("UPDATE dealer_listings SET status = ? WHERE id = ?")
      .bind(status, id)
      .run();
    if (!(result.meta?.changes ?? 0)) return json({ error: "Listing not found." }, 404);
    return json({ ok: true });
  }

  return json({ error: "Invalid request." }, 400);
}
