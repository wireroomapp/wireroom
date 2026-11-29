// NEWS from GDELT (lib/gdelt.mjs) and the same-story check (lib/dedupe.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { gdeltQuery, gdeltItems, gdeltTime, fetchGdeltForCountry } from "../lib/gdelt.mjs";
import { dedupeReports } from "../lib/dedupe.mjs";
import { headlineRelevant } from "../lib/feeds.mjs";

test("the search names the country and only its publishers", () => {
  const q = gdeltQuery("ua");
  assert.match(q, /Ukraine/);
  assert.match(q, /domain:reuters\.com/);
  assert.match(q, /domain:kyivindependent\.com/);
  assert.doesNotMatch(gdeltQuery("us"), /U\.S\./, "terms GDELT can't search are left out");
  assert.match(gdeltQuery("gb"), /"United Kingdom"/, "phrases are quoted");
  assert.equal(gdeltQuery("zz"), null);
});

test("GDELT answers become headline + outlet + direct link, nothing else", () => {
  const json = { articles: [
    { url: "https://www.reuters.com/world/europe/a", title: "Ukraine says drones hit Russian refinery", seendate: "20261128T201500Z", domain: "reuters.com", socialimage: "https://img.reuters.com/x.jpg" },
    { url: "https://kyivindependent.com/b", title: "Kyiv hit by overnight missile attack", seendate: "20261128T190000Z" },
    { url: "https://example.com/c", title: "Ukraine story from an outlet we don't list", seendate: "20261128T200000Z" },
    { url: "https://apnews.com/d", title: "Stocks rise as investors eye Ukraine talks", seendate: "20261128T180000Z" },
    { url: "javascript:alert(1)", title: "Ukraine bad link", seendate: "20261128T180000Z" },
    { url: "https://apnews.com/e", title: "Ukraine no date", seendate: "" },
  ] };
  const items = gdeltItems("ua", json);
  assert.deepEqual(items.map((i) => i.sourceName), ["Reuters", "The Kyiv Independent"]);
  assert.equal(items[0].link, "https://www.reuters.com/world/europe/a");
  assert.equal(items[0].isoDate, "2026-11-28T20:15:00.000Z");
  assert.ok(!("socialimage" in items[0]) && !("contentSnippet" in items[0]), "no image, no text");
  assert.equal(gdeltTime("bad"), null);
});

test("GDELT's plain-text complaints are reported, not crashed on", async () => {
  const fake = async () => ({ ok: true, text: async () => "Please limit requests to one every 5 seconds" });
  const r = await fetchGdeltForCountry("ua", { fetchImpl: fake });
  assert.match(r.error, /limit requests/);
});

test("headline check: acronyms are whole words, accents don't matter", () => {
  assert.equal(headlineRelevant("ae", "UAE and Iran hold talks"), true);
  assert.equal(headlineRelevant("ae", "Iran warns Gulf states"), false, "an empty term no longer matches everything");
  assert.equal(headlineRelevant("il", "Israeli strikes hit Gaza"), true);
  assert.equal(headlineRelevant("mx", "New Mexico wildfire spreads"), false);
  assert.equal(headlineRelevant("ua", "Ukraine strikes Russian refinery - Reuters", "Reuters"), true);
});

test("the same story from Google News and GDELT is kept once, with the publisher's link", () => {
  const g = { id: "ua-independent-1", countryId: "ua", source: "AP", headline: "Ukrainians mark Famine Memorial Day - AP News", url: "https://news.google.com/rss/articles/x" };
  const d = { id: "ua-independent-2", countryId: "ua", source: "AP", headline: "Ukrainians mark Famine Memorial Day", url: "https://apnews.com/article/y" };
  const other = { id: "ua-independent-3", countryId: "ua", source: "Reuters", headline: "Ukrainians mark Famine Memorial Day", url: "https://news.google.com/rss/articles/z" };
  const out = dedupeReports([g, other, d]);
  assert.deepEqual(out.map((r) => r.id), ["ua-independent-2", "ua-independent-3"], "different outlets both stay");
  assert.equal(dedupeReports([d, g]).length, 1);
});
