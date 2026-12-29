// POST /api/admin-login {password} -> {ok, token}
// Password is verified once here (PBKDF2); the returned token is sent as
// x-admin-key on later calls and verified fast (HMAC). Password never logged.
import { verifyAdminPassword, issueAdminToken } from "./_admin-auth.js";
function json(body,status=200){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}})}
function originOk(request){const o=request.headers.get("Origin");if(!o)return true;try{return new URL(o).host===new URL(request.url).host}catch{return false}}
export async function onRequestPost({request,env}){
  if(!originOk(request)) return json({error:"Invalid request."},403);
  let body; try{body=await request.json()}catch{return json({error:"Invalid request."},400)}
  const password=String(body.password||"");
  if(!(await verifyAdminPassword(password,env)))
    return json({error:"Wrong password. Please try again."},401);
  return json({ok:true,token:await issueAdminToken(env)});
}
export async function onRequestGet(){return json({error:"Unauthorized"},401)}
