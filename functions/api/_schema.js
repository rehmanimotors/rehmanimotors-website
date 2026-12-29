// Fast schema helpers (speed fix, 29 Dec 2026).
// Old code ran one PRAGMA query per column, sequentially, on EVERY request
// (~70 D1 round-trips for customers/transfers/costing). Now: one batched
// PRAGMA per table + one batched ALTER for whatever is missing, and the
// whole ensure runs once per warm isolate via once().

// Wrap an async ensure function so it runs once per isolate; a failure
// clears the cache so the next request retries.
export function once(fn){
  let p=null;
  return function(db){
    if(!p) p=Promise.resolve().then(()=>fn(db)).catch(e=>{p=null;throw e});
    return p;
  };
}

// spec: { tableName: { columnName: "TEXT NOT NULL DEFAULT ''", ... }, ... }
// Tables must already exist (CREATE TABLE IF NOT EXISTS before calling).
export async function ensureColumns(db,spec){
  const tables=Object.keys(spec);
  const pragmas=await db.batch(tables.map(t=>db.prepare(`PRAGMA table_info(${t})`)));
  const alters=[];
  tables.forEach((t,i)=>{
    const have=new Set(((pragmas[i]&&pragmas[i].results)||[]).map(r=>r.name));
    for(const [col,ddl] of Object.entries(spec[t])){
      if(!have.has(col)) alters.push(db.prepare(`ALTER TABLE ${t} ADD COLUMN ${col} ${ddl}`));
    }
  });
  if(alters.length) await db.batch(alters);
}

export const TEXT="TEXT NOT NULL DEFAULT ''";
export const INT0="INTEGER NOT NULL DEFAULT 0";

// Shared column spec for the three linked tables (customers / transfers /
// inventory_costing) so every API that touches them ensures the full set.
const DOC_COLS=["purchase_from_name","purchase_from_phone","docs_given_to_name",
  "docs_given_to_phone","docs_given_to_type","documents_note",
  "documents_with","documents_with_name","documents_with_number"];
function textCols(list){const o={};for(const c of list)o[c]=TEXT;return o}
export const LINKED_SPEC={
  inventory_costing:{...textCols(["car_name","car_number","buying_date","expenses",
    "selling_date","buyer_name","notes","documents_with","documents_with_name",
    "documents_with_number"]),purchase_price:INT0,sold_price:INT0},
  transfers:{...textCols(["car_number","car_name","customer_name","customer_phone",
    "status","docs_to_take","docs_to_give","sale_date","submitted_date","done_date",
    "notes",...DOC_COLS]),customer_id:"INTEGER"},
  customers:{...textCols(["name","phone","car_number","aadhaar","dob","car_bought",
    "purchase_date","insurance_expiry","notes",...DOC_COLS]),
    sold_price:INT0,transfer_done:INT0},
};
