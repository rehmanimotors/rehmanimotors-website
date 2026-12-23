// Cloudflare Pages Function: /api/comments — comments on Drives videos.
// GET  ?drive=<driveId>   -> {driveId, count, comments:[{id,name,comment,createdAt}]}
//                            latest 100, newest first, hidden ones excluded
// GET  ?counts=1          -> {counts:{<driveId>: n}} for rail/homepage badges
// POST {driveId, carId?, name?, comment}
//                         -> creates a comment. Guests may post with a name
//                            (default "Guest"); a logged-in session's name wins.
// DELETE ?id=<id>         -> moderation, header x-admin-key = ADMIN_KEY secret
//                            (same key/pattern as dealer-admin). Soft-hides.
//
// Spam guards: links and phone numbers are blocked, repeated-character
// floods are blocked, and each visitor IP (stored only as a SHA-256 hash,
// never raw) may post at most 5 comments per 10 minutes.
// All SQL is parameterized. Table created with CREATE TABLE IF NOT EXISTS
// in the existing D1 database (binding DB), like auth/listings.

const SESSION_COOKIE = "rm_session";
const MAX_BODY_BYTES = 4096;
const MAX_COMMENT_LEN = 500;
const MAX_NAME_LEN = 40;
const RATE_LIMIT = 5;
const RATE_WINDOW_MIN = 10;
const DRIVE_ID_PATTERN = /^drives-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CAR_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

async function ensureTables(db) {
  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS drive_comments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        drive_id TEXT NOT NULL,
        car_id TEXT,
        name TEXT NOT NULL DEFAULT 'Guest',
        comment TEXT NOT NULL,
        ip_hash TEXT,
        hidden INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    ),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS idx_drive_comments_drive
       ON drive_comments (drive_id, hidden, id DESC)`
    ),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS idx_drive_comments_ip
       ON drive_comments (ip_hash, created_at)`
    ),
    // Session lookup tables (same definitions as auth.js) so a logged-in
    // commenter gets their account name even if this runs first.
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
  ]);
}

function cleanText(v, maxLen) {
  return String(v ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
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

async function ipHash(request) {
  const ip =
    request.headers.get("CF-Connecting-IP") ||
    (request.headers.get("X-Forwarded-For") || "").split(",")[0].trim() ||
    "unknown";
  return sha256Hex("rm-comments:" + ip);
}

async function sessionName(db, request) {
  const cookie = request.headers.get("Cookie") || "";
  let token = "";
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) token = rest.join("=").trim();
  }
  if (!token || token.length > 200) return "";
  try {
    const tokenHash = await sha256Hex(token);
    const row = await db
      .prepare(
        `SELECT u.name AS name, s.expires_at AS expires_at
         FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      )
      .bind(tokenHash)
      .first();
    if (!row || row.expires_at <= Math.floor(Date.now() / 1000)) return "";
    return cleanText(row.name, MAX_NAME_LEN);
  } catch {
    return "";
  }
}

function spamReason(comment) {
  // Links (http/https/www or a bare domain) — comments are for questions.
  if (/https?:\/\//i.test(comment) || /\bwww\./i.test(comment) ||
      /\b[a-z0-9-]+\.(com|in|net|org|io|co|xyz|info|biz|me|link|site)\b/i.test(comment)) {
    return "Links are not allowed in comments. Please ask your question here, or WhatsApp us.";
  }
  // Phone numbers (10-digit Indian mobile, with optional +91 / spaces / dashes).
  const digitsOnly = comment.replace(/[\s-]/g, "");
  if (/(?:\+?91)?[6-9]\d{9}\b/.test(digitsOnly)) {
    return "Please do not share phone numbers in comments. WhatsApp us instead.";
  }
  // Repeated-character flood, e.g. "aaaaaaaaaaaa".
  if (/(.)\1{9,}/.test(comment)) {
    return "Please write your question in words.";
  }
  return "";
}

function publicComment(row) {
  return {
    id: row.id,
    name: row.name,
    comment: row.comment,
    // D1 datetime('now') is UTC "YYYY-MM-DD HH:MM:SS"; make it ISO for JS.
    createdAt: String(row.created_at || "").replace(" ", "T") + "Z",
  };
}

export async function onRequestGet({ env, request }) {
  if (!env.DB) return json({ error: "Comments are not set up yet." }, 503);
  await ensureTables(env.DB);
  const url = new URL(request.url);

  if (url.searchParams.get("counts")) {
    const { results } = await env.DB
      .prepare(
        `SELECT drive_id, COUNT(*) AS n FROM drive_comments
         WHERE hidden = 0 GROUP BY drive_id`
      )
      .all();
    const counts = {};
    for (const row of results || []) counts[row.drive_id] = row.n;
    return json({ counts });
  }

  const driveId = cleanText(url.searchParams.get("drive"), 80);
  if (!DRIVE_ID_PATTERN.test(driveId)) return json({ error: "Unknown video." }, 400);

  const countRow = await env.DB
    .prepare("SELECT COUNT(*) AS n FROM drive_comments WHERE drive_id = ? AND hidden = 0")
    .bind(driveId)
    .first();
  const { results } = await env.DB
    .prepare(
      `SELECT id, name, comment, created_at FROM drive_comments
       WHERE drive_id = ? AND hidden = 0
       ORDER BY id DESC LIMIT 100`
    )
    .bind(driveId)
    .all();
  return json({
    driveId,
    count: countRow ? countRow.n : 0,
    comments: (results || []).map(publicComment),
  });
}

export async function onRequestPost({ env, request }) {
  if (!env.DB) return json({ error: "Comments are not set up yet. Please WhatsApp us." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);

  const len = Number(request.headers.get("content-length") || 0);
  if (len > MAX_BODY_BYTES) return json({ error: "Request is too large." }, 413);
  let body;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return json({ error: "Request is too large." }, 413);
    body = JSON.parse(text || "{}");
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("bad");
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  const driveId = cleanText(body.driveId, 80);
  if (!DRIVE_ID_PATTERN.test(driveId)) return json({ error: "Unknown video." }, 400);
  const carId = cleanText(body.carId, 64);
  if (carId && !CAR_ID_PATTERN.test(carId)) return json({ error: "Unknown car." }, 400);

  const comment = cleanText(body.comment, MAX_COMMENT_LEN + 1);
  if (!comment) return json({ error: "Please write your question first." }, 400);
  if (comment.length > MAX_COMMENT_LEN) {
    return json({ error: "Comment is too long (max " + MAX_COMMENT_LEN + " characters)." }, 400);
  }
  const spam = spamReason(comment);
  if (spam) return json({ error: spam }, 400);

  await ensureTables(env.DB);

  const hash = await ipHash(request);
  const recent = await env.DB
    .prepare(
      `SELECT COUNT(*) AS n FROM drive_comments
       WHERE ip_hash = ? AND created_at >= datetime('now', ?)`
    )
    .bind(hash, "-" + RATE_WINDOW_MIN + " minutes")
    .first();
  if (recent && recent.n >= RATE_LIMIT) {
    return json(
      { error: "You have posted several comments. Please wait a few minutes, or WhatsApp us." },
      429
    );
  }

  const name =
    (await sessionName(env.DB, request)) ||
    cleanText(body.name, MAX_NAME_LEN) ||
    "Guest";

  const result = await env.DB
    .prepare(
      `INSERT INTO drive_comments (drive_id, car_id, name, comment, ip_hash)
       VALUES (?, ?, ?, ?, ?)`
    )
    .bind(driveId, carId || null, name, comment, hash)
    .run();

  const row = await env.DB
    .prepare("SELECT id, name, comment, created_at FROM drive_comments WHERE id = ?")
    .bind(result.meta?.last_row_id)
    .first();
  const countRow = await env.DB
    .prepare("SELECT COUNT(*) AS n FROM drive_comments WHERE drive_id = ? AND hidden = 0")
    .bind(driveId)
    .first();

  return json(
    { comment: publicComment(row), count: countRow ? countRow.n : 1 },
    201
  );
}

export async function onRequestDelete({ env, request }) {
  if (!env.DB) return json({ error: "Comments are not set up yet." }, 503);
  if (!originOk(request)) return json({ error: "Invalid request." }, 403);
  if (!env.ADMIN_KEY) return json({ error: "Unauthorized" }, 401);
  const provided = request.headers.get("x-admin-key") || "";
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(provided)),
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(env.ADMIN_KEY)),
  ]);
  const av = new Uint8Array(a);
  const bv = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < av.length; i++) diff |= av[i] ^ bv[i];
  if (diff !== 0) return json({ error: "Unauthorized" }, 401);

  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return json({ error: "Invalid comment id." }, 400);

  await ensureTables(env.DB);
  const result = await env.DB
    .prepare("UPDATE drive_comments SET hidden = 1 WHERE id = ? AND hidden = 0")
    .bind(id)
    .run();
  if (!result.meta || result.meta.changes === 0) {
    return json({ error: "Comment not found." }, 404);
  }
  return json({ ok: true, id });
}
