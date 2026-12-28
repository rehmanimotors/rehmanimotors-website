// POST /api/clear-sections — admin only. Fresh start: deletes rows from
// transfers, insurance_records, birthday_records, customers (sync store) and
// delivery_notes, so cleared data cannot reappear via sync.
// Does NOT touch leads, inventory, cars or views.
import { adminOk } from "./_admin-auth.js";
function json(body,status=200){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}})}
function originOk(request){const o=request.headers.get("Origin");if(!o)return true;try{return new URL(o).host===new URL(request.url).host}catch{return false}}
const TABLES=[
  ["transfers","transfers"],
  ["insurance_records","insurance"],
  ["birthday_records","birthdays"],
  ["delivery_notes","deliveryNotes"],
  ["customers","customers"],
];
export async function onRequestPost({request,env}){
  if(!originOk(request)) return json({error:"Invalid request."},403);
  if(!(await adminOk(request,env))) return json({error:"Unauthorized"},401);
  if(!env.DB) return json({error:"Database is not set up yet."},503);
  let body={}; try{body=await request.json()}catch{}
  if(body.confirm!=="CLEAR") return json({error:"Confirm nahi hua. Data saaf nahi kiya gaya."},400);
  const deleted={};
  for(const [table,key] of TABLES){
    // Table may not exist yet if that section was never used.
    const exists=await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(table).first();
    if(!exists){deleted[key]=0;continue}
    const res=await env.DB.prepare(`DELETE FROM ${table}`).run();
    deleted[key]=(res&&res.meta&&res.meta.changes)||0;
  }
  const total=Object.values(deleted).reduce((s,n)=>s+n,0);
  return json({ok:true,deleted,total});
}
export async function onRequestGet(){return json({error:"Unauthorized"},401)}
