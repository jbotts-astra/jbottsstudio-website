const PARTY='https://midnight-domination.jbottsstudio.workers.dev/state';
const END=Date.parse('2027-01-02T05:00:00Z');
const ORIGINS=new Set(['https://jbottsstudio.com','https://www.jbottsstudio.com']);
const schema=[
 'CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK(id=1),enabled INTEGER NOT NULL DEFAULT 0)',
 'INSERT OR IGNORE INTO settings(id,enabled) VALUES(1,0)',
 'CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,token_hash TEXT UNIQUE NOT NULL,nick TEXT NOT NULL,norm TEXT NOT NULL,joined INTEGER NOT NULL,active INTEGER NOT NULL,last_message INTEGER NOT NULL DEFAULT 0,last_request INTEGER NOT NULL DEFAULT 0)',
 'CREATE INDEX IF NOT EXISTS sessions_active ON sessions(active)',
 'CREATE TABLE IF NOT EXISTS blocks(norm TEXT PRIMARY KEY,mode TEXT NOT NULL)',
 'CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT,sessionId TEXT,nick TEXT NOT NULL,text TEXT NOT NULL,at INTEGER NOT NULL,kind TEXT NOT NULL DEFAULT "chat")',
 'CREATE TABLE IF NOT EXISTS requests(id INTEGER PRIMARY KEY AUTOINCREMENT,sessionId TEXT NOT NULL,nick TEXT NOT NULL,videoId TEXT NOT NULL,title TEXT NOT NULL,at INTEGER NOT NULL,status TEXT NOT NULL DEFAULT "pending")'
];
const bad=/\b(?:fuck(?:ing|er|ed|ers)?|shit(?:ty)?|bitch(?:es)?|cunt|nigg\w*|fagg\w*|whore|slut|kys|retard\w*)\b/i;
function clean(input,max){if(typeof input!=='string')return null;let s=input.normalize('NFKC').trim().replace(/\s+/g,' ');if(!s||s.length>max||/[<>\u0000-\u001f]/.test(s)||bad.test(s)||/(https?:|www\.|\b\S+\.(?:com|net|org|io|gg|me|co|dev)\b|[\w.+-]+@[\w.-]+|(?:\d[\s().+-]*){7,})/i.test(s))return null;return s}
const toISO=x=>new Date(x).toISOString();
function headers(r){let o=r.headers.get('origin');return {'cache-control':'no-store','access-control-allow-origin':ORIGINS.has(o)?o:'https://jbottsstudio.com','vary':'Origin','access-control-allow-headers':'Authorization, Content-Type','access-control-allow-methods':'GET, POST, OPTIONS','x-content-type-options':'nosniff'}}
function response(r,value,status=200){return Response.json(value,{status,headers:headers(r)})}
function fail(r,error,status){return response(r,{error},status)}
function token(r){let v=r.headers.get('authorization')||'';return v.startsWith('Bearer ')?v.slice(7):''}
function hex(n){return Array.from(crypto.getRandomValues(new Uint8Array(n)),v=>v.toString(16).padStart(2,'0')).join('')}
async function sha(s){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('')}
async function dbReady(db){await db.batch(schema.map(s=>db.prepare(s)))}
async function enabled(db){try{return !!(await db.prepare('SELECT enabled FROM settings WHERE id=1').first())?.enabled}catch(e){if(String(e).includes('no such table'))return false;throw e}}
function empty(now,expired=false){return {enabled:false,expired,messages:[],online:0,requests:[],serverNow:toISO(now)}}
async function purge(db){try{await db.batch(['DELETE FROM messages','DELETE FROM requests','DELETE FROM sessions','DELETE FROM blocks','UPDATE settings SET enabled=0 WHERE id=1'].map(s=>db.prepare(s)))}catch(e){if(!String(e).includes('no such table'))throw e}}
async function read(db,now){if(now>=END)return empty(now,true);if(!await enabled(db))return empty(now);const [m,p,c]=await db.batch([db.prepare('SELECT id,sessionId,nick,text,at,kind FROM messages ORDER BY id DESC LIMIT 100'),db.prepare("SELECT id,sessionId,nick,videoId,title,at,status FROM requests ORDER BY id DESC LIMIT 60"),db.prepare("SELECT COUNT(*) AS n FROM sessions s LEFT JOIN blocks b ON s.norm=b.norm WHERE s.active>? AND (b.mode IS NULL OR b.mode!='ban')").bind(now-75000)]);return {enabled:true,expired:false,messages:m.results.reverse().map(x=>({...x,at:toISO(x.at)})),requests:p.results.reverse().map(x=>({...x,at:toISO(x.at)})),online:c.results[0]?.n||0,serverNow:toISO(now)}}
async function isHost(r){const key=token(r);if(!key||key.length>256)return false;for(let tries=0;tries<2;tries++){let current=await fetch(PARTY,{headers:{'cache-control':'no-cache'}});if(!current.ok)return false;let s=await current.json();let check=await fetch(PARTY,{method:'POST',headers:{'content-type':'application/json','authorization':'Bearer '+key},body:JSON.stringify({revision:s.revision})});if(check.ok)return true;if(check.status!==409)return false}return false}
async function body(r){if(Number(r.headers.get('content-length'))>4096)return null;let raw=await r.text();if(raw.length>4096)return null;try{let o=JSON.parse(raw||'{}');return o&&typeof o==='object'&&!Array.isArray(o)?o:null}catch{return null}}
async function session(db,r){const t=token(r);if(!/^[0-9a-f]{64}$/.test(t))return null;return await db.prepare('SELECT s.*,b.mode AS block FROM sessions s LEFT JOIN blocks b ON s.norm=b.norm WHERE token_hash=?').bind(await sha(t)).first()}
async function admin(db,r,b,now){if(!await isHost(r))return fail(r,'unauthorized',401);await dbReady(db);if(b.action==='enable'||b.action==='disable'){await db.prepare('UPDATE settings SET enabled=? WHERE id=1').bind(b.action==='enable'?1:0).run();if(b.action==='disable')await db.prepare('UPDATE sessions SET active=0').run()}else if(['mute','ban','unmute','unban'].includes(b.action)){let norm;if(typeof b.sessionId==='string'){norm=(await db.prepare('SELECT norm FROM sessions WHERE id=?').bind(b.sessionId).first())?.norm}else if(typeof b.nick==='string'){norm=clean(b.nick,24)?.toLowerCase()}if(!norm)return fail(r,'invalid_target',400);if(b.action.startsWith('un'))await db.prepare('DELETE FROM blocks WHERE norm=?').bind(norm).run();else await db.prepare('INSERT INTO blocks(norm,mode) VALUES(?,?) ON CONFLICT(norm) DO UPDATE SET mode=excluded.mode').bind(norm,b.action).run()}else if(['delete','approve','reject'].includes(b.action)){if(!Number.isInteger(b.id)||b.id<1)return fail(r,'invalid_id',400);if(b.action==='delete')await db.prepare('DELETE FROM messages WHERE id=?').bind(b.id).run();else{let res=await db.prepare("UPDATE requests SET status=? WHERE id=? AND status='pending'").bind(b.action==='approve'?'approved':'rejected',b.id).run();if(!res.meta.changes)return fail(r,'request_not_pending',409)}}else if(b.action==='announce'){const title=clean(b.title,150);if(!title)return fail(r,'invalid_text',400);const res=await db.prepare("INSERT INTO messages(sessionId,nick,text,at,kind) SELECT NULL,'MOSH PIT',?,?,'system' WHERE NOT EXISTS (SELECT 1 FROM messages WHERE kind='system' AND text=? AND at>?)").bind('NOW PLAYING: '+title,now,'NOW PLAYING: '+title,now-30000).run()}else return fail(r,'invalid_action',400);return response(r,await read(db,now))}
export default {async fetch(r,env){const now=Date.now(),db=env.CHAT_DB,path=new URL(r.url).pathname;try{
 if(r.method==='OPTIONS')return new Response(null,{status:204,headers:headers(r)});
 if(now>=END){if(db)await purge(db);return r.method==='GET'&&path==='/chat'?response(r,empty(now,true)):fail(r,'party_ended',410)}
 if(r.method==='GET'&&path==='/chat')return response(r,db?await read(db,now):empty(now));
 if(r.method!=='POST'||!['/join','/heartbeat','/message','/request','/admin'].includes(path))return fail(r,'not_found',404);
 if(!db)return fail(r,'storage_unavailable',503);
 const b=await body(r);if(!b)return fail(r,'invalid_json',400);
 if(path==='/admin')return await admin(db,r,b,now);
 if(!await enabled(db))return fail(r,'chat_disabled',403);
 if(path==='/join'){const nick=clean(b.nick,24);if(!nick||!(/^[\p{L}\p{N} _-]+$/u.test(nick))||/^(?:admin|moderator|mosh pit|system|host|jbottsstudio)$/i.test(nick))return fail(r,'invalid_nickname',400);const norm=nick.toLowerCase();if(await db.prepare("SELECT 1 AS n FROM blocks WHERE norm=? AND mode='ban'").bind(norm).first())return fail(r,'banned',403);
 const count=(await db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE joined>?').bind(now-60000).first())?.n||0;if(count>=40)return fail(r,'join_rate_limited',429);
 if(await db.prepare('SELECT 1 AS n FROM sessions WHERE norm=? AND active>?').bind(norm,now-75000).first())return fail(r,'nickname_in_use',409);
 const t=hex(32),id=hex(16);await db.prepare('INSERT INTO sessions(id,token_hash,nick,norm,joined,active) VALUES(?,?,?,?,?,?)').bind(id,await sha(t),nick,norm,now,now).run();return response(r,{token:t,nick,sessionId:id})}
 const s=await session(db,r);if(!s)return fail(r,'invalid_session',401);if(s.block==='ban')return fail(r,'banned',403);if(s.joined<now-43200000)return fail(r,'session_expired',401);
 if(path==='/heartbeat'){if(s.active<now-15000)await db.prepare('UPDATE sessions SET active=? WHERE id=?').bind(now,s.id).run();return response(r,{ok:true})}
 if(s.block==='mute')return fail(r,'muted',403);
 if(path==='/message'){const t=clean(b.text,240);if(!t)return fail(r,'invalid_text',400);const updated=await db.prepare('UPDATE sessions SET last_message=?,active=? WHERE id=? AND last_message<=?').bind(now,now,s.id,now-3500).run();if(!updated.meta.changes)return fail(r,'rate_limited',429);await db.prepare('INSERT INTO messages(sessionId,nick,text,at,kind) VALUES(?,?,?,?,?)').bind(s.id,s.nick,t,now,'chat').run();return response(r,{ok:true})}
 if(path==='/request'){let title=clean(b.title,150);if(typeof b.videoId!=='string'||!/^[\w-]{11}$/.test(b.videoId)||!title)return fail(r,'invalid_song',400);if(await db.prepare("SELECT 1 AS n FROM requests WHERE videoId=? AND status='pending'").bind(b.videoId).first())return fail(r,'already_requested',409);let u=await db.prepare('UPDATE sessions SET last_request=?,active=? WHERE id=? AND last_request<=?').bind(now,now,s.id,now-30000).run();if(!u.meta.changes)return fail(r,'rate_limited',429);await db.prepare('INSERT INTO requests(sessionId,nick,videoId,title,at) VALUES(?,?,?,?,?)').bind(s.id,s.nick,b.videoId,title,now).run();return response(r,{ok:true})}
 return fail(r,'not_found',404)
 }catch{return fail(r,'temporarily_unavailable',503)}},async scheduled(event,env,ctx){if(Date.now()>=END&&env.CHAT_DB)ctx.waitUntil(purge(env.CHAT_DB))}};
