// /api/delivery-notes — PRIVATE saved delivery notes. Admin only.
// Stores the full delivery-note form (vehicle, buyer, seller, transaction)
// so the note image can be regenerated/shared later. Internal-only fields
// (customer DOB, insurance expiry, transfer switch) are NEVER stored here —
// they live only in Customer Records. Buyer Aadhaar is part of the printed
// note Zeb requested; it stays in this admin-protected DB and is never logged.
function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
function originOk(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try { return new URL(origin).host === new URL(request.url).host; } catch { return false; }
}
async function adminOk(request, env) {
  if (!env.ADMIN_KEY) return false;
  const provided = request.headers.get("x-admin-key") || "";
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(provided)),
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(env.ADMIN_KEY)),
  ]);
  const av = new Uint8Array(a), bv = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < av.length; i++) diff |= av[i] ^ bv[i];
  return diff === 0;
}
async function ensureTable(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS delivery_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER,
      buyer_name TEXT NOT NULL DEFAULT '',
      car_number TEXT NOT NULL DEFAULT '',
      delivery_date TEXT NOT NULL DEFAULT '',
      data TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')))`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_delivery_notes_date
      ON delivery_notes (delivery_date)`),
  ]);
}
function cleanPhone(v) {
  let d = String(v || "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return d;
}
function validDate(v) {
  if (!v) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + "T00:00:00Z");
  return !isNaN(d) && d.toISOString().slice(0, 10) === v;
}
// Whitelist: only printed-note fields. Anything else (dob, insurance,
// internal_*, transfer) is dropped before storage.
const FIELDS = {
  reg: 20, year: 10, model: 120, variant: 80, km: 30, color: 60,
  fuel: 40, transmission: 40, chassis: 40, engine: 40,
  fine: 10, fine_amount: 30,
  buyer_name: 120, buyer_mobile: 15, buyer_address: 500, buyer_aadhaar: 20,
  seller_name: 120, seller_mobile: 15, seller_address: 500,
  delivery_date: 10, delivery_time: 10,
  price: 30, token: 30, balance: 30, buying_date: 10,
};
function parseBody(body) {
  const src = (body && typeof body.data === "object" && body.data && !Array.isArray(body.data))
    ? body.data : body;
  const data = {};
  for (const [k, max] of Object.entries(FIELDS)) {
    data[k] = String(src[k] ?? "").trim().slice(0, max);
  }
  data.reg = data.reg.toUpperCase().replace(/\s+/g, "");
  data.chassis = data.chassis.toUpperCase();
  data.engine = data.engine.toUpperCase();
  data.buyer_mobile = cleanPhone(data.buyer_mobile);
  data.seller_mobile = cleanPhone(data.seller_mobile);
  data.buyer_aadhaar = data.buyer_aadhaar.replace(/\D/g, "");
  data.fine = data.fine === "Yes" ? "Yes" : "No";
  if (data.fine !== "Yes") data.fine_amount = "";
  if (!data.buyer_name) return { error: "Buyer name bharna zaroori hai." };
  if (!data.model) return { error: "Make & Model bharna zaroori hai." };
  if (data.buyer_mobile && !/^[6-9]\d{9}$/.test(data.buyer_mobile))
    return { error: "Buyer mobile 10-digit sahi daalo, ya blank chhod do." };
  if (data.buyer_aadhaar && !/^\d{12}$/.test(data.buyer_aadhaar))
    return { error: "Buyer Aadhaar 12 digits ka hona chahiye, ya blank chhod do." };
  if (!validDate(data.delivery_date) || !validDate(data.buying_date))
    return { error: "Ek date galat hai — dobara check karo." };
  for (const k of ["price", "token", "balance", "fine_amount"]) {
    const raw = data[k].replace(/[₹,\s]/g, "");
    if (raw && (!/^\d+(\.\d+)?$/.test(raw) || Number(raw) > 100000000))
      return { error: "Amount sirf number me daalo, ya blank chhod do." };
    data[k] = raw;
  }
  let customerId = Number(body.customer_id);
  if (!Number.isInteger(customerId) || customerId <= 0) customerId = null;
  return { data, customerId };
}
async function readJson(request) {
  const text = await request.text();
  if (text.length > 30000) throw new Error("too large");
  const body = JSON.parse(text || "{}");
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("bad");
  return body;
}
function rowOut(r) {
  let data = {};
  try { data = JSON.parse(r.data || "{}"); } catch { data = {}; }
  return { id: r.id, customer_id: r.customer_id, buyer_name: r.buyer_name,
    car_number: r.car_number, delivery_date: r.delivery_date, data,
    created_at: r.created_at, updated_at: r.updated_at };
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  await ensureTable(env.DB);
  const { results } = await env.DB.prepare(
    `SELECT id, customer_id, buyer_name, car_number, delivery_date, data,
       created_at, updated_at FROM delivery_notes
     ORDER BY delivery_date DESC, id DESC LIMIT 1000`).all();
  return json({ notes: (results || []).map(rowOut) });
}
export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  let body;
  try { body = await readJson(request); } catch { return json({ error: "Invalid request." }, 400); }
  const { data, customerId, error } = parseBody(body);
  if (error) return json({ error }, 400);
  await ensureTable(env.DB);
  const r = await env.DB.prepare(
    `INSERT INTO delivery_notes (customer_id, buyer_name, car_number, delivery_date, data)
     VALUES (?, ?, ?, ?, ?)`
  ).bind(customerId, data.buyer_name, data.reg, data.delivery_date, JSON.stringify(data)).run();
  return json({ ok: true, id: r.meta?.last_row_id ?? null }, 201);
}
export async function onRequestPatch({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid id." }, 400);
  let body;
  try { body = await readJson(request); } catch { return json({ error: "Invalid request." }, 400); }
  const { data, customerId, error } = parseBody(body);
  if (error) return json({ error }, 400);
  await ensureTable(env.DB);
  const r = await env.DB.prepare(
    `UPDATE delivery_notes SET customer_id = COALESCE(?, customer_id),
       buyer_name = ?, car_number = ?, delivery_date = ?, data = ?,
       updated_at = datetime('now') WHERE id = ?`
  ).bind(customerId, data.buyer_name, data.reg, data.delivery_date, JSON.stringify(data), id).run();
  if (!(r.meta?.changes ?? 0)) return json({ error: "Delivery note not found." }, 404);
  return json({ ok: true, id });
}
export async function onRequestDelete({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid id." }, 400);
  await ensureTable(env.DB);
  const r = await env.DB.prepare("DELETE FROM delivery_notes WHERE id = ?").bind(id).run();
  if (!(r.meta?.changes ?? 0)) return json({ error: "Delivery note not found." }, 404);
  return json({ ok: true, deleted: 1 });
}
