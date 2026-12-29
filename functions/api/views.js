import { once } from "./_schema.js";
// Cloudflare Pages Function: /api/views
// GET  -> { views: { carId: count, ... } }  real stored counts from D1 (binding: DB)
// POST { carId } -> increment that car's view count by 1, once per visitor per car per day
//                   (guarded by a cookie set here), returns { carId, views, counted }
//
// View rule: a view is counted when a visitor taps a car card/photo on the
// website to open that car's detail view. Counts start at 0 and are never
// seeded or faked.

// Rehmani cars use plain slugs; partner-dealer cars use "dealer-" prefixed
// slugs and the list grows over time, so ids are validated by pattern
// instead of a fixed list. The pattern is deliberately strict (lowercase
// slug, 3-64 chars, no leading/trailing/double hyphens) to reject abuse.
const CAR_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
function isValidCarId(id) {
  return typeof id === "string" && id.length >= 3 && id.length <= 64 && CAR_ID_PATTERN.test(id);
}

function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

async function ensureTableRaw(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS car_views (
        car_id TEXT PRIMARY KEY,
        views INTEGER NOT NULL DEFAULT 0
      )`
    )
    .run();
}

function viewedToday(request, carId) {
  const cookie = request.headers.get("Cookie") || "";
  const today = new Date().toISOString().slice(0, 10); // UTC date
  const name = `rm_view_${carId}=${today}`;
  return cookie.split(";").some((part) => part.trim() === name);
}

export async function onRequestGet({ env }) {
  if (!env.DB) return json({ error: "View storage is not set up yet.", views: {} }, 503);
  await ensureTable(env.DB);
  const { results } = await env.DB
    .prepare("SELECT car_id, views FROM car_views")
    .all();
  const views = {};
  for (const row of results || []) {
    if (isValidCarId(row.car_id)) views[row.car_id] = row.views;
  }
  return json({ views });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "View storage is not set up yet." }, 503);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  const carId = String(body.carId || "");
  if (!isValidCarId(carId)) return json({ error: "Unknown car." }, 400);

  await ensureTable(env.DB);

  if (viewedToday(request, carId)) {
    const row = await env.DB
      .prepare("SELECT views FROM car_views WHERE car_id = ?")
      .bind(carId)
      .first();
    return json({ carId, views: row ? row.views : 0, counted: false });
  }

  await env.DB
    .prepare(
      `INSERT INTO car_views (car_id, views) VALUES (?, 1)
       ON CONFLICT(car_id) DO UPDATE SET views = views + 1`
    )
    .bind(carId)
    .run();

  const row = await env.DB
    .prepare("SELECT views FROM car_views WHERE car_id = ?")
    .bind(carId)
    .first();

  const today = new Date().toISOString().slice(0, 10);
  const secondsLeftToday = 86400 - Math.floor((Date.now() / 1000) % 86400);
  return json(
    { carId, views: row ? row.views : 1, counted: true },
    200,
    {
      "Set-Cookie":
        `rm_view_${carId}=${today}; Path=/; Max-Age=${secondsLeftToday}; SameSite=Lax; Secure`,
    }
  );
}
// Speed: schema ensure once per warm isolate, not every request.
const ensureTable = once(ensureTableRaw);
