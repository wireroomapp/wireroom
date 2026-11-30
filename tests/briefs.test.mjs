// AI Intel Briefs (lib/briefs.mjs): what the model reads, and the checks on what it writes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { briefInput, briefRequest, parseBriefReply, validateBriefs, briefRegion, copiedSentences, applyRewrites, REGIONS } from "../lib/briefs.mjs";

const now = new Date("2026-11-29T18:00:00Z");
const hoursAgo = (h) => new Date(now - h * 3600000).toISOString();
const cache = { countries: {
  ua: {
    official: [{ headline: "President signs decree on air defense funding", url: "https://www.president.gov.ua/a", source: "President of Ukraine", publishedAt: hoursAgo(2) }],
    independent: [
      { headline: "Russian drones hit Kharkiv power station, 3 injured", url: "https://kyivindependent.com/b", source: "The Kyiv Independent", publishedAt: hoursAgo(3) },
      { headline: "Kharkiv power plant struck overnight", url: "https://news.google.com/rss/articles/c", source: "Reuters", publishedAt: hoursAgo(4) },
      { headline: "Old story", url: "https://kyivpost.com/old", source: "Kyiv Post", publishedAt: hoursAgo(80) },
      { headline: "Football club wins cup", url: "https://kyivpost.com/sport", source: "Kyiv Post", publishedAt: hoursAgo(1) },
    ],
  },
  ru: { official: [], independent: [{ headline: "Moscow airport closes briefly after drone alert", url: "https://meduza.io/d", source: "Meduza", publishedAt: hoursAgo(5) }] },
} };
const region = REGIONS.find((r) => r.id === "ukraine-russia");
const items = briefInput(cache, region, { hiddenUrls: { "https://kyivpost.com/sport": "sports" }, snippets: { "https://kyivindependent.com/b": "Three people were injured when drones struck the plant." }, now });

test("the model reads the last day's reports, newest first, without hidden or old ones", () => {
  assert.deepEqual(items.map((i) => i.outlet), ["President of Ukraine", "The Kyiv Independent", "Reuters", "Meduza"]);
  assert.equal(items[0].type, "official");
  assert.equal(items[1].description, "Three people were injured when drones struck the plant.");
  const body = JSON.parse(JSON.stringify(briefRequest(items, region)));
  assert.match(body.system, /Ukraine, Russia/, "the model is told which countries the brief is about");
  assert.ok(!body.messages[0].content.includes("https://"), "links are not sent; the model cites ids");
});

test("cited, sourced sentences are kept and credited from their citations", () => {
  const reply = { briefs: [{ title: "Drone strike on Kharkiv power station", sentences: [
    { text: "Drones struck a power station in Kharkiv, injuring 3 people.", cite: ["r2", "r3"] },
    { text: "Ukraine's president signed a decree on funding air defense.", cite: ["r1"] },
  ] }] };
  const { briefs, dropped } = validateBriefs(reply, items, { now });
  assert.equal(dropped.length, 0);
  assert.equal(briefs[0].singleSource, false);
  assert.deepEqual(briefs[0].outlets, ["The Kyiv Independent", "Reuters", "President of Ukraine"]);
  assert.deepEqual(briefs[0].sentences[0].sources.map((s) => s.url), ["https://kyivindependent.com/b", "https://news.google.com/rss/articles/c"]);
  assert.ok(!("description" in briefs[0].sentences[0].sources[0]), "descriptions never reach the public file");
});

test("sentences that cite nothing, cite unknown ids, invent numbers or copy wording are cut", () => {
  const reply = { briefs: [{ title: "Kharkiv strike", sentences: [
    { text: "Drones struck a power station in Kharkiv overnight.", cite: [] },
    { text: "Drones struck a power station in Kharkiv overnight.", cite: ["r99"] },
    { text: "Drones struck a power station in Kharkiv, injuring 12 people.", cite: ["r2"] },
    { text: "Officials said three people were injured when drones struck the plant overnight.", cite: ["r2"] },
    { text: "A drone attack damaged a Kharkiv power plant overnight.", cite: ["r2", "r3"] },
  ] }] };
  const { briefs, dropped } = validateBriefs(reply, items, { now });
  assert.deepEqual(dropped.map((d) => d.why), ["no citation", "cites a report it wasn't given", "number 12 isn't in its sources", "copies a source's wording"]);
  assert.equal(briefs[0].sentences.length, 1);
});

test("a sentence may name an outlet only if it cites that outlet", () => {
  const reply = { briefs: [{ title: "Kharkiv strike", sentences: [
    { text: "Reuters said a drone attack damaged a Kharkiv power plant overnight.", cite: ["r2"] },
    { text: "Per Reuters, a drone attack damaged a Kharkiv power plant overnight.", cite: ["r2", "r3"] },
  ] }] };
  const { briefs, dropped } = validateBriefs(reply, items, { now });
  assert.deepEqual(dropped.map((d) => d.why), ["names Reuters, which it doesn't cite"]);
  assert.equal(briefs[0].sentences.length, 1);
});

test("a topic only one outlet reported gets one sentence and a label", () => {
  const reply = { briefs: [{ title: "Moscow airport drone alert", sentences: [
    { text: "A Moscow airport closed briefly after a drone alert.", cite: ["r4"] },
    { text: "Flights resumed later, the outlet said.", cite: ["r4"] },
  ] }] };
  const { briefs } = validateBriefs(reply, items, { now });
  assert.equal(briefs[0].sentences.length, 1);
  assert.equal(briefs[0].note, "Only Meduza has reported this so far");
});

test("a one-outlet brief whose main sentence was cut is dropped, not shown with a leftover", () => {
  const { briefs, dropped } = validateBriefs({ briefs: [{ title: "Moscow airport drone alert", sentences: [
    { text: "A Moscow airport closed briefly after a drone alert.", cite: [] },
    { text: "Flights resumed later in the day.", cite: ["r4"] },
  ] }] }, items, { now });
  assert.equal(briefs.length, 0);
  assert.ok(dropped.some((d) => /lost its main sentence/.test(d.why)));
});

test("a title with an invented number, or a brief with nothing left, is dropped", () => {
  const { briefs, dropped } = validateBriefs({ briefs: [
    { title: "40 injured in Kharkiv", sentences: [{ text: "Drones struck a power station in Kharkiv.", cite: ["r2", "r3"] }] },
    { title: "Empty", sentences: [{ text: "Nothing cited here at all, really.", cite: [] }] },
  ] }, items, { now });
  assert.equal(briefs.length, 0);
  assert.ok(dropped.some((d) => /title has a number/.test(d.why)));
  assert.ok(dropped.some((d) => d.why === "no sentences left"));
});

test("the model's reply is read even with text around it", () => {
  assert.deepEqual(parseBriefReply('Here you go:\n{"briefs":[]}\nDone.'), { briefs: [] });
  assert.equal(parseBriefReply("no json"), null);
});

test("a whole region, with the API faked", async () => {
  const fake = async () => ({ ok: true, json: async () => ({ content: [{ type: "text", text: JSON.stringify({ briefs: [{ title: "Kharkiv strike", sentences: [{ text: "Drones struck a power station in Kharkiv.", cite: ["r2", "r3"] }] }] }) }], usage: { input_tokens: 10, output_tokens: 5 } }) });
  const r = await briefRegion(cache, region, { apiKey: "x", fetchImpl: fake, now, hiddenUrls: {}, snippets: {} });
  assert.equal(r.briefs.length, 1);
  const err = await briefRegion(cache, region, { apiKey: "x", fetchImpl: async () => ({ ok: false, status: 401 }), now });
  assert.match(err.error, /API key/);
});

test("a sentence that copies is sent back once to be reworded", async () => {
  const reply = { briefs: [{ title: "Kharkiv strike", sentences: [{ text: "Officials said three people were injured when drones struck the plant overnight.", cite: ["r2", "r3"] }] }] };
  const copied = copiedSentences(reply, items);
  assert.equal(copied.length, 1);
  assert.equal(applyRewrites(copied, '{"rewrites":[{"n":0,"text":"A drone attack on the Kharkiv plant left 3 people hurt."}]}'), 1);
  const { briefs } = validateBriefs(reply, items, { now });
  assert.equal(briefs[0].sentences[0].text, "A drone attack on the Kharkiv plant left 3 people hurt.");
  assert.equal(applyRewrites(copied, "not json"), 0);

  let calls = 0;
  const fake = async () => ({ ok: true, json: async () => ({ content: [{ type: "text", text: ++calls === 1
    ? JSON.stringify({ briefs: [{ title: "Kharkiv strike", sentences: [{ text: "Officials said three people were injured when drones struck the plant overnight.", cite: ["r2", "r3"] }] }] })
    : '{"rewrites":[{"n":0,"text":"Drones hit the Kharkiv plant overnight and 3 people were hurt."}]}' }], usage: { input_tokens: 1, output_tokens: 1 } }) });
  const r = await briefRegion(cache, region, { apiKey: "x", fetchImpl: fake, now, hiddenUrls: {}, snippets: { "https://kyivindependent.com/b": "Three people were injured when drones struck the plant." } });
  assert.equal(calls, 2);
  assert.equal(r.reworded, 1);
  assert.equal(r.briefs[0].sentences[0].text, "Drones hit the Kharkiv plant overnight and 3 people were hurt.");
});
