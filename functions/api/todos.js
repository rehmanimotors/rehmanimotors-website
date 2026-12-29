import { adminOk as sharedAdminOk } from "./_admin-auth.js";
import { once } from "./_schema.js";
// /api/todos — PRIVATE team To-Do list. Admin only (single admin login;
// assignee is a name, so Zeb/Hannan/team can all add + assign tasks).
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
    db.prepare(`CREATE TABLE IF NOT EXISTS todos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      assigned_to TEXT NOT NULL DEFAULT 'Zeb',
      tagged TEXT NOT NULL DEFAULT '',
      due_date TEXT NOT NULL DEFAULT '',
      due_time TEXT NOT NULL DEFAULT '',
      priority TEXT NOT NULL DEFAULT 'normal',
      notes TEXT NOT NULL DEFAULT '',
      done INTEGER NOT NULL DEFAULT 0,
      done_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')))`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_todos_done_due ON todos (done, due_date)`),
  ]);
}
function validDate(v) {
  if (!v) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + "T00:00:00Z");
  return !isNaN(d) && d.toISOString().slice(0, 10) === v;
}
const PRIORITIES = ["low", "normal", "high", "urgent"];
function parseBody(body) {
  const s = (k, max = 300) => String(body[k] ?? "").trim().slice(0, max);
  const t = {
    title: s("title", 300),
    assigned_to: s("assigned_to", 80) || "Zeb",
    tagged: s("tagged", 120).replace(/^@+/, ""),
    due_date: s("due_date", 10),
    due_time: s("due_time", 5),
    priority: PRIORITIES.includes(body.priority) ? body.priority : "normal",
    notes: s("notes", 1500),
    done: (body.done === true || body.done === 1 || body.done === "1") ? 1 : 0,
  };
  if (!t.title) return { error: "Kaam kya hai, wo likho (title zaroori hai)." };
  if (!validDate(t.due_date)) return { error: "Due date sahi select karo (Day, Month, Year), ya blank chhod do." };
  if (t.due_time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(t.due_time))
    return { error: "Due time sahi daalo (HH:MM), ya blank chhod do." };
  return { todo: t };
}
async function readJson(request) {
  const text = await request.text();
  if (text.length > 20000) throw new Error("too large");
  const body = JSON.parse(text || "{}");
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("bad");
  return body;
}
const COLS = ["title","assigned_to","tagged","due_date","due_time","priority","notes","done"];

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  await ensureTable(env.DB);
  const { results } = await env.DB.prepare(
    `SELECT id, ${COLS.join(", ")}, done_at, created_at, updated_at FROM todos
     ORDER BY done ASC,
       CASE WHEN due_date = '' THEN 1 ELSE 0 END, due_date ASC, due_time ASC,
       CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
       id DESC LIMIT 1000`).all();
  return json({ todos: results || [] });
}
export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  let body;
  try { body = await readJson(request); } catch { return json({ error: "Invalid request." }, 400); }
  const { todo, error } = parseBody(body);
  if (error) return json({ error }, 400);
  await ensureTable(env.DB);
  const r = await env.DB.prepare(
    `INSERT INTO todos (${COLS.join(", ")}, done_at) VALUES (${COLS.map(() => "?").join(", ")},
      CASE WHEN ? = 1 THEN datetime('now') ELSE '' END)`
  ).bind(...COLS.map(k => todo[k]), todo.done).run();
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
  await ensureTable(env.DB);
  // Quick checkmark toggle: { toggle_done: true }
  if (body.toggle_done === true) {
    const r = await env.DB.prepare(
      `UPDATE todos SET done = CASE WHEN done = 1 THEN 0 ELSE 1 END,
         done_at = CASE WHEN done = 1 THEN '' ELSE datetime('now') END,
         updated_at = datetime('now') WHERE id = ?`).bind(id).run();
    if (!(r.meta?.changes ?? 0)) return json({ error: "Task not found." }, 404);
    const row = await env.DB.prepare("SELECT done FROM todos WHERE id = ?").bind(id).first();
    return json({ ok: true, id, done: row ? row.done : null });
  }
  const { todo, error } = parseBody(body);
  if (error) return json({ error }, 400);
  const prev = await env.DB.prepare("SELECT done FROM todos WHERE id = ?").bind(id).first();
  const r = await env.DB.prepare(
    `UPDATE todos SET ${COLS.map(k => k + " = ?").join(", ")},
       done_at = CASE WHEN ? = 1 AND ? = 0 THEN datetime('now')
                      WHEN ? = 0 THEN '' ELSE done_at END,
       updated_at = datetime('now') WHERE id = ?`
  ).bind(...COLS.map(k => todo[k]), todo.done, prev ? prev.done : 0, todo.done, id).run();
  if (!(r.meta?.changes ?? 0)) return json({ error: "Task not found." }, 404);
  return json({ ok: true, id });
}
export async function onRequestDelete({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid id." }, 400);
  await ensureTable(env.DB);
  const r = await env.DB.prepare("DELETE FROM todos WHERE id = ?").bind(id).run();
  if (!(r.meta?.changes ?? 0)) return json({ error: "Task not found." }, 404);
  return json({ ok: true, deleted: 1 });
}
// Speed: schema ensure once per warm isolate, not every request.
const ensureTable = once(ensureTableRaw);
