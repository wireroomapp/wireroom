import { test } from "node:test";
import assert from "node:assert/strict";
import { POST_ID, cardFor, sharePageHtml, previewSvg, previewPng, fetchPost, SITE, withRef } from "../lib/sharePreview.mjs";

const ID = "11111111-1111-4111-8111-111111111111";
const map = (extra = {}) => ({
  id: ID, kind: "map", title: "Map <b>title</b> & \"quotes\"", body: "", hidden: false,
  created_at: "2026-12-06T20:00:00Z", edited_at: null, author: { username: "jango" },
  annotations: [
    { type: "marker", x: 0.48, y: -0.97, label: "Moscow <script>", color: "#ff4d4d", pins: [] },
    { type: "marker", x: -0.002, y: -0.9, label: "London", color: "#4da3ff", pins: [] },
    { type: "text", x: 0.16, y: -1.15, text: "A note", pins: [] },
    { type: "line", x1: -0.002, y1: -0.9, x2: 0.48, y2: -0.97 },
  ],
  ...extra,
});

test("post ids are checked", () => {
  assert.ok(POST_ID.test(ID));
  assert.ok(!POST_ID.test("../etc"));
  assert.ok(!POST_ID.test(ID + "x"));
});

test("a map post's card points at its picture and opens the post", () => {
  const c = cardFor(map());
  assert.equal(c.url, `${SITE}/p/${ID}`);
  assert.equal(c.to, `${SITE}/?post=${ID}`);
  assert.match(c.image, new RegExp(`/p/${ID}/preview\\.png\\?v=\\d+$`));
  assert.match(c.description, /A map by @jango on Wire Room: 2 markers/);
});

test("other posts and missing posts get the plain Wire Room picture", () => {
  assert.match(cardFor({ ...map(), kind: "post", title: "", body: "Hello there" }).image, /og-image-v2\.jpg$/);
  const none = cardFor(null);
  assert.equal(none.title, "Wire Room");
  assert.equal(none.to, `${SITE}/?community=1`);
});

test("the page escapes what people wrote and carries the card tags", () => {
  const html = sharePageHtml(cardFor(map({ title: "</title><script>alert(1)</script>" })));
  assert.ok(!html.includes("<script>alert(1)"));
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  assert.match(html, /<meta property="og:image" content="https:\/\/[^"]+preview\.png/);
  assert.match(html, /location\.replace\("https:\/\/[^"]+\?post=/);
});

test("the picture is a PNG, and text in it is escaped", () => {
  const svg = previewSvg(map());
  assert.ok(!svg.includes("<script>"));
  assert.ok(svg.includes("Moscow &lt;script&gt;"));
  const png = previewPng(map());
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
});

test("odd drawings still draw", () => {
  for (const annotations of [[], [{ type: "nonsense" }], [{ type: "marker", x: 0, y: 0 }], null]) {
    const png = previewPng(map({ id: "22222222-2222-4222-8222-22222222222" + (annotations ? annotations.length : 9), annotations }));
    assert.ok(png.length > 1000);
  }
});

test("hidden or missing posts aren't shown, and bad ids never reach the database", async () => {
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_KEY = "sb_publishable_test";
  let calls = 0;
  const fake = (rows) => async () => { calls++; return { ok: true, json: async () => rows }; };
  assert.equal(await fetchPost("../x", { fetchImpl: fake([]) }), null);
  assert.equal(calls, 0);
  assert.equal(await fetchPost("33333333-3333-4333-8333-333333333333", { fetchImpl: fake([{ ...map(), hidden: true }]) }), null);
  assert.equal((await fetchPost("44444444-4444-4444-8444-444444444444", { fetchImpl: fake([map()]) })).title, map().title);
  assert.equal(calls, 2);
});

test("the platform tag carries on to the post, and only plain tags do", () => {
  assert.equal(withRef(`${SITE}/?post=${ID}`, "x"), `${SITE}/?post=${ID}&ref=x`);
  assert.equal(withRef(`${SITE}/?post=${ID}`, "Discord"), `${SITE}/?post=${ID}&ref=discord`);
  assert.equal(withRef(`${SITE}/?post=${ID}`, undefined), `${SITE}/?post=${ID}`);
  assert.equal(withRef(`${SITE}/?post=${ID}`, ["x", "y"]), `${SITE}/?post=${ID}`);
  assert.equal(withRef(`${SITE}/?post=${ID}`, "x\"><script>"), `${SITE}/?post=${ID}`);
  assert.equal(withRef(`${SITE}/?post=${ID}`, "a".repeat(25)), `${SITE}/?post=${ID}`);
});
