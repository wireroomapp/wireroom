// NEWS from publishers' own RSS feeds (lib/publisher-feeds.mjs, publisherItems in lib/feeds.mjs)
// and the same-story check (lib/dedupe.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { publisherItems, headlineRelevant, INDEPENDENT_SOURCES } from "../lib/feeds.mjs";
import { PUBLISHER_FEEDS, NO_FEED } from "../lib/publisher-feeds.mjs";
import { dedupeReports } from "../lib/dedupe.mjs";

const now = new Date().toISOString();
const bbc = { name: "BBC", domain: "bbc.com" };

test("a publisher's feed item keeps only headline, own link, date and outlet", () => {
  const items = publisherItems("gb", bbc, { domestic: true }, [
    { title: "Chancellor sets out <b>budget</b>", link: "https://www.bbc.co.uk/news/articles/x", isoDate: now, contentSnippet: "The outlet's own paragraph.", enclosure: { url: "https://ichef.bbci.co.uk/photo.jpg" } },
    { title: "Elsewhere", link: "https://news.google.com/rss/articles/y", isoDate: now },
    { title: "Premier League football: late winner", link: "https://www.bbc.com/sport/z", isoDate: now },
    { title: "No date", link: "https://www.bbc.com/news/q" },
    { title: "Old story", link: "https://www.bbc.com/news/old", isoDate: "2020-01-01T00:00:00Z" },
  ], Date.now() - 180 * 86400000);
  assert.equal(items.length, 1);
  assert.deepEqual(Object.keys(items[0]).sort(), ["isoDate", "link", "sourceName", "title", "via"]);
  assert.equal(items[0].title, "Chancellor sets out budget");
  assert.equal(items[0].link, "https://www.bbc.co.uk/news/articles/x");
});

test("a general feed must name the country; a home-news feed need not", () => {
  const feed = [{ title: "Parliament passes budget", link: "https://www.bbc.com/news/a", isoDate: now }, { title: "Iran says talks will resume", link: "https://www.bbc.com/news/b", isoDate: now }];
  assert.equal(publisherItems("ir", bbc, {}, feed).length, 1);
  assert.equal(publisherItems("gb", bbc, { domestic: true }, feed).length, 2);
});

test("snippets only when a feed is marked for them", () => {
  const feed = [{ title: "Budget day", link: "https://www.bbc.com/news/a", isoDate: now, contentSnippet: "Short summary." }];
  assert.ok(!("contentSnippet" in publisherItems("gb", bbc, { domestic: true }, feed)[0]));
  assert.equal(publisherItems("gb", bbc, { domestic: true, snippets: true }, feed)[0].contentSnippet, "Short summary.");
  for (const list of Object.values(PUBLISHER_FEEDS)) for (const feeds of Object.values(list)) for (const f of feeds) assert.ok(!f.snippets, `${f.url} shows snippets`);
});

test("every listed feed belongs to a publisher the country already uses", () => {
  for (const [country, byDomain] of Object.entries(PUBLISHER_FEEDS)) {
    for (const domain of Object.keys(byDomain)) {
      assert.ok((INDEPENDENT_SOURCES[country] || []).some((s) => s.domain === domain), `${country}: ${domain}`);
      assert.ok(!NO_FEED[domain] || domain === "bbc.com", `${domain} is listed twice`);
    }
  }
});

test("headline check: acronyms are whole words, accents don't matter", () => {
  assert.equal(headlineRelevant("ae", "UAE and Iran hold talks"), true);
  assert.equal(headlineRelevant("ae", "Iran warns Gulf states"), false);
  assert.equal(headlineRelevant("il", "Israeli strikes hit Gaza"), true);
  assert.equal(headlineRelevant("tr", "Türkiye hosts summit"), true);
  assert.equal(headlineRelevant("mx", "New Mexico wildfire spreads"), false);
  assert.equal(headlineRelevant("gb", "Ukraine talks continue in Geneva"), false);
});

test("the same story from Google News and the publisher's feed is kept once, with the publisher's link", () => {
  const g = { id: "ua-independent-1", countryId: "ua", source: "The Kyiv Independent", headline: "Kyiv hit overnight - The Kyiv Independent", url: "https://news.google.com/rss/articles/x" };
  const d = { id: "ua-independent-2", countryId: "ua", source: "The Kyiv Independent", headline: "Kyiv hit overnight", url: "https://kyivindependent.com/a" };
  const other = { id: "ua-independent-3", countryId: "ua", source: "Reuters", headline: "Kyiv hit overnight", url: "https://news.google.com/rss/articles/z" };
  assert.deepEqual(dedupeReports([g, other, d]).map((r) => r.id), ["ua-independent-2", "ua-independent-3"], "different outlets both stay");
  assert.equal(dedupeReports([d, g]).length, 1);
  assert.equal(dedupeReports([{ id: "a", headline: "" }, { id: "b", headline: "" }]).length, 2, "empty headlines are never merged");
});
