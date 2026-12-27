import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker,{claimFor,claimDay} from './worker.mjs';
const sql=new DatabaseSync(':memory:');
sql.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
const db={prepare(query){return {bind(...args){return {run:async()=>({meta:{changes:Number(sql.prepare(query).run(...args).changes)}}),first:async()=>sql.prepare(query).get(...args)}} ,all:async()=>({results:sql.prepare(query).all()})}}};
test('daily claim is idempotent per account, separate across users and UTC days',async()=>{
 const now=Date.parse('2026-12-27T23:59:00Z');
 const [a,b]=await Promise.all([claimFor(db,'alice',now),claimFor(db,'alice',now)]);
 assert.equal(a.claimId,b.claimId); assert.equal(+a.newClaim + +b.newClaim,1);
 assert.notEqual((await claimFor(db,'bob',now)).claimId,a.claimId);
 assert.equal((await claimFor(db,'alice',now+120000)).newClaim,true);
 assert.equal(claimDay(now+120000),'2026-12-28');
});
test('disabled until explicit launch; health check and no public data',async()=>{
 const env={DB:db};
 assert.equal((await worker.fetch(new Request('https://worker.test/daily/claim',{method:'POST'}),env)).status,503);
 const h=await worker.fetch(new Request('https://worker.test/health'),env);
 assert.deepEqual(await h.json(),{database:'ready',signInConfigured:false,launchEnabled:false});
});
test('rejects absent, forged or incorrectly scoped credentials before storage',async()=>{
 for(const token of [undefined,'garbage','eyJhbGciOiJub25lIn0.e30.']){
  const r=await worker.fetch(new Request('https://worker.test/daily/claim',{method:'POST',headers:token?{Authorization:'Bearer '+token}:{}}),{DB:db,FIREBASE_PROJECT_ID:'client',ARCADE_ENABLED:'true'});
  assert.equal(r.status,401);
 }
});
test('blocks unrelated web origins',async()=>{
 const r=await worker.fetch(new Request('https://worker.test/daily/status',{headers:{Origin:'https://evil.example'}}),{DB:db});
 assert.equal(r.status,403);
});
test('signed Google-provider Firebase ID token: claim succeeds, replay idempotent; altered tokens fail',async()=>{
 const realFetch=globalThis.fetch;
 const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const jwk=await crypto.subtle.exportKey('jwk',keys.publicKey);
 Object.assign(jwk,{kid:'test-key',alg:'RS256',use:'sig'});
 globalThis.fetch=async url=>{
   assert.equal(url,'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
   return new Response(JSON.stringify({keys:[jwk]}),{headers:{'Cache-Control':'max-age=300'}});
 };
 try {
  const now=Math.floor(Date.now()/1000);
  const project='arcade-test';
  const payload={iss:'https://securetoken.google.com/'+project,aud:project,sub:'firebase-uid',exp:now+3600,iat:now,auth_time:now,firebase:{sign_in_provider:'google.com',identities:{'google.com':['stable-google-id']}}};
  const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  const sign=async p=>{const input=b64({alg:'RS256',kid:'test-key'})+'.'+b64(p); const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,new TextEncoder().encode(input));return input+'.'+Buffer.from(sig).toString('base64url');};
  const env={DB:db,FIREBASE_PROJECT_ID:project,ARCADE_ENABLED:'true'};
  const call=token=>worker.fetch(new Request('https://worker.test/daily/claim',{method:'POST',headers:{Authorization:'Bearer '+token,Origin:'https://jbottsstudio.com'}}),env);
  const token=await sign(payload);
  const first=await call(token); assert.equal(first.status,201);const result=await first.json();assert.equal(result.newClaim,true);
  const repeat=await call(await sign({...payload,sub:'different-firebase-uid'}));assert.equal(repeat.status,200);assert.equal((await repeat.json()).claimId,result.claimId);
  for(const modified of [{...payload,aud:'other'},{...payload,exp:now-1},{...payload,firebase:{sign_in_provider:'password'}},{...payload,auth_time:now+600}]){
   assert.equal((await call(await sign(modified))).status,401);
  }
  const [h,p,s]=token.split('.');assert.equal((await call(h+'.'+b64({...payload,sub:'forged'})+'.'+s)).status,401);
 } finally { globalThis.fetch=realFetch; }
});

test('issued scratch outcome is the same across devices, reveal cannot credit a second result',async()=>{
 const {ticketFor,revealFor,makeTicket}=await import('./worker.mjs');
 const now=Date.parse('2026-12-28T12:00:00Z');
 const [c1,c2]=await Promise.all([claimFor(db,'scratch-test',now),claimFor(db,'scratch-test',now)]);
 const [a,b]=await Promise.all([ticketFor(db,c1),ticketFor(db,c2)]);
 assert.deepEqual(a,b);assert.equal(a.claimed,false);
 const [r1,r2]=await Promise.all([revealFor(db,'scratch-test',now),revealFor(db,'scratch-test',now+1000)]);
 assert.deepEqual(r1,r2);assert.equal(r1.claimed,true);assert.equal(r1.claimId,a.claimId);
 assert.deepEqual(r1.grid,a.grid);assert.deepEqual(r1.prize,a.prize);
 assert.equal(await revealFor(db,'not-the-user',now),null);
 for(let i=0;i<200;i++){const {prize,grid}=makeTicket();const winner=prize.kind==='ore'?prize.ore:prize.kind;assert.equal(grid.length,9);assert.equal(grid.filter(v=>v===winner).length,3);for(const sym of new Set(grid))if(sym!==winner)assert.ok(grid.filter(v=>v===sym).length<=2)}
});
