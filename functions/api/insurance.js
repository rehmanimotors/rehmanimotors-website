import { adminOk as sharedAdminOk } from "./_admin-auth.js";
import { once } from "./_schema.js";
// /api/insurance — PRIVATE standalone insurance-expiry records. Admin only.
// For people who did NOT buy a car from Rehmani Motors but want insurance
// renewal reminders. Customers who bought a car keep insurance_expiry in
// Customer Records; the admin Insurance tab merges both lists for display.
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
async function ensureTableRaw(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS insurance_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      car_number TEXT NOT NULL DEFAULT '',
      car_model TEXT NOT NULL DEFAULT '',
      insurance_expiry TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')))`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_insurance_expiry
      ON insurance_records (insurance_expiry)`),
  ]);
}
function cleanPhone(v) {
  let d = String(v || "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return d;
}
function validDate(v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v || "")) return false;
  const d = new Date(v + "T00:00:00Z");
  return !isNaN(d) && d.toISOString().slice(0, 10) === v;
}
function parseBody(body) {
  const s = (k, max = 300) => String(body[k] ?? "").trim().slice(0, max);
  const r = {
    name: s("name", 120),
    phone: cleanPhone(body.phone),
    car_number: s("car_number", 20).toUpperCase().replace(/\s+/g, ""),
    car_model: s("car_model", 160),
    insurance_expiry: s("insurance_expiry", 10),
    notes: s("notes", 1000),
  };
  if (!r.name) return { error: "Customer name is required." };
  if (r.phone && !/^[6-9]\d{9}$/.test(r.phone))
    return { error: "Enter a valid 10-digit mobile/WhatsApp number, or leave it blank." };
  if (!validDate(r.insurance_expiry))
    return { error: "Insurance expiry date sahi select karo (Day, Month, Year teeno)." };
  return { record: r };
}
async function readJson(request) {
  const text = await request.text();
  if (text.length > 20000) throw new Error("too large");
  const body = JSON.parse(text || "{}");
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("bad");
  return body;
}
const COLS = ["name","phone","car_number","car_model","insurance_expiry","notes"];

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  await ensureTable(env.DB);
  const { results } = await env.DB.prepare(
    `SELECT id, ${COLS.join(", ")}, created_at, updated_at FROM insurance_records
     ORDER BY insurance_expiry ASC, id DESC LIMIT 1000`).all();
  return json({ insurance: results || [] });
}
export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  let body;
  try { body = await readJson(request); } catch { return json({ error: "Invalid request." }, 400); }
  const { record, error } = parseBody(body);
  if (error) return json({ error }, 400);
  await ensureTable(env.DB);
  // Duplicate prevention: same person updates latest record, older removed.
  {
    const { results } = await env.DB.prepare(
      `SELECT id FROM insurance_records WHERE (? <> '' AND phone = ?) OR (? = '' AND lower(trim(name)) = lower(trim(?)) AND insurance_expiry = ?) ORDER BY updated_at DESC, id DESC`
    ).bind(record.phone, record.phone, record.phone, record.name, record.insurance_expiry).all();
    if (results && results.length) {
      const keepId = results[0].id;
      await env.DB.prepare(
        `UPDATE insurance_records SET ${COLS.map(k => k + " = ?").join(", ")},
         updated_at = datetime('now') WHERE id = ?`
      ).bind(...COLS.map(k => record[k]), keepId).run();
      for (const dup of results.slice(1))
        await env.DB.prepare("DELETE FROM insurance_records WHERE id = ?").bind(dup.id).run();
      return json({ ok: true, id: keepId, updated: true, duplicatesRemoved: results.length - 1 });
    }
  }
  const r = await env.DB.prepare(
    `INSERT INTO insurance_records (${COLS.join(", ")}) VALUES (${COLS.map(() => "?").join(", ")})`
  ).bind(...COLS.map(k => record[k])).run();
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
  const { record, error } = parseBody(body);
  if (error) return json({ error }, 400);
  await ensureTable(env.DB);
  const r = await env.DB.prepare(
    `UPDATE insurance_records SET ${COLS.map(k => k + " = ?").join(", ")},
     updated_at = datetime('now') WHERE id = ?`
  ).bind(...COLS.map(k => record[k]), id).run();
  if (!(r.meta?.changes ?? 0)) return json({ error: "Record not found." }, 404);
  return json({ ok: true, id });
}
export async function onRequestDelete({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid id." }, 400);
  await ensureTable(env.DB);
  const r = await env.DB.prepare("DELETE FROM insurance_records WHERE id = ?").bind(id).run();
  if (!(r.meta?.changes ?? 0)) return json({ error: "Record not found." }, 404);
  return json({ ok: true, deleted: 1 });
}
// Speed: schema ensure once per warm isolate, not every request.
const ensureTable = once(ensureTableRaw);
