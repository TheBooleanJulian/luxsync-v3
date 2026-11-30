import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { loadTicket, pruneTickets, saveTicket } from "../src/ziptickets.js";

function fakeD1() {
  const db = new DatabaseSync(":memory:");
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    async run() { db.prepare(sql).run(...args); return { success: true }; },
    async first() { return db.prepare(sql).get(...args) ?? null; },
  });
  return { prepare: (sql) => stmt(sql), raw: db };
}
const payload = { provider: "drive", refs: ["abc123abc123"], names: ["a.jpg"], source: "folder1", jobId: "job12345", zipName: "T1022 (part 2 of 3).zip" };

test("a ticket can be loaded again and again (download managers re-request the link)", async () => {
  const env = { DB: fakeD1() };
  const t0 = Date.parse("2026-11-30T08:00:00Z");
  const id = await saveTicket(env, payload, t0);
  assert.match(id, /^[0-9a-f]{32}$/);
  assert.deepEqual(await loadTicket(env, id, t0 + 60e3), payload);
  assert.deepEqual(await loadTicket(env, id, t0 + 23 * 3600e3), payload, "second request, hours later");
});

test("unknown, malformed and expired tickets load as null; the cron prunes old ones", async () => {
  const env = { DB: fakeD1() };
  const t0 = Date.parse("2026-11-30T08:00:00Z");
  const id = await saveTicket(env, payload, t0);
  assert.equal(await loadTicket(env, "0".repeat(32), t0), null);
  assert.equal(await loadTicket(env, "../../etc", t0), null);
  assert.equal(await loadTicket(env, undefined, t0), null);
  assert.equal(await loadTicket(env, id, t0 + 25 * 3600e3), null, "older than 24 h");
  const fresh = await saveTicket(env, payload, t0 + 24 * 3600e3);
  await pruneTickets(env, t0 + 25 * 3600e3);
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) AS n FROM zip_tickets").get().n, 1);
  assert.ok(await loadTicket(env, fresh, t0 + 25 * 3600e3));
});
