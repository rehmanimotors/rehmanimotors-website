// Cloudflare Pages Function: /api/listings
// GET                -> {listings:[approved dealer listings]} (public shape,
//                       same fields as a DEALER_CARS entry in cars.js)
// GET ?mine=1        -> dealer's own listings incl. pending/rejected (session)
// POST {car fields}  -> dealer submits a car; stored as status "pending"
//                       until Rehmani Motors approves it in dealer-admin.
// POST {action:"delete", id} -> dealer deletes their own listing.
//
// Photos are stored as data URLs in D1 (max 4, each <= 250 KB decoded,
// jpeg/png/webp only) — no separate file storage is set up yet.
// All SQL is parameterized; every field is validated and length-capped.

const SESSION_COOKIE = "rm_session";
const MAX_BODY_BYTES = 1500000; // 4 photos x 250 KB, base64-inflated, + fields
const MAX_PHOTOS = 4;
const MAX_PHOTO_BYTES = 250 * 1024;
const MAX_LISTINGS_PER_DEALER = 50;
const FUELS = ["Petrol", "Diesel", "CNG", "Electric", "Hybrid"];
const TRANSMISSIONS = ["Manual", "Automatic", "AMT", "CVT", "DCT", "IMT"];
const SERVICE_HISTORIES = ["full", "partial", "none", ""];
const BODY_TYPES = ["Hatchback", "Sedan", "SUV", "MUV", "MPV", "Coupe", "Convertible", "Pickup", "Van", ""];

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

async function ensureTables(db) {
  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        role TEXT NOT NULL CHECK (role IN ('customer','dealer')),
        name TEXT NOT NULL,
        mobile TEXT NOT NULL,
        email TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        salt TEXT NOT NULL,
        dealership_name TEXT,
        area TEXT,
        city TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(role, email)
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        role TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS dealer_listings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        dealer_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        year INTEGER NOT NULL,
        variant TEXT,
        fuel TEXT NOT NULL,
        transmission TEXT NOT NULL,
        km INTEGER NOT NULL,
        owner_count INTEGER NOT NULL,
        price_rupees INTEGER NOT NULL,
        location TEXT NOT NULL,
        service_history TEXT,
        description TEXT,
        seats INTEGER,
        body_type TEXT,
        photos_json TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'pending',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    ),
  ]);
}

function cleanText(v, maxLen) {
  return String(v ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, maxLen);
}

function originOk(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function currentDealer(db, request) {
  const cookie = request.headers.get("Cookie") || "";
  let token = "";
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) token = rest.join("=").trim();
  }
  if (!token || token.length > 200) return null;
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT u.id, u.role, u.name, u.mobile, u.email, u.dealership_name, u.area, u.city,
              s.expires_at AS session_expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .bind(tokenHash)
    .first();
  if (!row || row.role !== "dealer") return null;
  if (row.session_expires_at <= Math.floor(Date.now() / 1000)) {
    await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  return row;
}

// Public shape mirrors a DEALER_CARS entry (see cars.js / app.js dealerCar()).
// `statusOverride` lets the public list say "available" while the dealer's
// own list shows the real moderation status (pending/approved/rejected).
function shapeListing(row, statusOverride) {
  let photos = [];
  try {
    const parsed = JSON.parse(row.photos_json || "[]");
    if (Array.isArray(parsed)) {
      photos = parsed.filter(
        (p) => typeof p === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(p)
      );
    }
  } catch {}
  return {
    id: `dealer-${row.id}`,
    dealerName: row.dealership_name || "",
    dealerArea: row.area || "",
    title: row.title,
    year: row.year,
    variant: row.variant || "",
    fuel: row.fuel,
    transmission: row.transmission,
    km: row.km,
    ownerCount: row.owner_count,
    priceRupees: row.price_rupees,
    location: row.location,
    serviceHistory: row.service_history || "",
    verified: false,
    dealerType: "dealer",
    dealerPhone: row.dealer_phone || "",
    photo: photos[0] || null,
    photos,
    videoUrl: "",
    description: row.description || "",
    status: statusOverride || row.status,
    seats: row.seats ?? null,
    bodyType: row.body_type || "",
  };
}

const LISTING_SELECT = `
  SELECT l.*, u.dealership_name AS dealership_name, u.area AS area, u.city AS city, u.mobile AS dealer_phone
  FROM dealer_listings l JOIN users u ON u.id = l.dealer_id`;

export async function onRequestGet({ env, request }) {
  if (!env.DB) return json({ listings: [] }, 503);
  await ensureTables(env.DB);
  const mine = new URL(request.url).searchParams.get("mine") === "1";

  if (mine) {
    const dealer = await currentDealer(env.DB, request);
    if (!dealer) return json({ error: "Please log in as a dealer." }, 401);
    const { results } = await env.DB
      .prepare(`${LISTING_SELECT} WHERE l.dealer_id = ? ORDER BY l.id DESC LIMIT 100`)
      .bind(dealer.id)
      .all();
    return json({ listings: (results || []).map((r) => shapeListing(r)) });
  }

  const { results } = await env.DB
    .prepare(`${LISTING_SELECT} WHERE l.status = 'approved' ORDER BY l.id DESC LIMIT 100`)
    .all();
  return json({ listings: (results || []).map((r) => shapeListing(r, "available")) });
}

function intInRange(v, min, max) {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

function pickEnum(v, allowed) {
  const text = cleanText(v, 30);
  const match = allowed.find((a) => a.toLowerCase() === text.toLowerCase());
  return match === undefined ? null : match;
}

function validatePhotos(photos) {
  if (photos === undefined || photos === null) return { photos: [] };
  if (!Array.isArray(photos) || photos.length > MAX_PHOTOS) {
    return { error: `Please add at most ${MAX_PHOTOS} photos.` };
  }
  for (const p of photos) {
    if (typeof p !== "string") return { error: "One of the photos is not valid." };
    const m = p.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!m) return { error: "Photos must be JPG, PNG or WebP images." };
    const approxBytes = Math.floor((m[2].length * 3) / 4);
    if (approxBytes > MAX_PHOTO_BYTES) {
      return { error: "Each photo must be 250 KB or smaller after compression." };
    }
  }
  return { photos };
}

async function handleCreate(db, dealer, body) {
  const title = cleanText(body.title, 100);
  const variant = cleanText(body.variant, 60);
  const location = cleanText(body.location, 80);
  const description = cleanText(body.description, 1000);
  const maxYear = new Date().getFullYear() + 1;
  const year = intInRange(body.year, 1990, maxYear);
  const km = intInRange(body.km, 0, 1000000);
  const ownerCount = intInRange(body.ownerCount, 1, 10);
  const priceRupees = intInRange(body.priceRupees, 5000, 100000000);
  const seats =
    body.seats === undefined || body.seats === null || body.seats === ""
      ? null
      : intInRange(body.seats, 2, 12);
  const fuel = pickEnum(body.fuel, FUELS);
  const transmission = pickEnum(body.transmission, TRANSMISSIONS);
  const serviceHistory = pickEnum(body.serviceHistory ?? "", SERVICE_HISTORIES);
  const bodyType = pickEnum(body.bodyType ?? "", BODY_TYPES);

  if (title.length < 3) return json({ error: "Please enter the car name (make and model)." }, 400);
  if (year === null) return json({ error: "Please enter a valid year." }, 400);
  if (!fuel) return json({ error: "Please select the fuel type." }, 400);
  if (!transmission) return json({ error: "Please select the transmission." }, 400);
  if (km === null) return json({ error: "Please enter valid kilometres driven." }, 400);
  if (ownerCount === null) return json({ error: "Please enter the owner count (1, 2, 3...)." }, 400);
  if (priceRupees === null) return json({ error: "Please enter a valid price in rupees." }, 400);
  if (location.length < 2) return json({ error: "Please enter where the car can be seen." }, 400);
  if (serviceHistory === null) return json({ error: "Please select the service history." }, 400);
  if (bodyType === null) return json({ error: "Please select a valid body type." }, 400);
  if (body.seats !== undefined && body.seats !== null && body.seats !== "" && seats === null) {
    return json({ error: "Please enter valid seats (2 to 12)." }, 400);
  }

  const photoCheck = validatePhotos(body.photos);
  if (photoCheck.error) return json({ error: photoCheck.error }, 400);

  const countRow = await db
    .prepare("SELECT COUNT(*) AS n FROM dealer_listings WHERE dealer_id = ?")
    .bind(dealer.id)
    .first();
  if (countRow && countRow.n >= MAX_LISTINGS_PER_DEALER) {
    return json(
      { error: "Listing limit reached. Please delete an old listing or contact Rehmani Motors." },
      429
    );
  }

  const result = await db
    .prepare(
      `INSERT INTO dealer_listings
         (dealer_id, title, year, variant, fuel, transmission, km, owner_count,
          price_rupees, location, service_history, description, seats, body_type,
          photos_json, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
    )
    .bind(
      dealer.id,
      title,
      year,
      variant || null,
      fuel,
      transmission,
      km,
      ownerCount,
      priceRupees,
      location,
      serviceHistory || null,
      description || null,
      seats,
      bodyType || null,
      JSON.stringify(photoCheck.photos)
    )
    .run();

  return json(
    { listing: { id: `dealer-${result.meta?.last_row_id}`, status: "pending" } },
    201
  );
}

async function handleDelete(db, dealer, body) {
  const raw = String(body.id ?? "").trim();
  const numeric = raw.startsWith("dealer-") ? raw.slice("dealer-".length) : raw;
  const id = Number(numeric);
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid listing." }, 400);
  const result = await db
    .prepare("DELETE FROM dealer_listings WHERE id = ? AND dealer_id = ?")
    .bind(id, dealer.id)
    .run();
  if (!(result.meta?.changes ?? 0)) return json({ error: "Listing not found." }, 404);
  return json({ ok: true });
}

export async function onRequestPost({ env, request }) {
  if (!env.DB) return json({ error: "Listings are not set up yet. Please try again later." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  const len = Number(request.headers.get("content-length") || 0);
  if (len > MAX_BODY_BYTES) {
    return json({ error: "Photos are too large. Please use smaller photos." }, 413);
  }
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    return json({ error: "Photos are too large. Please use smaller photos." }, 413);
  }
  let body;
  try {
    body = JSON.parse(text || "{}");
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ error: "Invalid request." }, 400);
  }

  await ensureTables(env.DB);
  const dealer = await currentDealer(env.DB, request);
  if (!dealer) return json({ error: "Please log in as a dealer." }, 401);

  if (body.action === "delete") return handleDelete(env.DB, dealer, body);
  if (body.action && body.action !== "create") {
    return json({ error: "Invalid request." }, 400);
  }
  return handleCreate(env.DB, dealer, body);
}
