// Cloudflare Pages Function: /api/auth
// POST {action:"register"|"login"|"logout"|"favourite", ...}
// GET  -> {user|null, favourites:[carIds]}   (the "me" check; also served for
//        GET /api/auth/me when routed here — see note in project report)
//
// Security:
// - Passwords: PBKDF2-SHA256 (WebCrypto), 100,000 iterations, random 16-byte
//   salt per user, stored as base64 salt + base64 hash. Never plaintext,
//   never logged.
// - Sessions: 32-byte random token in an HttpOnly/Secure/SameSite=Lax cookie;
//   only the SHA-256 hash of the token is stored in D1, 30-day expiry.
// - Login rate limit: 5 failed attempts per email+role locks login for
//   15 minutes (login_attempts table).
// - All SQL is parameterized. Inputs are length-capped and validated.
// Tables are created with CREATE TABLE IF NOT EXISTS (no migration access).

const SESSION_COOKIE = "rm_session";
const SESSION_MAX_AGE = 30 * 24 * 60 * 60; // 30 days, seconds
const PBKDF2_ITERATIONS = 100000;
const MAX_BODY_BYTES = 16384;
const CAR_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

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
      `CREATE TABLE IF NOT EXISTS favourites (
        user_id INTEGER NOT NULL,
        car_id TEXT NOT NULL,
        PRIMARY KEY (user_id, car_id)
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS login_attempts (
        email TEXT NOT NULL,
        role TEXT NOT NULL,
        fails INTEGER NOT NULL DEFAULT 0,
        locked_until INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (email, role)
      )`
    ),
  ]);
}

// ---------- input helpers ----------

function cleanText(v, maxLen) {
  return String(v ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, maxLen);
}

function cleanMobile(v) {
  let digits = String(v ?? "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

function cleanEmail(v) {
  return String(v ?? "").trim().toLowerCase().slice(0, 254);
}

function isValidEmail(email) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function isValidRole(role) {
  return role === "customer" || role === "dealer";
}

async function readJsonBody(request) {
  const len = Number(request.headers.get("content-length") || 0);
  if (len > MAX_BODY_BYTES) return { error: "Request is too large.", status: 413 };
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return { error: "Request is too large.", status: 413 };
  try {
    const body = JSON.parse(text || "{}");
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return { error: "Invalid request.", status: 400 };
    }
    return { body };
  } catch {
    return { error: "Invalid request.", status: 400 };
  }
}

// CSRF defence-in-depth: SameSite=Lax cookie plus, when an Origin header is
// present, it must be same-origin. Requests without Origin (non-browser)
// are allowed through to the normal auth checks.
function originOk(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

// ---------- crypto helpers ----------

function bytesToBase64(bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function bytesToBase64Url(bytes) {
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hashPassword(password, saltBytes) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: saltBytes, iterations: PBKDF2_ITERATIONS },
    key,
    256
  );
  return new Uint8Array(bits);
}

function timingSafeEqualBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------- session helpers ----------

function sessionTokenFromRequest(request) {
  const cookie = request.headers.get("Cookie") || "";
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) return rest.join("=").trim();
  }
  return "";
}

function sessionCookieHeader(token) {
  return `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${SESSION_MAX_AGE}; HttpOnly; Secure; SameSite=Lax`;
}

function clearCookieHeader() {
  return `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
}

async function createSession(db, userId, role) {
  const token = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await sha256Hex(token);
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE;
  await db
    .prepare("INSERT INTO sessions (token_hash, user_id, role, expires_at) VALUES (?, ?, ?, ?)")
    .bind(tokenHash, userId, role, expiresAt)
    .run();
  return token;
}

async function currentUser(db, request) {
  const token = sessionTokenFromRequest(request);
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
  if (!row) return null;
  if (row.session_expires_at <= Math.floor(Date.now() / 1000)) {
    await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  return row;
}

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    role: row.role,
    name: row.name,
    email: row.email,
    mobile: row.mobile,
    dealershipName: row.dealership_name ?? null,
    area: row.area ?? null,
    city: row.city ?? null,
  };
}

async function favouritesFor(db, userId) {
  const { results } = await db
    .prepare("SELECT car_id FROM favourites WHERE user_id = ? ORDER BY car_id")
    .bind(userId)
    .all();
  return (results || []).map((r) => r.car_id);
}

// ---------- actions ----------

async function handleRegister(db, body) {
  const role = cleanText(body.role, 20);
  const name = cleanText(body.name, 80);
  const mobile = cleanMobile(body.mobile);
  const email = cleanEmail(body.email);
  const password = String(body.password ?? "");
  const dealershipName = cleanText(body.dealershipName, 100);
  const area = cleanText(body.area, 60);
  const city = cleanText(body.city, 60);

  if (!isValidRole(role)) return json({ error: "Please choose customer or dealer." }, 400);
  if (name.length < 2) return json({ error: "Please enter your full name." }, 400);
  if (!/^[6-9]\d{9}$/.test(mobile)) {
    return json({ error: "Please enter a valid 10-digit mobile number." }, 400);
  }
  if (!isValidEmail(email)) return json({ error: "Please enter a valid email address." }, 400);
  if (password.length < 8 || password.length > 128) {
    return json({ error: "Password must be at least 8 characters." }, 400);
  }
  if (role === "dealer") {
    if (dealershipName.length < 2) return json({ error: "Please enter your dealership name." }, 400);
    if (area.length < 2) return json({ error: "Please enter your area." }, 400);
    if (city.length < 2) return json({ error: "Please enter your city." }, 400);
  }

  const existing = await db
    .prepare("SELECT id FROM users WHERE role = ? AND email = ?")
    .bind(role, email)
    .first();
  if (existing) {
    return json(
      { error: "An account with this email already exists. Please log in instead." },
      409
    );
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await hashPassword(password, salt);

  let result;
  try {
    result = await db
      .prepare(
        `INSERT INTO users (role, name, mobile, email, password_hash, salt, dealership_name, area, city)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        role,
        name,
        mobile,
        email,
        bytesToBase64(hash),
        bytesToBase64(salt),
        role === "dealer" ? dealershipName : null,
        role === "dealer" ? area : null,
        role === "dealer" ? city : null
      )
      .run();
  } catch (err) {
    if (String(err && err.message).toLowerCase().includes("unique")) {
      return json(
        { error: "An account with this email already exists. Please log in instead." },
        409
      );
    }
    throw err;
  }

  const userId = result.meta?.last_row_id;
  const token = await createSession(db, userId, role);
  const row = await db
    .prepare(
      "SELECT id, role, name, mobile, email, dealership_name, area, city FROM users WHERE id = ?"
    )
    .bind(userId)
    .first();
  return json({ user: publicUser(row) }, 201, { "Set-Cookie": sessionCookieHeader(token) });
}

async function handleLogin(db, body) {
  const role = cleanText(body.role, 20);
  const email = cleanEmail(body.email);
  const password = String(body.password ?? "");
  if (!isValidRole(role) || !isValidEmail(email) || !password || password.length > 128) {
    return json({ error: "Email or password is incorrect." }, 401);
  }

  const now = Math.floor(Date.now() / 1000);
  const attempt = await db
    .prepare("SELECT fails, locked_until FROM login_attempts WHERE email = ? AND role = ?")
    .bind(email, role)
    .first();
  if (attempt && attempt.locked_until > now) {
    return json(
      { error: "Too many failed attempts. Please try again after 15 minutes." },
      429
    );
  }

  const row = await db
    .prepare(
      `SELECT id, role, name, mobile, email, password_hash, salt, dealership_name, area, city
       FROM users WHERE role = ? AND email = ?`
    )
    .bind(role, email)
    .first();

  let ok = false;
  if (row) {
    const candidate = await hashPassword(password, base64ToBytes(row.salt));
    ok = timingSafeEqualBytes(candidate, base64ToBytes(row.password_hash));
  } else {
    // Spend the same hashing effort for unknown emails so response timing
    // does not reveal whether an account exists.
    await hashPassword(password, new Uint8Array(16));
  }

  if (!ok) {
    const fails = (attempt ? attempt.fails : 0) + 1;
    if (fails >= 5) {
      await db
        .prepare(
          `INSERT INTO login_attempts (email, role, fails, locked_until) VALUES (?, ?, 0, ?)
           ON CONFLICT(email, role) DO UPDATE SET fails = 0, locked_until = excluded.locked_until`
        )
        .bind(email, role, now + 15 * 60)
        .run();
      return json(
        { error: "Too many failed attempts. Please try again after 15 minutes." },
        429
      );
    }
    await db
      .prepare(
        `INSERT INTO login_attempts (email, role, fails, locked_until) VALUES (?, ?, ?, 0)
         ON CONFLICT(email, role) DO UPDATE SET fails = excluded.fails, locked_until = 0`
      )
      .bind(email, role, fails)
      .run();
    return json({ error: "Email or password is incorrect." }, 401);
  }

  await db
    .prepare("DELETE FROM login_attempts WHERE email = ? AND role = ?")
    .bind(email, role)
    .run();
  const token = await createSession(db, row.id, row.role);
  return json({ user: publicUser(row) }, 200, { "Set-Cookie": sessionCookieHeader(token) });
}

async function handleLogout(db, request) {
  const token = sessionTokenFromRequest(request);
  if (token) {
    const tokenHash = await sha256Hex(token);
    await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
  }
  return json({ ok: true }, 200, { "Set-Cookie": clearCookieHeader() });
}

async function handleFavourite(db, request, body) {
  const user = await currentUser(db, request);
  if (!user || user.role !== "customer") {
    return json({ error: "Please log in as a customer to save cars." }, 401);
  }
  const carId = cleanText(body.carId, 64);
  if (carId.length < 3 || !CAR_ID_PATTERN.test(carId)) {
    return json({ error: "Unknown car." }, 400);
  }
  if (typeof body.saved !== "boolean") {
    return json({ error: "Invalid request." }, 400);
  }
  if (body.saved) {
    await db
      .prepare("INSERT OR IGNORE INTO favourites (user_id, car_id) VALUES (?, ?)")
      .bind(user.id, carId)
      .run();
  } else {
    await db
      .prepare("DELETE FROM favourites WHERE user_id = ? AND car_id = ?")
      .bind(user.id, carId)
      .run();
  }
  return json({ favourites: await favouritesFor(db, user.id) });
}

// ---------- handlers ----------

export async function onRequestGet({ env, request }) {
  if (!env.DB) return json({ user: null, favourites: [] }, 503);
  await ensureTables(env.DB);
  const user = await currentUser(env.DB, request);
  if (!user) return json({ user: null, favourites: [] });
  const favourites = user.role === "customer" ? await favouritesFor(env.DB, user.id) : [];
  return json({ user: publicUser(user), favourites });
}

export async function onRequestPost({ env, request }) {
  if (!env.DB) return json({ error: "Login is not set up yet. Please try again later." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  const { body, error, status } = await readJsonBody(request);
  if (error) return json({ error }, status);

  await ensureTables(env.DB);
  switch (body.action) {
    case "register":
      return handleRegister(env.DB, body);
    case "login":
      return handleLogin(env.DB, body);
    case "logout":
      return handleLogout(env.DB, request);
    case "favourite":
      return handleFavourite(env.DB, request, body);
    default:
      return json({ error: "Invalid request." }, 400);
  }
}
