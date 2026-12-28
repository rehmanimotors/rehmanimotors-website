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
    db.prepare(`CREATE TABLE IF NOT EXISTS transfers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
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
  };
  if (!t.car_number && !t.car_name && !t.customer_name)
    return { error: "Car number, car name ya customer name — kuch to bharo." };
  if (t.customer_phone && !/^[6-9]\d{9}$/.test(t.customer_phone))
    return { error: "Enter a valid 10-digit mobile number, or leave it blank." };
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
  "docs_to_take","docs_to_give","sale_date","submitted_date","done_date","notes"];

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  await ensureTable(env.DB);
  const { results } = await env.DB.prepare(
    `SELECT id, ${COLS.join(", ")}, created_at, updated_at FROM transfers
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
  const r = await env.DB.prepare(
    `INSERT INTO transfers (${COLS.join(", ")}) VALUES (${COLS.map(() => "?").join(", ")})`
  ).bind(...COLS.map(k => transfer[k])).run();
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
