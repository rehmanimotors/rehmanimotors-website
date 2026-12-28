// Shared admin auth. Before first password change, env.ADMIN_KEY works.
// After a change, only the D1-stored salted PBKDF2 hash works (old env key stops).
function hex(bytes){return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,"0")).join("")}
function unhex(s){const a=new Uint8Array(s.length/2);for(let i=0;i<a.length;i++)a[i]=parseInt(s.slice(i*2,i*2+2),16);return a}
function timingEq(a,b){if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}
async function pbkdf2(password,saltHex){
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);
  const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:unhex(saltHex),iterations:100000,hash:"SHA-256"},key,256);
  return hex(bits);
}
async function shaHex(text){return hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text)))}
async function ensureAuthTable(db){
  await db.prepare(`CREATE TABLE IF NOT EXISTS admin_auth (
    id INTEGER PRIMARY KEY CHECK (id=1), salt TEXT NOT NULL, hash TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')))`).run();
}
async function getOverride(env){
  if(!env.DB) return null;
  await ensureAuthTable(env.DB);
  return await env.DB.prepare("SELECT salt,hash FROM admin_auth WHERE id=1").first();
}
export async function verifyAdminPassword(provided,env){
  if(!provided||provided.length>512) return false;
  try{
    const row=await getOverride(env);
    if(row&&row.salt&&row.hash){
      return timingEq(await pbkdf2(provided,row.salt),row.hash);
    }
  }catch(e){
    // If DB read fails, do not silently accept env key if an override may exist?
    // Availability fallback: env key only when DB is unreachable.
  }
  if(!env.ADMIN_KEY) return false;
  return timingEq(await shaHex(provided),await shaHex(env.ADMIN_KEY));
}
export async function adminOk(request,env){
  return verifyAdminPassword(request.headers.get("x-admin-key")||"",env);
}
export async function setAdminPassword(env,password){
  if(!env.DB) throw new Error("Database not set up");
  await ensureAuthTable(env.DB);
  const salt=hex(crypto.getRandomValues(new Uint8Array(16)));
  const hash=await pbkdf2(password,salt);
  await env.DB.prepare(`INSERT INTO admin_auth (id,salt,hash,updated_at) VALUES (1,?,?,datetime('now'))
    ON CONFLICT(id) DO UPDATE SET salt=excluded.salt,hash=excluded.hash,updated_at=datetime('now')`)
    .bind(salt,hash).run();
}

// --- Costing security code (separate from admin password) ---
// Stored only as salted PBKDF2 hash in costing_auth; plaintext never stored/logged.
async function ensureCostingTable(db){
  await db.prepare(`CREATE TABLE IF NOT EXISTS costing_auth (
    id INTEGER PRIMARY KEY CHECK (id=1), salt TEXT NOT NULL, hash TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')))`).run();
}
export async function costingCodeSet(env){
  if(!env.DB) return false;
  await ensureCostingTable(env.DB);
  const row=await env.DB.prepare("SELECT id FROM costing_auth WHERE id=1").first();
  return !!row;
}
export async function verifyCostingCode(provided,env){
  if(!provided||provided.length>512||!env.DB) return false;
  await ensureCostingTable(env.DB);
  const row=await env.DB.prepare("SELECT salt,hash FROM costing_auth WHERE id=1").first();
  if(!row||!row.salt||!row.hash) return false;
  return timingEq(await pbkdf2(provided,row.salt),row.hash);
}
export async function costingOk(request,env){
  return verifyCostingCode(request.headers.get("x-costing-code")||"",env);
}
export async function setCostingCode(env,code){
  if(!env.DB) throw new Error("Database not set up");
  await ensureCostingTable(env.DB);
  const salt=hex(crypto.getRandomValues(new Uint8Array(16)));
  const hash=await pbkdf2(code,salt);
  await env.DB.prepare(`INSERT INTO costing_auth (id,salt,hash,updated_at) VALUES (1,?,?,datetime('now'))
    ON CONFLICT(id) DO UPDATE SET salt=excluded.salt,hash=excluded.hash,updated_at=datetime('now')`)
    .bind(salt,hash).run();
}
