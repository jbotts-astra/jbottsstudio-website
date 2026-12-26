import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from './worker.mjs';

const origin = 'https://jbottsstudio.com';
const endpoint = 'https://ttr-clicks.jbottsstudio.workers.dev';
test('only valid human-shaped badge-click events contribute, tests and retries excluded', async () => {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
  const env={ DB: {prepare(s) {
    const statement=sql.prepare(s);
    const wrapped=(args)=>({
      first:async()=>statement.get(...args),
      run:async()=>({meta:{changes:statement.run(...args).changes}}),
      bind:(...bind)=>wrapped(bind)
    });
    return wrapped([]);
  }}, EMAIL_FROM:'from@example.com', EMAIL_TO:'to@example.com',
  EMAIL:{send:async(m)=>emails.push(m)} };
  const emails=[], tasks=[];
  const ctx={waitUntil(p){tasks.push(p)}};
  const click = (fields, from=origin)=>worker.fetch(new Request(endpoint+'/click', {
    method:'POST',headers:{Origin:from},body:new URLSearchParams(fields)
  }),env,ctx);
  const stats = async()=>await (await worker.fetch(new Request(endpoint+'/stats'),env,ctx)).json();
  const id=crypto.randomUUID();
  assert.equal((await click({id,placement:'homepage'})).status,201);
  assert.equal((await click({id,placement:'homepage'})).status,202);
  assert.equal((await click({id:crypto.randomUUID(),placement:'game',test:'1'})).status,201);
  assert.equal((await click({id:crypto.randomUUID(),placement:'game'})).status,201);
  assert.equal((await click({id:crypto.randomUUID(),placement:'bad'})).status,400);
  assert.equal((await click({id:'x',placement:'game'})).status,400);
  assert.equal((await click({id:crypto.randomUUID(),placement:'game'},'https://spam.example')).status,403);
  assert.equal((await worker.fetch(new Request(endpoint+'/click'),env,ctx)).status,403);
  const result=await stats();
  assert.equal(result.total,2);assert.equal(result.homepage,1);
  assert.equal(result.game,1);assert.equal(result.testTotal,1);
  assert.ok(result.lastClickAt>0);
  await Promise.all(tasks);
  assert.equal(emails.length,2);
  for(let i=0;i<28;i++) assert.equal((await click({id:crypto.randomUUID(),placement:'game'})).status,201);
  assert.equal((await click({id:crypto.randomUUID(),placement:'game'})).status,202);
  assert.equal((await stats()).total,30);
  assert.deepEqual(sql.prepare('PRAGMA table_info(badge_clicks)').all().map(r=>r.name),['event_id','clicked_at','placement','is_test']);
  sql.close();
});
