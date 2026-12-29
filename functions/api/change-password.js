// POST /api/change-password — admin only. Verifies current password,
// stores only a salted PBKDF2 hash in D1. Passwords are never logged.
import { verifyAdminPassword, setAdminPassword, issueAdminToken } from "./_admin-auth.js";
function json(body,status=200){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}})}
function originOk(request){const o=request.headers.get("Origin");if(!o)return true;try{return new URL(o).host===new URL(request.url).host}catch{return false}}
export async function onRequestPost({request,env}){
  if(!originOk(request)) return json({error:"Invalid request."},403);
  if(!env.DB) return json({error:"Database is not set up yet."},503);
  let body; try{body=await request.json()}catch{return json({error:"Invalid request."},400)}
  const current=String(body.currentPassword||""), next=String(body.newPassword||""), confirm=String(body.confirmPassword||"");
  if(!(await verifyAdminPassword(current,env))) return json({error:"Current password is wrong."},401);
  if(next.length<8) return json({error:"New password kam se kam 8 characters ka rakho."},400);
  if(next.length>512) return json({error:"Password too long."},400);
  if(confirm && next!==confirm) return json({error:"New password aur confirm password match nahi kar rahe."},400);
  if(next===current) return json({error:"Naya password purane se alag rakho."},400);
  await setAdminPassword(env,next);
  return json({ok:true,token:await issueAdminToken(env)});
}
export async function onRequestGet(){return json({error:"Unauthorized"},401)}
