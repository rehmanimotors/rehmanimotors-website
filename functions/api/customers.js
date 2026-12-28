// Cloudflare Pages Function: /api/customers — PRIVATE Customer Records (CRM)
// Admin only: every method requires x-admin-key matching env.ADMIN_KEY
// (same check as /api/leads). Never public. Stores customer name, phone,
// car registration number, Aadhaar number, date of birth, car bought,
// purchase/delivery date, insurance policy + expiry, notes in D1.
// Aadhaar values are never logged.

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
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
    db.prepare(`CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      car_number TEXT NOT NULL DEFAULT '',
      aadhaar TEXT NOT NULL DEFAULT '',
      dob TEXT NOT NULL DEFAULT '',
      car_bought TEXT NOT NULL DEFAULT '',
      purchase_date TEXT NOT NULL DEFAULT '',
      insurance_company TEXT NOT NULL DEFAULT '',
      policy_number TEXT NOT NULL DEFAULT '',
      insurance_expiry TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')))`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_customers_name ON customers (name)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_customers_insurance ON customers (insurance_expiry)`),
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
function parseBody(body) {
  const s = (k, max = 300) => String(body[k] ?? "").trim().slice(0, max);
  const c = {
    name: s("name", 120),
    phone: cleanPhone(body.phone),
    car_number: s("car_number", 20).toUpperCase().replace(/\s+/g, ""),
    aadhaar: String(body.aadhaar ?? "").replace(/\D/g, ""),
    dob: s("dob", 10),
    car_bought: s("car_bought", 160),
    purchase_date: s("purchase_date", 10),
    insurance_company: s("insurance_company", 120),
    policy_number: s("policy_number", 80),
    insurance_expiry: s("insurance_expiry", 10),
    notes: s("notes", 1000),
  };
  if (!c.name) return { error: "Customer name is required." };
  if (c.phone && !/^[6-9]\d{9}$/.test(c.phone)) return { error: "Enter a valid 10-digit mobile/WhatsApp number, or leave it blank." };
  if (c.aadhaar && !/^\d{12}$/.test(c.aadhaar)) return { error: "Aadhaar must be exactly 12 digits, or leave it blank." };
  if (!validDate(c.dob)) return { error: "Date of birth is not a valid date." };
  if (!validDate(c.purchase_date)) return { error: "Purchase/delivery date is not a valid date." };
  if (!validDate(c.insurance_expiry)) return { error: "Insurance expiry date is not a valid date." };
  return { customer: c };
}
async function readJson(request) {
  const text = await request.text();
  if (text.length > 20000) throw new Error("too large");
  const body = JSON.parse(text || "{}");
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("bad");
  return body;
}
const COLS = ["name","phone","car_number","aadhaar","dob","car_bought","purchase_date","insurance_company","policy_number","insurance_expiry","notes"];

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  await ensureTable(env.DB);
  const { results } = await env.DB.prepare(
    `SELECT id, ${COLS.join(", ")}, created_at, updated_at FROM customers ORDER BY name COLLATE NOCASE ASC, id DESC LIMIT 1000`
  ).all();
  return json({ customers: results || [] });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  let body;
  try { body = await readJson(request); } catch { return json({ error: "Invalid request." }, 400); }
  const { customer, error } = parseBody(body);
  if (error) return json({ error }, 400);
  await ensureTable(env.DB);
  const result = await env.DB.prepare(
    `INSERT INTO customers (${COLS.join(", ")}) VALUES (${COLS.map(() => "?").join(", ")})`
  ).bind(...COLS.map((k) => customer[k])).run();
  return json({ ok: true, id: result.meta?.last_row_id ?? null }, 201);
}

export async function onRequestPatch({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid customer id." }, 400);
  let body;
  try { body = await readJson(request); } catch { return json({ error: "Invalid request." }, 400); }
  const { customer, error } = parseBody(body);
  if (error) return json({ error }, 400);
  await ensureTable(env.DB);
  const result = await env.DB.prepare(
    `UPDATE customers SET ${COLS.map((k) => k + " = ?").join(", ")}, updated_at = datetime('now') WHERE id = ?`
  ).bind(...COLS.map((k) => customer[k]), id).run();
  if (!(result.meta?.changes ?? 0)) return json({ error: "Customer not found." }, 404);
  return json({ ok: true, id });
}

export async function onRequestDelete({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid customer id." }, 400);
  await ensureTable(env.DB);
  const result = await env.DB.prepare("DELETE FROM customers WHERE id = ?").bind(id).run();
  if (!(result.meta?.changes ?? 0)) return json({ error: "Customer not found." }, 404);
  return json({ ok: true, deleted: 1 });
}
