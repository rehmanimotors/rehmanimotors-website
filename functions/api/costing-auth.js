// /api/costing-auth — Costing security code (separate from admin password).
// Admin key required for every action. Code stored only as salted PBKDF2 hash.
// GET: {codeSet, unlocked}  POST {action:"set"|"verify"|"change", ...}
import { adminOk, verifyAdminPassword, costingCodeSet, verifyCostingCode, setCostingCode, issueCostingToken } from "./_admin-auth.js";
function json(body,status=200){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}})}
function originOk(request){const o=request.headers.get("Origin");if(!o)return true;try{return new URL(o).host===new URL(request.url).host}catch{return false}}
function codeError(code){
  if(!code||code.length<4) return "Security code kam se kam 4 characters ka rakho (6+ behtar hai).";
  if(code.length>64) return "Security code bahut lamba hai.";
  return "";
}
export async function onRequestGet({request,env}){
  if(!env.DB) return json({error:"Database is not set up yet."},503);
  if(!(await adminOk(request,env))) return json({error:"Unauthorized"},401);
  const set=await costingCodeSet(env);
  const unlocked=set ? await verifyCostingCode(request.headers.get("x-costing-code")||"",env) : false;
  return json({codeSet:set,unlocked});
}
export async function onRequestPost({request,env}){
  if(!originOk(request)) return json({error:"Invalid request."},403);
  if(!env.DB) return json({error:"Database is not set up yet."},503);
  if(!(await adminOk(request,env))) return json({error:"Unauthorized"},401);
  let body; try{body=await request.json()}catch{return json({error:"Invalid request."},400)}
  const action=String(body.action||"");
  const isSet=await costingCodeSet(env);
  if(action==="verify"){
    if(!isSet) return json({error:"Security code abhi set nahi hai.",codeSet:false},409);
    const ok=await verifyCostingCode(String(body.code||""),env);
    return ok ? json({ok:true,unlocked:true,costToken:await issueCostingToken(env)}) : json({error:"Galat security code."},401);
  }
  if(action==="set"){
    if(isSet) return json({error:"Security code pehle se set hai. Change option use karo.",codeSet:true},409);
    const code=String(body.code||""), confirm=String(body.confirm||"");
    const err=codeError(code); if(err) return json({error:err},400);
    if(code!==confirm) return json({error:"Code aur confirm code match nahi kar rahe."},400);
    if(await verifyAdminPassword(code,env)) return json({error:"Costing code admin password se alag rakho."},400);
    await setCostingCode(env,code);
    return json({ok:true,codeSet:true,unlocked:true,costToken:await issueCostingToken(env)});
  }
  if(action==="change"){
    if(!isSet) return json({error:"Security code abhi set nahi hai.",codeSet:false},409);
    if(!(await verifyCostingCode(String(body.current||""),env)))
      return json({error:"Current security code galat hai."},401);
    const next=String(body.code||""), confirm=String(body.confirm||"");
    const err=codeError(next); if(err) return json({error:err},400);
    if(next!==confirm) return json({error:"Naya code aur confirm code match nahi kar rahe."},400);
    if(next===String(body.current||"")) return json({error:"Naya code purane se alag rakho."},400);
    if(await verifyAdminPassword(next,env)) return json({error:"Costing code admin password se alag rakho."},400);
    await setCostingCode(env,next);
    return json({ok:true,codeSet:true,unlocked:true});
  }
  return json({error:"Invalid action."},400);
}
