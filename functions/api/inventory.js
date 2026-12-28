// /api/inventory — admin-managed inventory.
// Public GET (no key): only available admin-added cars + hidden static ids.
// Admin GET ?admin=1 and all writes: x-admin-key required (same as leads).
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
async function ensureTables(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS inventory_cars (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL, year TEXT NOT NULL DEFAULT '',
      fuel TEXT NOT NULL DEFAULT '', transmission TEXT NOT NULL DEFAULT '',
      km TEXT NOT NULL DEFAULT '', owner TEXT NOT NULL DEFAULT '',
      price INTEGER NOT NULL DEFAULT 0, location TEXT NOT NULL DEFAULT 'BKC, Mumbai',
      service_history TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
      photos TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'available',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS car_status (
      car_id TEXT PRIMARY KEY, status TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')))`),
  ]);
}
const STATUSES = ["available", "sold", "archived"];
function parseCar(body) {
  const s = (k, max = 300) => String(body[k] ?? "").trim().slice(0, max);
  const photos = Array.isArray(body.photos) ? body.photos.slice(0, 6) : [];
  for (const p of photos) {
    if (typeof p !== "string" || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p))
      return { error: "One photo is not a valid image." };
    if (p.length > 700000) return { error: "A photo is too large. Please use smaller photos." };
  }
  if (photos.join("").length > 3000000) return { error: "Photos are too large together. Use fewer/smaller photos." };
  const price = Math.round(Number(String(body.price ?? "").replace(/[^\d.]/g, "")) || 0);
  const c = {
    name: s("name", 140), year: s("year", 4), fuel: s("fuel", 40),
    transmission: s("transmission", 40), km: s("km", 40), owner: s("owner", 40),
    price, location: s("location", 80) || "BKC, Mumbai",
    service_history: ["full", "partial", "none"].includes(body.service_history) ? body.service_history : "",
    description: s("description", 1500), photos: JSON.stringify(photos),
    status: STATUSES.includes(body.status) ? body.status : "available",
  };
  if (!c.name) return { error: "Car name is required." };
  if (c.year && !/^(19|20)\d{2}$/.test(c.year)) return { error: "Year must be like 2019." };
  if (!(c.price > 0)) return { error: "Enter the price in rupees, e.g. 349000." };
  return { car: c };
}
function publicCar(r) {
  let photos = [];
  try { photos = JSON.parse(r.photos || "[]"); } catch {}
  return { id: r.slug, dbId: r.id, name: r.name, year: r.year, fuel: r.fuel,
    transmission: r.transmission, km: r.km, owner: r.owner, price: r.price,
    location: r.location, serviceHistory: r.service_history,
    description: r.description, photos, status: r.status,
    dealerName: "Rehmani Motors", dealerArea: r.location, dealerType: "own", freshArrival: true };
}
async function readJson(request, max = 3500000) {
  const text = await request.text();
  if (text.length > max) throw new Error("too large");
  const body = JSON.parse(text || "{}");
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("bad");
  return body;
}
const COLS = ["name","year","fuel","transmission","km","owner","price","location","service_history","description","photos","status"];

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  const admin = new URL(request.url).searchParams.get("admin") === "1";
  if (admin && !(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  await ensureTables(env.DB);
  const statuses = await env.DB.prepare("SELECT car_id, status FROM car_status").all();
  const statusMap = {};
  (statuses.results || []).forEach(r => { statusMap[r.car_id] = r.status; });
  if (admin) {
    const { results } = await env.DB.prepare(
      "SELECT * FROM inventory_cars ORDER BY id DESC LIMIT 500").all();
    return json({ cars: (results || []).map(publicCar), statuses: statusMap });
  }
  const { results } = await env.DB.prepare(
    "SELECT * FROM inventory_cars WHERE status = 'available' ORDER BY id DESC LIMIT 500").all();
  const hidden = Object.keys(statusMap).filter(id => statusMap[id] !== "available");
  return json({ cars: (results || []).map(publicCar), hidden });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  let body;
  try { body = await readJson(request); } catch { return json({ error: "Invalid or too-large request." }, 400); }
  await ensureTables(env.DB);
  // Static-car status override: { action:"status", carId, status }
  if (body.action === "status") {
    const carId = String(body.carId || "").trim().slice(0, 80);
    if (!/^[a-z0-9-]+$/i.test(carId) || !STATUSES.includes(body.status))
      return json({ error: "Invalid car or status." }, 400);
    if (body.status === "available") {
      await env.DB.prepare("DELETE FROM car_status WHERE car_id = ?").bind(carId).run();
    } else {
      await env.DB.prepare(
        "INSERT INTO car_status (car_id, status, updated_at) VALUES (?, ?, datetime('now')) " +
        "ON CONFLICT(car_id) DO UPDATE SET status = excluded.status, updated_at = datetime('now')"
      ).bind(carId, body.status).run();
    }
    return json({ ok: true, carId, status: body.status });
  }
  const { car, error } = parseCar(body);
  if (error) return json({ error }, 400);
  const base = (car.name + "-" + car.year).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "car";
  const slug = "inv-" + base + "-" + Date.now().toString(36);
  const result = await env.DB.prepare(
    `INSERT INTO inventory_cars (slug, ${COLS.join(", ")}) VALUES (?, ${COLS.map(() => "?").join(", ")})`
  ).bind(slug, ...COLS.map(k => car[k])).run();
  return json({ ok: true, id: result.meta?.last_row_id ?? null, slug }, 201);
}

export async function onRequestPatch({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid car id." }, 400);
  let body;
  try { body = await readJson(request); } catch { return json({ error: "Invalid or too-large request." }, 400); }
  await ensureTables(env.DB);
  if (body.action === "status") {
    if (!STATUSES.includes(body.status)) return json({ error: "Invalid status." }, 400);
    const r = await env.DB.prepare(
      "UPDATE inventory_cars SET status = ?, updated_at = datetime('now') WHERE id = ?"
    ).bind(body.status, id).run();
    if (!(r.meta?.changes ?? 0)) return json({ error: "Car not found." }, 404);
    return json({ ok: true, id, status: body.status });
  }
  const { car, error } = parseCar(body);
  if (error) return json({ error }, 400);
  const r = await env.DB.prepare(
    `UPDATE inventory_cars SET ${COLS.map(k => k + " = ?").join(", ")}, updated_at = datetime('now') WHERE id = ?`
  ).bind(...COLS.map(k => car[k]), id).run();
  if (!(r.meta?.changes ?? 0)) return json({ error: "Car not found." }, 404);
  return json({ ok: true, id });
}

export async function onRequestDelete({ request, env }) {
  if (!env.DB) return json({ error: "Storage is not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!(await adminOk(request, env))) return json({ error: "Unauthorized" }, 401);
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid car id." }, 400);
  await ensureTables(env.DB);
  const r = await env.DB.prepare("DELETE FROM inventory_cars WHERE id = ?").bind(id).run();
  if (!(r.meta?.changes ?? 0)) return json({ error: "Car not found." }, 404);
  return json({ ok: true, deleted: 1 });
}
