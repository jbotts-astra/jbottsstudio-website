import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker, { validateApplication } from "../src/worker.mjs";

const origin = "https://jbottsstudio.com";
const endpoint = "https://worker.example/v1/applications";
const fixture = {
  creator: "Test Creator", platform: "YouTube",
  channelUrl: "https://youtube.com/@testcreator?tracking=1#bio",
  email: "Test@example.com", reason: "Idle games", website: "", consent: true,
};
function setup() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync(new URL("../migrations/0001_intake.sql", import.meta.url), "utf8"));
  function prepare(sql, args = []) {
    return {
      bind: (...newArgs) => prepare(sql, newArgs),
      first: async () => sqlite.prepare(sql).get(...args) ?? null,
      run: async () => ({ success: true, meta: sqlite.prepare(sql).run(...args) }),
    };
  }
  const DB = { prepare, batch: async commands => Promise.all(commands.map(c => c.run())) };
  return { sqlite, env: { DB, ALLOWED_ORIGINS: origin, APPLICATIONS_ENABLED: "true", RATE_SECRET: "local-test-secret-00000000000000000000" } };
}
function request(body = fixture, opts = {}) {
  const { method = "POST", url = endpoint, requestOrigin = origin, ip = "198.51.100.10", type = "application/json" } = opts;
  const headers = { "Content-Type": type };
  if (requestOrigin) headers.Origin = requestOrigin;
  if (ip) headers["CF-Connecting-IP"] = ip;
  return new Request(url, { method, headers, ...(method === "POST" ? { body: JSON.stringify(body) } : {}) });
}
test("validate and canonicalize permitted data", () => {
  assert.deepEqual(validateApplication(fixture), { creator: "Test Creator", platform: "YouTube", channelUrl: "https://youtube.com/@testcreator", email: "test@example.com", reason: "Idle games" });
  for (const body of [
    null, [], { ...fixture, consent: false }, { ...fixture, email: "invalid" },
    { ...fixture, platform: "Bad" }, { ...fixture, creator: "" },
    { ...fixture, channelUrl: "javascript:alert(1)" },
    { ...fixture, channelUrl: "https://user:password@example.com" },
    { ...fixture, reason: "a".repeat(601) },
  ]) assert.throws(() => validateApplication(body));
});
test("new application stored, duplicate indistinguishable, no IP or activation", async () => {
  const { sqlite, env } = setup();
  for (let i = 0; i < 2; i++) {
    const response = await worker.fetch(request(), env);
    assert.equal(response.status, 202);
    assert.deepEqual(await response.json(), { ok: true });
    assert.equal(response.headers.get("access-control-allow-origin"), origin);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
  const rows = sqlite.prepare("SELECT * FROM creator_applications").all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].review_status, "pending");
  assert.equal(rows[0].contact_email, "test@example.com");
  assert.equal(rows[0].consent_version, "2026-12-28");
  assert.equal(JSON.stringify(sqlite.prepare("SELECT * FROM application_rate_limits").all()).includes("198.51.100.10"), false);
  const tableNames=sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r=>r.name);
  assert.deepEqual(tableNames.sort(), ["application_rate_limits", "creator_applications"]);
});
test("honeypot drops submissions without disclosing", async () => {
  const { sqlite, env } = setup();
  const response = await worker.fetch(request({ ...fixture, website: "spam" }), env);
  assert.equal(response.status, 202);
  assert.equal(sqlite.prepare("SELECT count(*) AS c FROM creator_applications").get().c, 0);
});
test("CORS, no GET/admin, no unauthenticated list", async () => {
  const { env } = setup();
  assert.equal((await worker.fetch(request(fixture, { method: "OPTIONS" }), env)).status, 204);
  assert.equal((await worker.fetch(request(fixture, { requestOrigin: "https://unrelated.example" }), env)).status, 403);
  assert.equal((await worker.fetch(request(fixture, { requestOrigin: null }), env)).status, 403);
  assert.equal((await worker.fetch(request(fixture, { method: "GET" }), env)).status, 405);
  assert.equal((await worker.fetch(request(fixture, { method: "GET", url: "https://worker.example/admin" }), env)).status, 404);
});
test("invalid, oversized, unavailable and wrong content types", async () => {
  const { env, sqlite } = setup();
  assert.equal((await worker.fetch(request({ ...fixture, consent: false }), env)).status, 400);
  assert.equal((await worker.fetch(request({ ...fixture, reason: "a".repeat(9000) }), env)).status, 413);
  assert.equal((await worker.fetch(request(fixture, { type: "text/plain" }), env)).status, 415);
  assert.equal((await worker.fetch(request(fixture, { ip: null }), env)).status, 503);
  assert.equal((await worker.fetch(request(), { ...env, APPLICATIONS_ENABLED: "false" })).status, 503);
  assert.equal((await worker.fetch(request(), { ...env, RATE_SECRET: "" })).status, 503);
  assert.equal(sqlite.prepare("SELECT count(*) AS c FROM creator_applications").get().c, 0);
});
test("per-IP and global limits enforced by atomic SQL", async () => {
  const { sqlite, env } = setup();
  for (let i = 0; i < 6; i++) assert.equal((await worker.fetch(request({ ...fixture, email: "test"+i+"@example.com" }), env)).status, 202);
  assert.equal((await worker.fetch(request(), env)).status, 429);
  const day = new Date().toISOString().slice(0, 10);
  sqlite.prepare("UPDATE application_rate_limits SET count = 200 WHERE day=? AND marker='global'").run(day);
  assert.equal((await worker.fetch(request(fixture, { ip: "198.51.100.11" }), env)).status, 429);
  assert.equal(sqlite.prepare("SELECT count(*) AS c FROM creator_applications").get().c, 6);
});
test("retention cleanup purges expired records and rate markers", async () => {
  const { sqlite, env } = setup();
  await worker.fetch(request(), env);
  sqlite.prepare("UPDATE creator_applications SET submitted_at='2000-01-01T00:00:00.000Z'").run();
  sqlite.prepare("UPDATE application_rate_limits SET day='2000-01-01'").run();
  let cleanup;
  await worker.scheduled({}, env, { waitUntil(promise) { cleanup = promise; } });
  await cleanup;
  assert.equal(sqlite.prepare("SELECT count(*) AS c FROM creator_applications").get().c, 0);
  assert.equal(sqlite.prepare("SELECT count(*) AS c FROM application_rate_limits").get().c, 0);
});
