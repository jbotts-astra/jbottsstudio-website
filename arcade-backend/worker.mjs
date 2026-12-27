const allowedOrigins = new Set(['https://jbottsstudio.com','https://www.jbottsstudio.com']);
const GOOGLE_KEYS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let keyCache = {keys:[], expires:0};
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')), c=>c.charCodeAt(0));
const parse = s => JSON.parse(new TextDecoder().decode(bytes(s)));
const enc = new TextEncoder();
const hex = a=>Array.from(new Uint8Array(a),b=>b.toString(16).padStart(2,'0')).join('');
async function verifyFirebase(token,audience) {
 if(!audience || typeof token !== 'string' || token.length > 8192) throw Error('invalid');
 const parts=token.split('.');
 if(parts.length!==3) throw Error('invalid');
 const [h,p,s]=parts, header=parse(h), payload=parse(p), now=Math.floor(Date.now()/1000);
 if(header.alg!=='RS256'||typeof header.kid!=='string'||payload.iss!=='https://securetoken.google.com/'+audience||payload.aud!==audience||typeof payload.exp!=='number'||payload.exp<=now||typeof payload.iat!=='number'||payload.iat>now+60||typeof payload.auth_time!=='number'||payload.auth_time>now+60||payload.firebase?.sign_in_provider!=='google.com'||!Array.isArray(payload.firebase?.identities?.['google.com'])||typeof payload.firebase.identities['google.com'][0]!=='string'||typeof payload.sub!=='string'||!payload.sub||payload.sub.length>255) throw Error('invalid');
 if(keyCache.expires<Date.now()) {
   const resp=await fetch(GOOGLE_KEYS);
   if(!resp.ok) throw Error('unavailable');
   const json=await resp.json();
   const seconds=Number(resp.headers.get('Cache-Control')?.match(/max-age=(\d+)/i)?.[1]||300);
   keyCache={keys:json.keys, expires:Date.now()+Math.max(1,Math.min(seconds,3600))*1000};
 }
 const jwk=keyCache.keys.find(k=>k.kid===header.kid&&k.kty==='RSA'&&k.alg==='RS256');
 if(!jwk) throw Error('invalid');
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,bytes(s),enc.encode(h+'.'+p))) throw Error('invalid');
 return hex(await crypto.subtle.digest('SHA-256',enc.encode('google:'+payload.firebase.identities['google.com'][0])));
}
export const claimDay = t=>new Date(t).toISOString().slice(0,10);
export async function claimFor(db,player,now) {
 const day=claimDay(now);
 const id=crypto.randomUUID();
 const result=await db.prepare('INSERT INTO daily_claims(player_id,claim_day,claim_id,claimed_at) VALUES(?,?,?,?) ON CONFLICT(player_id,claim_day) DO NOTHING').bind(player,day,id,now).run();
 const claim=await db.prepare('SELECT claim_id, claimed_at FROM daily_claims WHERE player_id=? AND claim_day=?').bind(player,day).first();
 if(!claim) throw Error('claim not stored');
 return {day,claimed:true,newClaim:result.meta.changes===1,claimId:claim.claim_id,claimedAt:claim.claimed_at};
}
export default { async fetch(request,env) {
 const origin=request.headers.get('Origin');
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'};
 if(origin&&allowedOrigins.has(origin)) headers['Access-Control-Allow-Origin']=origin;
 const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});
 if(origin&&!allowedOrigins.has(origin))return reply(403,{error:'origin_not_allowed'});
 const path=new URL(request.url).pathname;
 if(request.method==='OPTIONS'){
   if(!origin||!allowedOrigins.has(origin))return reply(403,{error:'origin_not_allowed'});
   return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization','Access-Control-Max-Age':'3600'}});
 }
 if(path==='/health'&&request.method==='GET'){
   try {await env.DB.prepare('SELECT 1 AS ok FROM daily_claims LIMIT 1').all();return reply(200,{database:'ready',signInConfigured:!!env.FIREBASE_PROJECT_ID,launchEnabled:env.ARCADE_ENABLED==='true'});}catch{return reply(503,{database:'unavailable'});}
 }
 if(!['/daily/status','/daily/claim'].includes(path))return reply(404,{error:'not_found'});
 if(env.ARCADE_ENABLED!=='true')return reply(503,{error:'arcade_not_launched'});
 if((path==='/daily/status'&&request.method!=='GET')||(path==='/daily/claim'&&request.method!=='POST'))return reply(405,{error:'method_not_allowed'});
 const token=request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
 let player;
 try { player=await verifyFirebase(token,env.FIREBASE_PROJECT_ID); } catch{return reply(401,{error:'sign_in_required'});}
 try{
  const now=Date.now(),day=claimDay(now);
  if(path==='/daily/status'){
   const row=await env.DB.prepare('SELECT claim_id, claimed_at FROM daily_claims WHERE player_id=? AND claim_day=?').bind(player,day).first();
   return reply(200,{day,claimed:!!row,claimId:row?.claim_id??null,claimedAt:row?.claimed_at??null});
  }
  const claim=await claimFor(env.DB,player,now);
  return reply(claim.newClaim?201:200,claim);
 }catch{return reply(503,{error:'try_again_later'});}
}};
