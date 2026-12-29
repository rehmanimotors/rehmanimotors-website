import { adminOk as sharedAdminOk } from "./_admin-auth.js";
// /api/transfers — PRIVATE RC transfer / documents tracker. Admin only.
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
async function ensureTable(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS transfers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER,
      car_number TEXT NOT NULL DEFAULT '', car_name TEXT NOT NULL DEFAULT '',
      customer_name TEXT NOT NULL DEFAULT '', customer_phone TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      docs_to_take TEXT NOT NULL DEFAULT '', docs_to_give TEXT NOT NULL DEFAULT '',
      sale_date TEXT NOT NULL DEFAULT '', submitted_date TEXT NOT NULL DEFAULT '',
      done_date TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')))`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_transfers_status ON transfers (status)`),
  ]);
  await ensureColumn(db, "transfers", "customer_id",
    "ALTER TABLE transfers ADD COLUMN customer_id INTEGER");
  for (const col of ["purchase_from_name","purchase_from_phone","docs_given_to_name",
                     "docs_given_to_phone","docs_given_to_type","documents_note",
                     "documents_with","documents_with_name","documents_with_number"]) {
    await ensureColumn(db, "transfers", col,
      `ALTER TABLE transfers ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
  }
  // customers table may not exist yet if Transfer section is used first
  await db.prepare(`CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '', car_number TEXT NOT NULL DEFAULT '',
    aadhaar TEXT NOT NULL DEFAULT '', dob TEXT NOT NULL DEFAULT '',
    car_bought TEXT NOT NULL DEFAULT '', purchase_date TEXT NOT NULL DEFAULT '',
    insurance_expiry TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
    transfer_done INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')))`).run();
  await ensureColumn(db, "customers", "transfer_done",
    "ALTER TABLE customers ADD COLUMN transfer_done INTEGER NOT NULL DEFAULT 0");
  for (const col of ["purchase_from_name","purchase_from_phone","docs_given_to_name",
                     "docs_given_to_phone","docs_given_to_type","documents_note",
                     "documents_with","documents_with_name","documents_with_number"])
    await ensureColumn(db, "customers", col,
      `ALTER TABLE customers ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
  await db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_transfers_customer
    ON transfers (customer_id) WHERE customer_id IS NOT NULL`).run();
  // inventory_costing may not exist yet; minimal shell so Documents With
  // changed here syncs back to Costing (its own API adds the rest).
  await db.prepare(`CREATE TABLE IF NOT EXISTS inventory_costing (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    car_key TEXT NOT NULL UNIQUE,
    car_name TEXT NOT NULL DEFAULT '', car_number TEXT NOT NULL DEFAULT '',
    documents_with TEXT NOT NULL DEFAULT '', documents_with_name TEXT NOT NULL DEFAULT '',
    documents_with_number TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')))`).run();
  for (const col of ["documents_with", "documents_with_name", "documents_with_number"])
    await ensureColumn(db, "inventory_costing", col,
      `ALTER TABLE inventory_costing ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);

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
const DOC_WITH = ["zeb", "company", "agent", "customer"];
// Documents With sync: Transfer -> matching Costing record (car number
// first, else exact car name), so both sections always show the same.
async function syncCostingDocuments(db, t) {
  const num = String(t.car_number || "").toUpperCase().replace(/[\s-]/g, "");
  if (num) {
    const r = await db.prepare(
      `UPDATE inventory_costing SET documents_with = ?, documents_with_name = ?, documents_with_number = ?,
         updated_at = datetime('now')
       WHERE replace(replace(upper(car_number), ' ', ''), '-', '') = ?`
    ).bind(t.documents_with, t.documents_with_name, t.documents_with_number || "", num).run();
    if (r.meta?.changes) return r.meta.changes;
  }
  const name = String(t.car_name || "").trim().toLowerCase();
  if (!name) return 0;
  const r = await db.prepare(
    `UPDATE inventory_costing SET documents_with = ?, documents_with_name = ?, documents_with_number = ?,
       updated_at = datetime('now') WHERE lower(trim(car_name)) = ?`
  ).bind(t.documents_with, t.documents_with_name, t.documents_with_number || "", name).run();
  return r.meta?.changes || 0;
}
// Reflect a linked transfer edit back into Customer Records (switch + details).
async function syncBack(db, transferId, t) {
  const row = await db.prepare("SELECT customer_id FROM transfers WHERE id = ?").bind(transferId).first();
  if (!row || !row.customer_id) return;
  await db.prepare(
    `UPDATE customers SET transfer_done = ?,
       car_number = COALESCE(NULLIF(?, ''), car_number),
       car_bought = COALESCE(NULLIF(?, ''), car_bought),
       name = COALESCE(NULLIF(?, ''), name),
       phone = COALESCE(NULLIF(?, ''), phone),
       purchase_date = COALESCE(NULLIF(?, ''), purchase_date),
       purchase_from_name = ?, purchase_from_phone = ?,
       docs_given_to_name = ?, docs_given_to_phone = ?,
       docs_given_to_type = ?, documents_note = ?,
       documents_with = ?, documents_with_name = ?, documents_with_number = ?,
       updated_at = datetime('now') WHERE id = ?`
  ).bind(t.status === "done" ? 1 : 0, t.car_number, t.car_name, t.customer_name,
    t.customer_phone, t.sale_date, t.purchase_from_name, t.purchase_from_phone,
    t.docs_given_to_name, t.docs_given_to_phone, t.docs_given_to_type,
    t.documents_note, t.documents_with, t.documents_with_name, t.documents_with_number || "",
    row.customer_id).run();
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
const STATUSES = ["not_started", "pending", "submitted", "done"];
function parseBody(body) {
  const s = (k, max = 500) => String(body[k] ?? "").trim().slice(0, max);
  const t = {
    car_number: s("car_number", 20).toUpperCase().replace(/\s+/g, ""),
    car_name: s("car_name", 160), customer_name: s("customer_name", 120),
    customer_phone: cleanPhone(body.customer_phone),
    status: STATUSES.includes(body.status) ? body.status : "pending",
    docs_to_take: s("docs_to_take", 1000), docs_to_give: s("docs_to_give", 1000),
    sale_date: s("sale_date", 10), submitted_date: s("submitted_date", 10),
    done_date: s("done_date", 10), notes: s("notes", 1500),
    purchase_from_name: s("purchase_from_name", 120),
    purchase_from_phone: cleanPhone(body.purchase_from_phone),
    docs_given_to_name: s("docs_given_to_name", 120),
    docs_given_to_phone: cleanPhone(body.docs_given_to_phone),
    docs_given_to_type: ["buyer","agent"].includes(body.docs_given_to_type) ? body.docs_given_to_type : "",
    documents_note: s("documents_note", 1500),
    documents_with: DOC_WITH.includes(body.documents_with) ? body.documents_with : "",
    documents_with_name: s("documents_with_name", 120),
    documents_with_number: cleanPhone(body.documents_with_number),
  };
  if (!t.car_number && !t.car_name && !t.customer_name)
    return { error: "Car number, car name ya customer name — kuch to bharo." };
  if (t.customer_phone && !/^[6-9]\d{9}$/.test(t.customer_phone))
    return { error: "Enter a valid 10-digit mobile number, or leave it blank." };
  if (t.purchase_from_phone && !/^[6-9]\d{9}$/.test(t.purchase_from_phone))
    return { error: "Purchase From ka number 10-digit sahi daalo, ya blank chhod do." };
  if (t.docs_given_to_phone && !/^[6-9]\d{9}$/.test(t.docs_given_to_phone))
    return { error: "Documents Given To ka number 10-digit sahi daalo, ya blank chhod do." };
  if (t.documents_with_number && !/^[6-9]\d{9}$/.test(t.documents_with_number))
    return { error: "Documents With ka number 10-digit sahi daalo, ya blank chhod do." };
  for (const k of ["sale_date", "submitted_date", "done_date"])
    if (!validDate(t[k])) return { error: "Ek date galat hai — dobara check karo." };
  return { transfer: t };
}
async function readJson(request) {
  const text = await request.text();
  if (text.length > 20000) throw new Error("too large");
  const body = JSON.parse(text || "{}");
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("bad");
  return body;
}
const COLS = ["car_number","car_name","customer_name","customer_phone","status",
  "docs_to_take","docs_to_give","sale_date","submitted_date","done_date","notes",
  "purchase_from_name","purchase_from_phone","docs_given_to_name",
  "docs_given_to_phone","docs_given_to_type","documents_note",
  "documents_with","documents_with_name","documents_with_number"];

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  await ensureTable(env.DB);
  const { results } = await env.DB.prepare(
    `SELECT id, customer_id, ${COLS.join(", ")}, created_at, updated_at FROM transfers
     ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'not_started' THEN 1
       WHEN 'submitted' THEN 2 ELSE 3 END, id DESC LIMIT 1000`).all();
  return json({ transfers: results || [] });
}
export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  let body;
  try { body = await readJson(request); } catch { return json({ error: "Invalid request." }, 400); }
  const { transfer, error } = parseBody(body);
  if (error) return json({ error }, 400);
  await ensureTable(env.DB);
  // Duplicate prevention: same person updates latest record, older removed.
  {
    const { results } = await env.DB.prepare(
      `SELECT id FROM transfers WHERE ? <> '' AND customer_phone = ? AND ? <> '' AND car_number = ? ORDER BY updated_at DESC, id DESC`
    ).bind(transfer.customer_phone, transfer.customer_phone, transfer.car_number, transfer.car_number).all();
    if (results && results.length) {
      const keepId = results[0].id;
      await env.DB.prepare(
        `UPDATE transfers SET ${COLS.map(k => k + " = ?").join(", ")},
         updated_at = datetime('now') WHERE id = ?`
      ).bind(...COLS.map(k => transfer[k]), keepId).run();
      for (const dup of results.slice(1))
        await env.DB.prepare("DELETE FROM transfers WHERE id = ?").bind(dup.id).run();
      await syncBack(env.DB, keepId, transfer);
      await syncCostingDocuments(env.DB, transfer);
      return json({ ok: true, id: keepId, updated: true, duplicatesRemoved: results.length - 1 });
    }
  }
  const r = await env.DB.prepare(
    `INSERT INTO transfers (${COLS.join(", ")}) VALUES (${COLS.map(() => "?").join(", ")})`
  ).bind(...COLS.map(k => transfer[k])).run();
  await syncCostingDocuments(env.DB, transfer);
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
  const { transfer, error } = parseBody(body);
  if (error) return json({ error }, 400);
  await ensureTable(env.DB);
  const r = await env.DB.prepare(
    `UPDATE transfers SET ${COLS.map(k => k + " = ?").join(", ")}, updated_at = datetime('now') WHERE id = ?`
  ).bind(...COLS.map(k => transfer[k]), id).run();
  if (!(r.meta?.changes ?? 0)) return json({ error: "Record not found." }, 404);
  await syncBack(env.DB, id, transfer);
  await syncCostingDocuments(env.DB, transfer);
  return json({ ok: true, id });
}
export async function onRequestDelete({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid id." }, 400);
  await ensureTable(env.DB);
  const r = await env.DB.prepare("DELETE FROM transfers WHERE id = ?").bind(id).run();
  if (!(r.meta?.changes ?? 0)) return json({ error: "Record not found." }, 404);
  return json({ ok: true, deleted: 1 });
}
