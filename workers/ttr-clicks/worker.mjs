const ORIGINS = new Set(['https://jbottsstudio.com','https://www.jbottsstudio.com','https://jbotts-astra.github.io']);
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const MINUTE_CAP = 30; // Global flood guard without storing visitor identifiers.

function reply(data, status = 200, origin = null) {
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Vary': 'Origin' };
  if (origin && ORIGINS.has(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return new Response(JSON.stringify(data), { status, headers });
}
async function aggregate(db) {
  const row = await db.prepare(`SELECT
    COUNT(CASE WHEN is_test = 0 THEN 1 END) AS total,
    COUNT(CASE WHEN is_test = 0 AND placement = 'homepage' THEN 1 END) AS homepage,
    COUNT(CASE WHEN is_test = 0 AND placement = 'game' THEN 1 END) AS game,
    MAX(CASE WHEN is_test = 0 THEN clicked_at END) AS lastClickAt,
    COUNT(CASE WHEN is_test = 1 THEN 1 END) AS testTotal
    FROM badge_clicks`).first();
  return row;
}
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    try {
      if (url.pathname === '/stats' && request.method === 'GET') return reply(await aggregate(env.DB), 200, origin);
      if (url.pathname !== '/click') return reply({error: 'not found'}, 404, origin);
      if (request.method !== 'POST' || !ORIGINS.has(origin)) return reply({error: 'forbidden'}, 403, origin);
      if (!request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded')) return reply({error: 'invalid type'}, 415, origin);
      // Read at most 512 bytes to avoid unbounded bodies (Content-Length may be missing).
      const reader = request.body?.getReader();
      let size = 0;
      let body = '';
      const decoder = new TextDecoder();
      if (!reader) return reply({error: 'missing body'}, 400, origin);
      for (;;) {
        const {value, done} = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 512) { await reader.cancel(); return reply({error:'body too large'}, 413, origin); }
        body += decoder.decode(value, {stream:true});
      }
      body += decoder.decode();
      const form = new URLSearchParams(body);
      const id = form.get('id'), placement = form.get('placement');
      const test = form.get('test') === '1' ? 1 : 0;
      if (!UUID.test(id || '') || !['homepage','game'].includes(placement)) return reply({error:'invalid event'}, 400, origin);
      if (request.cf?.botManagement?.verifiedBot) return reply({accepted:false, reason:'bot'}, 202, origin);
      const now = Date.now();
      const insert = await env.DB.prepare(`INSERT OR IGNORE INTO badge_clicks (event_id, clicked_at, placement, is_test)
        SELECT ?, ?, ?, ? WHERE
        (SELECT count(*) FROM badge_clicks WHERE clicked_at >= ? AND is_test = ?) < ?`)
        .bind(id, now, placement, test, now-60000, test, MINUTE_CAP).run();
      const recorded = insert.meta.changes === 1;
      if (recorded && !test && env.EMAIL && env.EMAIL_FROM && env.EMAIL_TO) {
        // Fixed verified destination only. Do not log or return addresses.
        ctx.waitUntil((async () => {
          try {
            await env.EMAIL.send({ from: env.EMAIL_FROM, to: env.EMAIL_TO,
              subject: 'TTR Play badge click',
              text: 'A Google Play badge click was recorded on the '+placement+' page at '+new Date(now).toISOString()+'. This is a click, not an install.' });
          } catch { /* D1 count remains durable; polling provides fallback. */ }
        })());
      }
      return reply({accepted:recorded, test:!!test}, recorded ? 201 : 202, origin);
    } catch {
      return reply({error:'tracking temporarily unavailable'}, 503, origin);
    }
  }
};
