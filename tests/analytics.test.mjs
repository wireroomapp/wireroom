// src/analytics.js: returning-visitor counting and event names (Dec 7, 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { visitEvent, eventName, track, startAnalytics } from "../src/analytics.js";

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); }, data };
}

test("first visit, same-day revisit, then a return on a later day", () => {
  const store = memoryStorage();
  assert.equal(visitEvent(store, new Date(2026, 11, 7, 9)), "visit/first");
  assert.equal(visitEvent(store, new Date(2026, 11, 7, 21)), null, "counted once a day");
  assert.equal(visitEvent(store, new Date(2026, 11, 9, 8)), "visit/returning");
  assert.equal(store.data["wireroom-last-visit"], "2026-12-09", "only the date is stored");
});

test("no storage (private mode) counts as a first visit and never throws", () => {
  assert.equal(visitEvent(null, new Date(2026, 11, 7)), "visit/first");
  const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  assert.equal(visitEvent(broken, new Date(2026, 11, 7)), "visit/first");
});

test("event names are short, lowercase and safe", () => {
  assert.equal(eventName("open/country/UA"), "open/country/ua");
  assert.equal(eventName("Mode/Both "), "mode/both");
  assert.equal(eventName("  "), null);
  assert.ok(eventName("x".repeat(200)).length <= 80);
});

test("without a site code nothing loads and track does nothing", () => {
  assert.equal(startAnalytics(""), false);
  assert.doesNotThrow(() => track("open/global"));
});
