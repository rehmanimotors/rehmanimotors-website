import { adminOk as sharedAdminOk } from "./_admin-auth.js";
import { once } from "./_schema.js";
// /api/token-receipts — PRIVATE Token Amount Receipts. Admin only.
// Token booking receipts: vehicle inspected by customer, token amount
// strictly non-refundable (terms are printed on the receipt image).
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
    db.prepare(`CREATE TABLE IF NOT EXISTS token_receipts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      receipt_no TEXT NOT NULL DEFAULT '',
      receipt_date TEXT NOT NULL DEFAULT '',
      customer_name TEXT NOT NULL DEFAULT '',
      mobile TEXT NOT NULL DEFAULT '',
      vehicle TEXT NOT NULL DEFAULT '',
      reg_no TEXT NOT NULL DEFAULT '',
      total_price INTEGER NOT NULL DEFAULT 0,
      token_amount INTEGER NOT NULL DEFAULT 0,
      balance_amount INTEGER NOT NULL DEFAULT 0,
      amount_words TEXT NOT NULL DEFAULT '',
      payment_mode TEXT NOT NULL DEFAULT 'Cash',
      balance_date TEXT NOT NULL DEFAULT '',
      remarks TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')))`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_token_receipts_date ON token_receipts (receipt_date, id)`),
  ]);
}
function validDate(v) {
  if (!v) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + "T00:00:00Z");
  return !isNaN(d) && d.toISOString().slice(0, 10) === v;
}
const MODES = ["Cash", "UPI", "Bank Transfer", "Cheque"];
function amount(v) {
  const n = Math.round(Number(String(v ?? "").replace(/[₹,\s]/g, "")));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 100000000) : 0;
}
function parseBody(body) {
  const s = (k, max = 300) => String(body[k] ?? "").trim().slice(0, max);
  const t = {
    receipt_no: s("receipt_no", 40).toUpperCase(),
    receipt_date: s("receipt_date", 10),
    customer_name: s("customer_name", 120),
    mobile: s("mobile", 15).replace(/[^\d+]/g, ""),
    vehicle: s("vehicle", 160),
    reg_no: s("reg_no", 20).toUpperCase().replace(/\s+/g, ""),
    total_price: amount(body.total_price),
    token_amount: amount(body.token_amount),
    balance_amount: amount(body.balance_amount),
    amount_words: s("amount_words", 300),
    payment_mode: MODES.includes(body.payment_mode) ? body.payment_mode : "Cash",
    balance_date: s("balance_date", 10),
    remarks: s("remarks", 1000),
  };
  if (!t.customer_name) return { error: "Customer name bharna zaroori hai." };
  if (!t.vehicle) return { error: "Vehicle (make / model / year) bharna zaroori hai." };
  if (!t.token_amount) return { error: "Token amount bharna zaroori hai." };
  if (t.total_price && t.token_amount > t.total_price)
    return { error: "Token amount total price se zyada nahi ho sakta." };
  if (t.total_price && !body.balance_amount)
    t.balance_amount = Math.max(t.total_price - t.token_amount, 0);
  const mob = t.mobile.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
  if (mob && !/^[6-9]\d{9}$/.test(mob))
    return { error: "Mobile number 10-digit sahi daalo, ya blank chhod do." };
  t.mobile = mob;
  if (!validDate(t.receipt_date)) return { error: "Receipt date sahi select karo (Day, Month, Year)." };
  if (!validDate(t.balance_date)) return { error: "Balance / delivery date sahi select karo, ya blank chhod do." };
  return { receipt: t };
}
async function readJson(request) {
  const text = await request.text();
  if (text.length > 20000) throw new Error("too large");
  const body = JSON.parse(text || "{}");
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("bad");
  return body;
}
const COLS = ["receipt_no","receipt_date","customer_name","mobile","vehicle","reg_no",
  "total_price","token_amount","balance_amount","amount_words","payment_mode",
  "balance_date","remarks"];

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  await ensureTable(env.DB);
  const { results } = await env.DB.prepare(
    `SELECT id, ${COLS.join(", ")}, created_at, updated_at FROM token_receipts
     ORDER BY id DESC LIMIT 1000`).all();
  return json({ receipts: results || [] });
}
export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  let body;
  try { body = await readJson(request); } catch { return json({ error: "Invalid request." }, 400); }
  const { receipt, error } = parseBody(body);
  if (error) return json({ error }, 400);
  await ensureTable(env.DB);
  const r = await env.DB.prepare(
    `INSERT INTO token_receipts (${COLS.join(", ")}) VALUES (${COLS.map(() => "?").join(", ")})`
  ).bind(...COLS.map(k => receipt[k])).run();
  const id = r.meta?.last_row_id ?? null;
  // Auto receipt series jab Zeb ne number blank chhoda ho: RM-YYYY-001
  let receiptNo = receipt.receipt_no;
  if (!receiptNo && id) {
    const year = (receipt.receipt_date || new Date().toISOString()).slice(0, 4);
    receiptNo = "RM-" + year + "-" + String(id).padStart(3, "0");
    await env.DB.prepare("UPDATE token_receipts SET receipt_no = ? WHERE id = ?")
      .bind(receiptNo, id).run();
  }
  return json({ ok: true, id, receipt_no: receiptNo }, 201);
}
export async function onRequestPatch({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid id." }, 400);
  let body;
  try { body = await readJson(request); } catch { return json({ error: "Invalid request." }, 400); }
  const { receipt, error } = parseBody(body);
  if (error) return json({ error }, 400);
  await ensureTable(env.DB);
  if (!receipt.receipt_no) {
    const prev = await env.DB.prepare("SELECT receipt_no FROM token_receipts WHERE id = ?").bind(id).first();
    receipt.receipt_no = prev ? prev.receipt_no : "";
  }
  const r = await env.DB.prepare(
    `UPDATE token_receipts SET ${COLS.map(k => k + " = ?").join(", ")},
       updated_at = datetime('now') WHERE id = ?`
  ).bind(...COLS.map(k => receipt[k]), id).run();
  if (!(r.meta?.changes ?? 0)) return json({ error: "Receipt not found." }, 404);
  return json({ ok: true, id, receipt_no: receipt.receipt_no });
}
export async function onRequestDelete({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid id." }, 400);
  await ensureTable(env.DB);
  const r = await env.DB.prepare("DELETE FROM token_receipts WHERE id = ?").bind(id).run();
  if (!(r.meta?.changes ?? 0)) return json({ error: "Receipt not found." }, 404);
  return json({ ok: true, deleted: 1 });
}
// Speed: schema ensure once per warm isolate, not every request.
const ensureTable = once(ensureTableRaw);
