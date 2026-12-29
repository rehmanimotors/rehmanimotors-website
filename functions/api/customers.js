import { adminOk as sharedAdminOk } from "./_admin-auth.js";
// Cloudflare Pages Function: /api/customers — PRIVATE Customer Records (CRM)
// Admin only: every method requires x-admin-key matching env.ADMIN_KEY
// (same check as /api/leads). Never public. Stores customer name, phone,
// car registration number, Aadhaar number, date of birth, car bought,
// purchase/delivery date, sold price, insurance expiry date, notes in D1.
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
async function adminOk(request, env) { return sharedAdminOk(request, env); }
async function ensureColumn(db, table, col, ddl) {
  const { results } = await db.prepare(`PRAGMA table_info(${table})`).all();
  if (!(results || []).some((r) => r.name === col)) await db.prepare(ddl).run();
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
      insurance_expiry TEXT NOT NULL DEFAULT '',
      sold_price INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      transfer_done INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')))`),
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
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_customers_name ON customers (name)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_customers_insurance ON customers (insurance_expiry)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_transfers_status ON transfers (status)`),
  ]);
  await ensureColumn(db, "customers", "sold_price",
    "ALTER TABLE customers ADD COLUMN sold_price INTEGER NOT NULL DEFAULT 0");
  await ensureColumn(db, "customers", "transfer_done",
    "ALTER TABLE customers ADD COLUMN transfer_done INTEGER NOT NULL DEFAULT 0");
  await ensureColumn(db, "transfers", "customer_id",
    "ALTER TABLE transfers ADD COLUMN customer_id INTEGER");
  for (const col of ["purchase_from_name","purchase_from_phone","docs_given_to_name",
                     "docs_given_to_phone","docs_given_to_type","documents_note",
                     "documents_with","documents_with_name","documents_with_number"]) {
    await ensureColumn(db, "customers", col,
      `ALTER TABLE customers ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
    await ensureColumn(db, "transfers", col,
      `ALTER TABLE transfers ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
  }
  await db.prepare(`CREATE TABLE IF NOT EXISTS inventory_costing (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    car_key TEXT NOT NULL UNIQUE,
    car_name TEXT NOT NULL DEFAULT '', car_number TEXT NOT NULL DEFAULT '',
    documents_with TEXT NOT NULL DEFAULT '', documents_with_name TEXT NOT NULL DEFAULT '',
    documents_with_number TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')))`).run();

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
  await db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_transfers_customer
    ON transfers (customer_id) WHERE customer_id IS NOT NULL`).run();
}
// Auto-create/update the linked Transfer/Documents record from a customer.
// Switch ON = done, OFF = pending. Docs-to-take/give and submitted date
// entered in the Transfer section are preserved; empty customer fields
// never wipe values already in the transfer record.
async function syncTransfer(db, customerId, c, prevDone, prevNotes) {
  const status = c.transfer_done ? "done" : "pending";
  const changed = prevDone === null || prevDone === undefined || !!prevDone !== !!c.transfer_done;
  await db.prepare(
    `INSERT INTO transfers (customer_id, car_number, car_name, customer_name,
       customer_phone, status, sale_date, done_date, notes,
       purchase_from_name, purchase_from_phone, docs_given_to_name,
       docs_given_to_phone, docs_given_to_type, documents_note,
       documents_with, documents_with_name, documents_with_number)
     VALUES (?, ?, ?, ?, ?, ?, ?, CASE WHEN ? = 1 THEN date('now') ELSE '' END, ?,
       ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(customer_id) WHERE customer_id IS NOT NULL DO UPDATE SET
       car_number = COALESCE(NULLIF(excluded.car_number, ''), transfers.car_number),
       car_name = COALESCE(NULLIF(excluded.car_name, ''), transfers.car_name),
       customer_name = excluded.customer_name,
       customer_phone = COALESCE(NULLIF(excluded.customer_phone, ''), transfers.customer_phone),
       status = CASE WHEN ? = 1 THEN excluded.status ELSE transfers.status END,
       sale_date = COALESCE(NULLIF(excluded.sale_date, ''), transfers.sale_date),
       done_date = CASE WHEN ? = 0 THEN transfers.done_date
                        WHEN excluded.status = 'done'
                          THEN COALESCE(NULLIF(transfers.done_date, ''), date('now'))
                        ELSE '' END,
       notes = COALESCE(NULLIF(excluded.notes, ''), transfers.notes),
       purchase_from_name = COALESCE(NULLIF(excluded.purchase_from_name, ''), transfers.purchase_from_name),
       purchase_from_phone = COALESCE(NULLIF(excluded.purchase_from_phone, ''), transfers.purchase_from_phone),
       docs_given_to_name = COALESCE(NULLIF(excluded.docs_given_to_name, ''), transfers.docs_given_to_name),
       docs_given_to_phone = COALESCE(NULLIF(excluded.docs_given_to_phone, ''), transfers.docs_given_to_phone),
       docs_given_to_type = COALESCE(NULLIF(excluded.docs_given_to_type, ''), transfers.docs_given_to_type),
       documents_note = COALESCE(NULLIF(excluded.documents_note, ''), transfers.documents_note),
       documents_with = COALESCE(NULLIF(excluded.documents_with, ''), transfers.documents_with),
       documents_with_name = COALESCE(NULLIF(excluded.documents_with_name, ''), transfers.documents_with_name),
       documents_with_number = COALESCE(NULLIF(excluded.documents_with_number, ''), transfers.documents_with_number),
       updated_at = datetime('now')`
  ).bind(customerId, c.car_number, c.car_bought, c.name, c.phone, status,
    c.purchase_date, c.transfer_done,
    (prevNotes !== undefined && prevNotes === c.notes) ? "" : c.notes,
    c.purchase_from_name, c.purchase_from_phone, c.docs_given_to_name,
    c.docs_given_to_phone, c.docs_given_to_type, c.documents_note,
    c.documents_with || "", c.documents_with_name || "", c.documents_with_number || "",
    changed ? 1 : 0, changed ? 1 : 0).run();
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
    insurance_expiry: s("insurance_expiry", 10),
    sold_price: (() => { const raw = String(body.sold_price ?? "").replace(/[₹,\s]/g, ""); return raw === "" ? 0 : Number(raw); })(),
    notes: s("notes", 1000),
    transfer_done: (body.transfer_done === true || body.transfer_done === 1 || body.transfer_done === "1" || body.transfer_done === "on") ? 1 : 0,
    purchase_from_name: s("purchase_from_name", 120),
    purchase_from_phone: cleanPhone(body.purchase_from_phone),
    docs_given_to_name: s("docs_given_to_name", 120),
    docs_given_to_phone: cleanPhone(body.docs_given_to_phone),
    docs_given_to_type: ["buyer","agent"].includes(body.docs_given_to_type) ? body.docs_given_to_type : "",
    documents_note: s("documents_note", 1500),
    documents_with: ["zeb","company","agent","customer"].includes(body.documents_with) ? body.documents_with : "",
    documents_with_name: s("documents_with_name", 120),
    documents_with_number: cleanPhone(body.documents_with_number),
  };
  if (!c.name) return { error: "Customer name is required." };
  if (c.phone && !/^[6-9]\d{9}$/.test(c.phone)) return { error: "Enter a valid 10-digit mobile/WhatsApp number, or leave it blank." };
  if (c.purchase_from_phone && !/^[6-9]\d{9}$/.test(c.purchase_from_phone)) return { error: "Purchase From ka number 10-digit sahi daalo, ya blank chhod do." };
  if (c.docs_given_to_phone && !/^[6-9]\d{9}$/.test(c.docs_given_to_phone)) return { error: "Documents Given To ka number 10-digit sahi daalo, ya blank chhod do." };
  if (c.documents_with_number && !/^[6-9]\d{9}$/.test(c.documents_with_number)) return { error: "Documents With ka number 10-digit sahi daalo, ya blank chhod do." };
  if (c.aadhaar && !/^\d{12}$/.test(c.aadhaar)) return { error: "Aadhaar must be exactly 12 digits, or leave it blank." };
  if (!validDate(c.dob)) return { error: "Date of birth is not a valid date." };
  if (!validDate(c.purchase_date)) return { error: "Purchase/delivery date is not a valid date." };
  if (!validDate(c.insurance_expiry)) return { error: "Insurance expiry date is not a valid date." };
  if (!Number.isFinite(c.sold_price) || c.sold_price < 0 || c.sold_price > 100000000) return { error: "Price sahi daalo (₹ me, sirf number), ya blank chhod do." };
  c.sold_price = Math.round(c.sold_price);
  return { customer: c };
}
async function readJson(request) {
  const text = await request.text();
  if (text.length > 20000) throw new Error("too large");
  const body = JSON.parse(text || "{}");
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("bad");
  return body;
}
const COLS = ["name","phone","car_number","aadhaar","dob","car_bought","purchase_date","insurance_expiry","sold_price","notes","transfer_done","purchase_from_name","purchase_from_phone","docs_given_to_name","docs_given_to_phone","docs_given_to_type","documents_note","documents_with","documents_with_name","documents_with_number"];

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
  // Duplicate prevention: same person (same phone + same car / DOB / name)
  // updates the LATEST existing record instead of creating a second one,
  // and older duplicates of that person are removed.
  if (customer.phone) {
    const { results } = await env.DB.prepare(
      `SELECT * FROM customers WHERE phone = ? ORDER BY updated_at DESC, id DESC`
    ).bind(customer.phone).all();
    const norm = (v) => String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
    const matches = (results || []).filter((x) =>
      (customer.car_number && x.car_number && x.car_number === customer.car_number) ||
      (customer.dob && x.dob && x.dob === customer.dob) ||
      norm(x.name) === norm(customer.name));
    if (matches.length) {
      const keep = matches[0];
      const merged = { ...customer };
      for (const k of ["car_number","aadhaar","dob","car_bought","purchase_date","insurance_expiry","notes","purchase_from_name","purchase_from_phone","docs_given_to_name","docs_given_to_phone","docs_given_to_type","documents_note","documents_with","documents_with_name","documents_with_number"])
        if (!merged[k] && keep[k]) merged[k] = keep[k];
      if (!merged.sold_price && keep.sold_price) merged.sold_price = keep.sold_price;
      await env.DB.prepare(
        `UPDATE customers SET ${COLS.map((k) => k + " = ?").join(", ")}, updated_at = datetime('now') WHERE id = ?`
      ).bind(...COLS.map((k) => merged[k]), keep.id).run();
      for (const dup of matches.slice(1)) {
        try { await env.DB.prepare(
          "UPDATE delivery_notes SET customer_id = ? WHERE customer_id = ?").bind(keep.id, dup.id).run();
        } catch {}
        await env.DB.prepare("DELETE FROM transfers WHERE customer_id = ?").bind(dup.id).run();
        await env.DB.prepare("DELETE FROM customers WHERE id = ?").bind(dup.id).run();
      }
      await syncTransfer(env.DB, keep.id, merged, keep.transfer_done, keep.notes);
      return json({ ok: true, id: keep.id, updated: true, duplicatesRemoved: matches.length - 1 });
    }
  }
  const result = await env.DB.prepare(
    `INSERT INTO customers (${COLS.join(", ")}) VALUES (${COLS.map(() => "?").join(", ")})`
  ).bind(...COLS.map((k) => customer[k])).run();
  const newId = result.meta?.last_row_id ?? null;
  if (newId) await syncTransfer(env.DB, newId, customer, null);
  return json({ ok: true, id: newId }, 201);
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
  const prev = await env.DB.prepare("SELECT transfer_done, notes, documents_with, documents_with_name, documents_with_number, purchase_from_name, purchase_from_phone, docs_given_to_name, docs_given_to_phone, docs_given_to_type, documents_note FROM customers WHERE id = ?").bind(id).first();
  // Delivery Note form Purchase From / Documents Given To / Documents With
  // nahi bhejta — blank aaye to purana value rakho, Transfer/Costing se
  // set kiya hua wipe na ho.
  if (prev) {
    for (const k of ["purchase_from_name","purchase_from_phone","docs_given_to_name",
                     "docs_given_to_phone","docs_given_to_type","documents_note"])
      if (!customer[k] && prev[k]) customer[k] = prev[k];
  }
  if (!customer.documents_with && prev) {
    customer.documents_with = prev.documents_with || "";
    if (!customer.documents_with_name) customer.documents_with_name = prev.documents_with_name || "";
    if (!customer.documents_with_number) customer.documents_with_number = prev.documents_with_number || "";
  }
  const result = await env.DB.prepare(
    `UPDATE customers SET ${COLS.map((k) => k + " = ?").join(", ")}, updated_at = datetime('now') WHERE id = ?`
  ).bind(...COLS.map((k) => customer[k]), id).run();
  if (!(result.meta?.changes ?? 0)) return json({ error: "Customer not found." }, 404);
  await syncTransfer(env.DB, id, customer, prev ? prev.transfer_done : null, prev ? prev.notes : undefined);
  return json({ ok: true, id });
}

export async function onRequestDelete({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid customer id." }, 400);
  await ensureTable(env.DB);
  await env.DB.prepare("DELETE FROM transfers WHERE customer_id = ?").bind(id).run();
  const result = await env.DB.prepare("DELETE FROM customers WHERE id = ?").bind(id).run();
  if (!(result.meta?.changes ?? 0)) return json({ error: "Customer not found." }, 404);
  return json({ ok: true, deleted: 1 });
}
