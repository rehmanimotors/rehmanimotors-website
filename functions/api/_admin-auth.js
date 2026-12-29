// Shared admin auth. Before first password change, env.ADMIN_KEY works.
// After a change, only the D1-stored salted PBKDF2 hash works (old env key stops).
//
// Speed: PBKDF2 (100k iterations) runs ONCE at login (/api/admin-login),
// which returns a short-lived HMAC-signed token. Every later API call sends
// that token in x-admin-key and is verified with one fast HMAC + one D1
// SELECT — no PBKDF2 per request. Changing the password changes the stored
// hash, which is part of the signed message, so old tokens stop working.
// Legacy clients sending the raw password in x-admin-key still work.
// Costing code works the same way (ctok1. token from /api/costing-auth).
function hex(bytes){return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,"0")).join("")}
function unhex(s){const a=new Uint8Array(s.length/2);for(let i=0;i<a.length;i++)a[i]=parseInt(s.slice(i*2,i*2+2),16);return a}
function timingEq(a,b){if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}
async function pbkdf2(password,saltHex){
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);
  const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:unhex(saltHex),iterations:100000,hash:"SHA-256"},key,256);
  return hex(bits);
}
async function shaHex(text){return hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text)))}
async function hmacHex(keyText,msg){
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(keyText),
    {name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return hex(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(msg)));
}
async function ensureAuthTable(db){
  await db.prepare(`CREATE TABLE IF NOT EXISTS admin_auth (
    id INTEGER PRIMARY KEY CHECK (id=1), salt TEXT NOT NULL, hash TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')))`).run();
}
async function getOverride(env){
  if(!env.DB) return null;
  try{
    return await env.DB.prepare("SELECT salt,hash FROM admin_auth WHERE id=1").first();
  }catch(e){
    // Table may not exist yet (password never changed): create once, retry.
    try{ await ensureAuthTable(env.DB);
      return await env.DB.prepare("SELECT salt,hash FROM admin_auth WHERE id=1").first();
    }catch(e2){ return null; }
  }
}
export async function verifyAdminPassword(provided,env){
  if(!provided||provided.length>512) return false;
  try{
    const row=await getOverride(env);
    if(row&&row.salt&&row.hash){
      return timingEq(await pbkdf2(provided,row.salt),row.hash);
    }
  }catch(e){
    // Availability fallback: env key only when DB is unreachable.
  }
  if(!env.ADMIN_KEY) return false;
  return timingEq(await shaHex(provided),await shaHex(env.ADMIN_KEY));
}
// --- fast session tokens ---
async function adminFingerprint(env){
  const row=await getOverride(env);
  return row&&row.hash ? shaHex(row.salt+":"+row.hash) : "env";
}
export async function issueAdminToken(env){
  const exp=Math.floor(Date.now()/1000)+12*3600;
  const fp=await adminFingerprint(env);
  const key=env.ADMIN_KEY||("rm-token:"+fp);
  const sig=await hmacHex(key,"admin:"+exp+":"+fp);
  return "tok1."+exp+"."+sig;
}
async function verifyAdminToken(token,env){
  const parts=String(token||"").split(".");
  if(parts.length!==3||parts[0]!=="tok1") return false;
  const exp=Number(parts[1]);
  if(!Number.isInteger(exp)||exp<Math.floor(Date.now()/1000)) return false;
  const fp=await adminFingerprint(env);
  const key=env.ADMIN_KEY||("rm-token:"+fp);
  return timingEq(await hmacHex(key,"admin:"+exp+":"+fp),parts[2]);
}
export async function adminOk(request,env){
  const provided=request.headers.get("x-admin-key")||"";
  if(provided.startsWith("tok1.")) return verifyAdminToken(provided,env);
  return verifyAdminPassword(provided,env);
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
async function getCostingRow(env){
  if(!env.DB) return null;
  try{
    return await env.DB.prepare("SELECT salt,hash FROM costing_auth WHERE id=1").first();
  }catch(e){
    try{ await ensureCostingTable(env.DB);
      return await env.DB.prepare("SELECT salt,hash FROM costing_auth WHERE id=1").first();
    }catch(e2){ return null; }
  }
}
export async function costingCodeSet(env){
  const row=await getCostingRow(env);
  return !!row;
}
export async function verifyCostingCode(provided,env){
  if(!provided||provided.length>512||!env.DB) return false;
  const row=await getCostingRow(env);
  if(!row||!row.salt||!row.hash) return false;
  return timingEq(await pbkdf2(provided,row.salt),row.hash);
}
export async function issueCostingToken(env){
  const row=await getCostingRow(env);
  if(!row) return "";
  const exp=Math.floor(Date.now()/1000)+4*3600;
  const fp=await shaHex(row.salt+":"+row.hash);
  const key=env.ADMIN_KEY||("rm-token:"+fp);
  const sig=await hmacHex(key,"costing:"+exp+":"+fp);
  return "ctok1."+exp+"."+sig;
}
async function verifyCostingToken(token,env){
  const parts=String(token||"").split(".");
  if(parts.length!==3||parts[0]!=="ctok1") return false;
  const exp=Number(parts[1]);
  if(!Number.isInteger(exp)||exp<Math.floor(Date.now()/1000)) return false;
  const row=await getCostingRow(env);
  if(!row||!row.hash) return false;
  const fp=await shaHex(row.salt+":"+row.hash);
  const key=env.ADMIN_KEY||("rm-token:"+fp);
  return timingEq(await hmacHex(key,"costing:"+exp+":"+fp),parts[2]);
}
export async function costingOk(request,env){
  const provided=request.headers.get("x-costing-code")||"";
  if(provided.startsWith("ctok1.")) return verifyCostingToken(provided,env);
  return verifyCostingCode(provided,env);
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
