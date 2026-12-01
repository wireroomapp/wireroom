// Dec 1, 2026: the editor's relevance score, reports about no particular country, the score a
// hand-made country rule needs, and not translating hidden reports.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseVerdicts, requestBody, hiddenReports, hiddenLabel, panelKeeps, reportKey, REVIEW_VERSION, NO_COUNTRY, RULE_MIN_SCORE, SYSTEM_PROMPT } from "../lib/ai-check.mjs";
import { translateCache, emptyMemory } from "../lib/translate.mjs";

const NOW = new Date("2026-12-01T20:00:00Z");
const item = (id, headline, extra = {}) => ({ id, headline, url: `https://example.com/${id}`, source: "Outlet", sourceType: "independent", publishedAt: "2026-12-01T12:00:00Z", ...extra });

test("the prompt carries the editor's rules", () => {
  assert.match(SYSTEM_PROMPT, /"score" from 1 to 5/);
  assert.match(SYSTEM_PROMPT, /bail hearings/);
  assert.match(SYSTEM_PROMPT, /describes her despair/);
  assert.match(SYSTEM_PROMPT, /Islamic State propagandist's sentence\) scores at least 3/);
  assert.doesNotMatch(SYSTEM_PROMPT, /crime or courts of national significance/, "crime is no longer kept by default");
});

test("a score of 1 or 2 hides the report, 3 and up keeps it", () => {
  const batch = [item("a", "Woman stabbed to death in Daejeon"), item("b", "Kim in Beijing for talks with Xi"), item("c", "Report"), item("d", "Report two")];
  const v = parseVerdicts('[{"i":0,"score":1,"keep":true,"topic":"crime","countries":["KR"],"event":false},{"i":1,"score":5,"keep":true,"topic":"diplomacy","countries":["KP","CN"],"event":false},{"i":2,"keep":true,"event":false},{"i":3,"score":9,"keep":true,"event":false}]', batch, NOW);
  const a = v.get(reportKey(batch[0]));
  assert.deepEqual([a.keep, a.score, a.v], [false, 1, REVIEW_VERSION], "a low score wins over a stray keep: true");
  assert.deepEqual([v.get(reportKey(batch[1])).keep, v.get(reportKey(batch[1])).score], [true, 5]);
  assert.equal(v.get(reportKey(batch[2])).keep, true, "no score: keep as before");
  assert.ok(!("score" in v.get(reportKey(batch[2]))));
  assert.ok(!("score" in v.get(reportKey(batch[3]))), "an out-of-range score is ignored");
});

test("the AI is told which country's feed each report came from", () => {
  const body = requestBody([{ ...item("t", "Parliament passes budget"), feedCountry: "Poland" }, item("w", "Hackers hit a supplier")]);
  const lines = body.messages[0].content.split("\n").slice(1).map((l) => JSON.parse(l));
  assert.equal(lines[0].feed, "Poland");
  assert.ok(!("feed" in lines[1]));
});

test("reports about no particular country leave the country panels (new answers only)", () => {
  const ai = item("ai", "OpenAI seeks limits on superintelligent AI");
  const old = item("old", "Gold prices slip");
  const home = item("home", "Parliament passes budget");
  const cache = { countries: { id: { official: [], independent: [ai, old, home] } } };
  const verdicts = {
    [reportKey(ai)]: { v: 4, keep: true, score: 4, countries: [] },
    [reportKey(old)]: { v: 3, keep: true, countries: [] }, // an answer from before: unchanged
    [reportKey(home)]: { v: 4, keep: true, score: 4, countries: ["id"] },
  };
  const h = hiddenReports(cache, verdicts);
  assert.deepEqual(h.elsewhere, { [ai.url]: [NO_COUNTRY] });
  assert.equal(hiddenLabel(ai, "id", h), "not about one country");
  assert.equal(hiddenLabel(ai, null, h), undefined, "still in the global feed");
  assert.equal(hiddenLabel(old, "id", h), undefined);
  assert.equal(hiddenLabel(home, "id", h), undefined);
  assert.equal(hiddenLabel(ai, "id", h, { id: [NO_COUNTRY] }), undefined, "a panel can keep important ones with a rule");
});

test("a hand-made rule keeps only important news from the other country", () => {
  assert.equal(RULE_MIN_SCORE, 4);
  assert.equal(panelKeeps(["ir"], "ae", { ae: ["ir"] }, 4), true);
  assert.equal(panelKeeps(["ir"], "ae", { ae: ["ir"] }, 3), false);
  assert.equal(panelKeeps(["ir"], "ae", { ae: ["ir"] }), true, "no score (older answers): the rule applies as before");
  assert.equal(panelKeeps(["ae", "ir"], "ae", { ae: ["ir"] }, 1), true, "the panel's own news isn't held to it");
  const strike = item("s", "Iran fires missiles at tanker in Gulf of Oman");
  const couple = item("c", "British couple jailed in Iran resume hunger strike");
  const cache = { countries: { ae: { official: [], independent: [strike, couple] } } };
  const verdicts = {
    [reportKey(strike)]: { v: 4, keep: true, score: 5, countries: ["ir"] },
    [reportKey(couple)]: { v: 4, keep: true, score: 3, countries: ["gb", "ir"] },
  };
  const rules = { ae: ["ir"] };
  const h = hiddenReports(cache, verdicts, rules);
  assert.deepEqual(h.scores, { [strike.url]: 5, [couple.url]: 3 });
  assert.deepEqual(h.stats, { offTopic: 0, elsewhere: 1, keptByRule: 1 });
  assert.equal(hiddenLabel(strike, "ae", h, rules), undefined);
  assert.equal(hiddenLabel(couple, "ae", h, rules), "about GB, IR");
});

test("official statements and off-topic labels are handled as before", () => {
  const gov = item("g", "Minister meets ambassador", { sourceType: "official" });
  const off = item("o", "Best phone deals");
  const h = { urls: { [off.url]: "shopping", [gov.url]: "x" }, elsewhere: {}, scores: {} };
  assert.equal(hiddenLabel(gov, "us", h), undefined);
  assert.equal(hiddenLabel(off, "us", h), "shopping");
  assert.equal(hiddenLabel(off, null, h), "shopping");
  assert.equal(hiddenLabel(off, "us", null), undefined, "no review file: nothing hidden");
});

test("hidden reports aren't translated, unless another panel shows them", async () => {
  const shown = { id: "1", headline: "Sejm uchwalił budżet na przyszły rok", summary: "", url: "https://x.pl/1", publishedAt: "2026-12-01T10:00:00Z" };
  const hidden = { id: "2", headline: "Fałszywe wiadomości się pojawiają w sieci dla klientów", summary: "", url: "https://x.pl/2", publishedAt: "2026-12-01T10:00:00Z" };
  const sent = [];
  const provider = { name: "Fake", maxBatch: 50, async translate(texts) { sent.push(...texts.filter((t) => t.trim())); return texts.map((t) => ({ from: "pl", text: `EN ${t}` })); } };
  const cache = { countries: { pl: { official: [], independent: [shown, hidden] }, ua: { official: [], independent: [{ ...hidden }] } } };
  const skip = (it, countryId) => it.url === hidden.url && countryId === "pl";
  const { stats } = await translateCache(cache, emptyMemory(), { provider, now: NOW, skip });
  assert.equal(stats.hidden, 1);
  assert.deepEqual(sent.sort(), [shown.headline, hidden.headline].sort(), "the Ukrainian panel still shows it, so it's translated once");
  const only = { countries: { pl: { official: [], independent: [{ ...hidden, id: "3", headline: "Oszuści podszywają się pod kurierów w całej Polsce" }] } } };
  const sent2 = sent.length;
  const r2 = await translateCache(only, emptyMemory(), { provider, now: NOW, skip: () => true });
  assert.equal(r2.stats.hidden, 1);
  assert.equal(sent.length, sent2, "nothing sent");
});
