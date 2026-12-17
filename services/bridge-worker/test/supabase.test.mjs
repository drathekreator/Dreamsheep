import test from "node:test";
import assert from "node:assert/strict";
import { createSupabaseHistoryPruner, createSupabaseHistoryWriter, createSupabasePersistence, normalizePumpBoolean } from "../src/supabase.mjs";

test("Supabase persistence sends telemetry with service-role headers and normalized boolean pump_state", async () => {
  const requests = [];
  const persist = createSupabasePersistence({ url: "https://db.example", serviceRoleKey: "secret", fetchImpl: async (...args) => { requests.push(args); return { ok: true }; } });
  await persist({ device_id: "master-01", message_id: "m-1", timestamp: "2026-12-04T00:00:00Z", payload: { thi: 72, pump_state: "ON" } });
  await persist({ device_id: "master-01", message_id: "m-2", timestamp: "2026-12-04T00:01:00Z", payload: { thi: 72, pump_state: "COOLDOWN" } });

  assert.equal(requests[0][0], "https://db.example/rest/v1/telemetry");
  assert.equal(requests[0][1].headers.apikey, "secret");
  const body1 = JSON.parse(requests[0][1].body);
  assert.equal(body1.message_id, "m-1");
  assert.equal(body1.sequence, 0);
  assert.equal(body1.thi, 72);
  assert.equal(body1.pump_state, true);
  assert.deepEqual(body1.payload, { thi: 72, pump_state: "ON" });

  const body2 = JSON.parse(requests[1][1].body);
  assert.equal(body2.pump_state, false);
});

test("normalizePumpBoolean handles ON, OFF, COOLDOWN, boolean, and nullish values", () => {
  assert.equal(normalizePumpBoolean(true), true);
  assert.equal(normalizePumpBoolean("ON"), true);
  assert.equal(normalizePumpBoolean(false), false);
  assert.equal(normalizePumpBoolean("OFF"), false);
  assert.equal(normalizePumpBoolean("COOLDOWN"), false);
  assert.equal(normalizePumpBoolean(undefined), null);
  assert.equal(normalizePumpBoolean(null), null);
});

test("createSupabaseHistoryWriter posts idempotent array batch with on_conflict=message_id", async () => {
  const requests = [];
  const writeRows = createSupabaseHistoryWriter({
    url: "https://db.example/",
    serviceRoleKey: "secret",
    fetchImpl: async (...args) => { requests.push(args); return { ok: true }; },
  });

  await writeRows([{ device_id: "master-01", message_id: "h-1" }, { device_id: "master-01", message_id: "h-2" }]);
  assert.equal(requests.length, 1);
  assert.equal(requests[0][0], "https://db.example/rest/v1/telemetry?on_conflict=message_id");
  assert.match(requests[0][1].headers.Prefer, /resolution=merge-duplicates/);
  const parsed = JSON.parse(requests[0][1].body);
  assert.equal(Array.isArray(parsed), true);
  assert.equal(parsed.length, 2);
});

test("createSupabaseHistoryPruner deletes firebase-history rows missing from Firebase RTDB", async () => {
  const requests = [];
  const prune = createSupabaseHistoryPruner({
    url: "https://db.example/",
    serviceRoleKey: "secret",
    deviceId: "master-01",
    fetchImpl: async (url, init = {}) => {
      requests.push({ url, method: init.method || "GET" });
      if ((init.method || "GET") === "GET") {
        return {
          ok: true,
          json: async () => [
            { id: 101, firebase_key: "-P1" },
            { id: 102, firebase_key: "-P2-deleted" },
            { id: 103, firebase_key: "-P3-deleted" },
          ],
        };
      }
      return { ok: true, json: async () => [] };
    },
  });

  const res = await prune(new Set(["-P1"]));
  assert.equal(res.deleted, 2);
  assert.equal(requests.length, 2);
  assert.equal(requests[1].method, "DELETE");
  assert.match(requests[1].url, /id=in\.\(102,103\)/);
});
