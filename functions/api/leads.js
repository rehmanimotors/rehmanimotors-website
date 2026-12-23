// Cloudflare Pages Function: /api/leads
// POST   -> save a Buy/Sell lead into D1 (binding: DB)
// GET    -> list latest 200 leads, only with header x-admin-key matching env.ADMIN_KEY
// DELETE -> delete one lead by ?id=, only with header x-admin-key matching env.ADMIN_KEY

const REQUIRED = {
  buy: ["name", "whatsapp", "location", "carWanted", "budget"],
  sell: ["name", "whatsapp", "location", "car", "year", "fuel", "transmission", "km", "owner", "loanRunning", "inspection"],
};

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

async function ensureTable(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS leads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        name TEXT NOT NULL,
        whatsapp TEXT NOT NULL,
        location TEXT NOT NULL,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "Lead storage is not set up yet. Please call 9833464845." }, 503);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  const type = body.type === "sell" ? "sell" : body.type === "buy" ? "buy" : null;
  if (!type) return json({ error: "Invalid form type." }, 400);

  const data = {};
  for (const [k, v] of Object.entries(body)) {
    if (k === "type") continue;
    data[k] = String(v ?? "").trim().slice(0, 1000);
  }
  data.whatsapp = cleanPhone(data.whatsapp);

  for (const field of REQUIRED[type]) {
    if (!data[field]) return json({ error: "Please fill all required fields." }, 400);
  }
  if (!/^[6-9]\d{9}$/.test(data.whatsapp)) {
    return json({ error: "Please enter a valid 10-digit WhatsApp number." }, 400);
  }

  await ensureTable(env.DB);
  const result = await env.DB
    .prepare("INSERT INTO leads (type, name, whatsapp, location, data) VALUES (?, ?, ?, ?, ?)")
    .bind(type, data.name, data.whatsapp, data.location, JSON.stringify(data))
    .run();

  return json({ ok: true, id: result.meta?.last_row_id ?? null }, 201);
}

export async function onRequestGet({ request, env }) {
  const key = request.headers.get("x-admin-key") || "";
  if (!env.ADMIN_KEY || key !== env.ADMIN_KEY) return json({ error: "Unauthorized" }, 401);
  if (!env.DB) return json({ error: "Lead storage is not set up yet." }, 503);

  await ensureTable(env.DB);
  const { results } = await env.DB
    .prepare("SELECT id, type, name, whatsapp, location, data, created_at FROM leads ORDER BY id DESC LIMIT 200")
    .all();

  const leads = (results || []).map((row) => {
    let data = {};
    try { data = JSON.parse(row.data); } catch {}
    return { ...row, data };
  });
  return json({ leads });
}

export async function onRequestDelete({ request, env }) {
  const key = request.headers.get("x-admin-key") || "";
  if (!env.ADMIN_KEY || key !== env.ADMIN_KEY) return json({ error: "Unauthorized" }, 401);
  if (!env.DB) return json({ error: "Lead storage is not set up yet." }, 503);

  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid lead id." }, 400);

  await ensureTable(env.DB);
  const result = await env.DB.prepare("DELETE FROM leads WHERE id = ?").bind(id).run();
  const deleted = result.meta?.changes ?? 0;
  if (!deleted) return json({ error: "Lead not found." }, 404);
  return json({ ok: true, deleted });
}
