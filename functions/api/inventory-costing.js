import { adminOk as sharedAdminOk, costingOk } from "./_admin-auth.js";
// /api/inventory-costing — PRIVATE car costing records. Admin only.
// One record per car keyed by car_key (static car id or added-car slug):
// buying date, car name/number, purchase price, expense entries
// (petrol/diesel, CNG, mechanic, painter, extra...), selling details.
// Total costing + profit/loss are computed in the admin UI; never public.
// Requires BOTH admin key AND separate costing security code (x-costing-code).
function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
function originOk(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try { return new URL(origin).host === new URL(request.url).host; } catch { return false; }
}
async function adminOk(request, env) { return sharedAdminOk(request, env); }
async function ensureColumn(db, table, col, ddl) {
  const { results } = await db.prepare(`PRAGMA table_info(${table})`).all();
  if (!(results || []).some((r) => r.name === col)) await db.prepare(ddl).run();
}
const DOC_WITH = ["zeb", "company", "agent", "customer"];
async function ensureTable(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS inventory_costing (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    car_key TEXT NOT NULL UNIQUE,
    car_name TEXT NOT NULL DEFAULT '',
    car_number TEXT NOT NULL DEFAULT '',
    buying_date TEXT NOT NULL DEFAULT '',
    purchase_price INTEGER NOT NULL DEFAULT 0,
    expenses TEXT NOT NULL DEFAULT '[]',
    selling_date TEXT NOT NULL DEFAULT '',
    sold_price INTEGER NOT NULL DEFAULT 0,
    buyer_name TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    documents_with TEXT NOT NULL DEFAULT '',
    documents_with_name TEXT NOT NULL DEFAULT '',
    documents_with_number TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')))`).run();
  for (const col of ["documents_with", "documents_with_name", "documents_with_number"])
    await ensureColumn(db, "inventory_costing", col,
      `ALTER TABLE inventory_costing ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
  // transfers/customers may not exist yet if Costing is used first; create
  // minimal shells (their own APIs add the rest) so Documents With can sync.
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS transfers (
      id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER,
      car_number TEXT NOT NULL DEFAULT '', car_name TEXT NOT NULL DEFAULT '',
      customer_name TEXT NOT NULL DEFAULT '', customer_phone TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      documents_with TEXT NOT NULL DEFAULT '', documents_with_name TEXT NOT NULL DEFAULT '',
    documents_with_number TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '', car_number TEXT NOT NULL DEFAULT '',
      car_bought TEXT NOT NULL DEFAULT '',
      documents_with TEXT NOT NULL DEFAULT '', documents_with_name TEXT NOT NULL DEFAULT '',
    documents_with_number TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')))`),
  ]);
  for (const table of ["transfers", "customers"])
    for (const col of ["documents_with", "documents_with_name", "documents_with_number"])
      await ensureColumn(db, table, col,
        `ALTER TABLE ${table} ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);

  // Full column migration: koi dusri API ne pehle minimal shell table bana
  // di ho to bhi saare columns aa jayein, purana data safe rahe.
  const TEXT_COLS = {
    inventory_costing: ["car_name","car_number","buying_date","expenses","selling_date",
      "buyer_name","notes","documents_with","documents_with_name","documents_with_number"],
    transfers: ["car_number","car_name","customer_name","customer_phone","status",
      "docs_to_take","docs_to_give","sale_date","submitted_date","done_date","notes",
      "purchase_from_name","purchase_from_phone","docs_given_to_name",
      "docs_given_to_phone","docs_given_to_type","documents_note",
      "documents_with","documents_with_name","documents_with_number"],
    customers: ["name","phone","car_number","aadhaar","dob","car_bought","purchase_date",
      "insurance_expiry","notes","purchase_from_name","purchase_from_phone",
      "docs_given_to_name","docs_given_to_phone","docs_given_to_type","documents_note",
      "documents_with","documents_with_name","documents_with_number"],
  };
  for (const [table, cols] of Object.entries(TEXT_COLS))
    for (const col of cols)
      await ensureColumn(db, table, col,
        `ALTER TABLE ${table} ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
  await ensureColumn(db, "inventory_costing", "purchase_price",
    "ALTER TABLE inventory_costing ADD COLUMN purchase_price INTEGER NOT NULL DEFAULT 0");
  await ensureColumn(db, "inventory_costing", "sold_price",
    "ALTER TABLE inventory_costing ADD COLUMN sold_price INTEGER NOT NULL DEFAULT 0");
  await ensureColumn(db, "customers", "sold_price",
    "ALTER TABLE customers ADD COLUMN sold_price INTEGER NOT NULL DEFAULT 0");
  await ensureColumn(db, "customers", "transfer_done",
    "ALTER TABLE customers ADD COLUMN transfer_done INTEGER NOT NULL DEFAULT 0");
  await ensureColumn(db, "transfers", "customer_id",
    "ALTER TABLE transfers ADD COLUMN customer_id INTEGER");
}
// Documents With sync: costing -> matching Transfer record + customer record
// (match by car number first, else exact car name). Same value everywhere,
// so Zeb can later change it from Transfer pending list without costing code.
async function syncDocumentsWith(db, rec) {
  const num = String(rec.car_number || "").toUpperCase().replace(/[\s-]/g, "");
  const name = String(rec.car_name || "").trim().toLowerCase();
  let synced = 0;
  if (num) {
    const a = await db.prepare(
      `UPDATE transfers SET documents_with = ?, documents_with_name = ?, documents_with_number = ?,
         updated_at = datetime('now')
       WHERE replace(replace(upper(car_number), ' ', ''), '-', '') = ?`
    ).bind(rec.documents_with, rec.documents_with_name, rec.documents_with_number || "", num).run();
    const b = await db.prepare(
      `UPDATE customers SET documents_with = ?, documents_with_name = ?, documents_with_number = ?,
         updated_at = datetime('now')
       WHERE replace(replace(upper(car_number), ' ', ''), '-', '') = ?`
    ).bind(rec.documents_with, rec.documents_with_name, rec.documents_with_number || "", num).run();
    synced = (a.meta?.changes || 0) + (b.meta?.changes || 0);
  }
  if (!synced && name) {
    const a = await db.prepare(
      `UPDATE transfers SET documents_with = ?, documents_with_name = ?, documents_with_number = ?,
         updated_at = datetime('now') WHERE lower(trim(car_name)) = ?`
    ).bind(rec.documents_with, rec.documents_with_name, rec.documents_with_number || "", name).run();
    const b = await db.prepare(
      `UPDATE customers SET documents_with = ?, documents_with_name = ?, documents_with_number = ?,
         updated_at = datetime('now') WHERE lower(trim(car_bought)) = ?`
    ).bind(rec.documents_with, rec.documents_with_name, rec.documents_with_number || "", name).run();
    synced = (a.meta?.changes || 0) + (b.meta?.changes || 0);
  }
  return synced;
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
function money(v) {
  const n = Math.round(Number(String(v ?? "").replace(/[^\d.]/g, "")) || 0);
  return n >= 0 && n <= 100000000 ? n : -1;
}
function parseBody(body) {
  const s = (k, max = 300) => String(body[k] ?? "").trim().slice(0, max);
  const r = {
    car_key: s("car_key", 120),
    car_name: s("car_name", 160),
    car_number: s("car_number", 20).toUpperCase(),
    buying_date: s("buying_date", 10),
    purchase_price: money(body.purchase_price),
    selling_date: s("selling_date", 10),
    sold_price: money(body.sold_price),
    buyer_name: s("buyer_name", 120),
    notes: s("notes", 1000),
    documents_with: DOC_WITH.includes(body.documents_with) ? body.documents_with : "",
    documents_with_name: s("documents_with_name", 120),
    documents_with_number: cleanPhone(body.documents_with_number),
  };
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(r.car_key)) return { error: "Invalid car." };
  if (!validDate(r.buying_date)) return { error: "Buying date sahi select karo (Day, Month, Year teeno)." };
  if (!validDate(r.selling_date)) return { error: "Selling date sahi select karo (Day, Month, Year teeno)." };
  if (r.purchase_price < 0 || r.sold_price < 0) return { error: "Amount sahi daalo." };
  if (r.documents_with_number && !/^[6-9]\d{9}$/.test(r.documents_with_number))
    return { error: "Documents With ka number 10-digit sahi daalo, ya blank chhod do." };
  const raw = Array.isArray(body.expenses) ? body.expenses.slice(0, 100) : [];
  const expenses = [];
  for (const e of raw) {
    if (!e || typeof e !== "object") continue;
    const label = String(e.label ?? "").trim().slice(0, 80);
    const amount = money(e.amount);
    const date = String(e.date ?? "").trim().slice(0, 10);
    if (!label && !amount) continue;
    if (!label) return { error: "Har kharche ka naam likho (Petrol, Mechanic, Painter...)." };
    if (!(amount > 0)) return { error: label + " ka amount sahi daalo." };
    if (!validDate(date)) return { error: label + " ki date sahi select karo." };
    expenses.push({ label, amount, date });
  }
  r.expenses = JSON.stringify(expenses);
  return { record: r };
}
function rowOut(r) {
  let expenses = [];
  try { expenses = JSON.parse(r.expenses || "[]"); } catch {}
  const kharcha = expenses.reduce((a, e) => a + (Number(e.amount) || 0), 0);
  const total = (Number(r.purchase_price) || 0) + kharcha;
  return { ...r, expenses, kharcha, total_costing: total,
    profit: r.sold_price ? Number(r.sold_price) - total : null };
}
async function readJson(request) {
  const text = await request.text();
  if (text.length > 50000) throw new Error("too large");
  const body = JSON.parse(text || "{}");
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("bad");
  return body;
}
const COLS = ["car_key","car_name","car_number","buying_date","purchase_price",
  "expenses","selling_date","sold_price","buyer_name","notes",
  "documents_with","documents_with_name","documents_with_number"];

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  if (!(await costingOk(request, env))) return json({ error: "Costing locked. Security code daalo." }, 401);
  await ensureTable(env.DB);
  const { results } = await env.DB.prepare(
    `SELECT id, ${COLS.join(", ")}, created_at, updated_at FROM inventory_costing
     ORDER BY id DESC LIMIT 1000`).all();
  return json({ costing: (results || []).map(rowOut) });
}
export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  if (!(await costingOk(request, env))) return json({ error: "Costing locked. Security code daalo." }, 401);
  let body;
  try { body = await readJson(request); } catch { return json({ error: "Invalid request." }, 400); }
  const { record, error } = parseBody(body);
  if (error) return json({ error }, 400);
  await ensureTable(env.DB);
  await env.DB.prepare(
    `INSERT INTO inventory_costing (${COLS.join(", ")}) VALUES (${COLS.map(() => "?").join(", ")})
     ON CONFLICT(car_key) DO UPDATE SET ${COLS.slice(1).map(k => k + " = excluded." + k).join(", ")},
     updated_at = datetime('now')`
  ).bind(...COLS.map(k => record[k])).run();
  const synced = await syncDocumentsWith(env.DB, record);
  return json({ ok: true, car_key: record.car_key, documentsSynced: synced });
}
export async function onRequestDelete({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  if (!(await costingOk(request, env))) return json({ error: "Costing locked. Security code daalo." }, 401);
  const key = String(new URL(request.url).searchParams.get("car_key") || "");
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(key)) return json({ error: "Invalid car." }, 400);
  await ensureTable(env.DB);
  const r = await env.DB.prepare("DELETE FROM inventory_costing WHERE car_key = ?").bind(key).run();
  if (!(r.meta?.changes ?? 0)) return json({ error: "Record not found." }, 404);
  return json({ ok: true, deleted: 1 });
}
