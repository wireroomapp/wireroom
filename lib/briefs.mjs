// AI Intel Briefs: once a day, a short brief per hot region, written by an AI model from the
// headlines (and, where a publisher's feed has one, its short description) of the last day's
// OFFICIAL and NEWS reports. Never from article text.
//
// Rules the model is given, and that the code then checks (validateBriefs):
// - Each brief covers one event or topic, combining several outlets where possible.
// - Every sentence cites the reports it comes from, by the ids it was given. A sentence citing
//   anything it wasn't given, or nothing, is dropped. Outlet names are added by the code from
//   the cited reports, so a brief can't credit an outlet that didn't report it.
// - Every number in a sentence must appear in a report it cites (catches invented figures).
// - No copying: a sentence sharing 7 or more words in a row with a cited headline or
//   description is dropped.
// - A topic only one outlet reported gets one sentence, labelled "Only <outlet> has reported
//   this so far", with the link.
// The descriptions the model reads are never stored in the public data file (data/briefs.json
// holds the briefs, and each source's headline, outlet, date and link).

import { englishHeadline } from "./incidents.mjs";

export const BRIEF_MODEL = process.env.WIREROOM_BRIEF_MODEL || "claude-haiku-5-5";
export const BRIEF_EFFORT = process.env.WIREROOM_BRIEF_EFFORT || "medium";
export const BRIEF_EVERY_HOURS = 20; // "daily": the hourly job writes new briefs when the last are this old
const WINDOW_HOURS = 36; // reports considered for a brief
const MAX_INPUT = 140; // reports sent per region (newest first)
const MAX_BRIEFS = 5;
const MAX_SENTENCES = 5;
const COPY_RUN = 7; // words in a row shared with a source = copying

export const REGIONS = [
  { id: "ukraine-russia", name: "Ukraine & Russia", countries: ["ua", "ru"] },
  { id: "middle-east", name: "Middle East", countries: ["il", "ir", "sa", "ae", "eg", "tr"] },
  { id: "taiwan-china", name: "Taiwan Strait & China", countries: ["tw", "cn", "jp", "kr"] },
];

const SYSTEM_PROMPT = `You write short, neutral intelligence briefs for Wire Room, a news map.
You get numbered reports (id, type, outlet, date, headline, sometimes a short description). Group them by event or topic and write up to ${MAX_BRIEFS} briefs about the most significant topics, preferring topics that several outlets or a government reported.

Rules:
- Use ONLY what the reports say. No outside knowledge, no speculation, no predictions.
- Every sentence must cite the ids of the reports that support it, in "cite". Cite only ids you were given.
- Write in your own words. Never copy a headline or description, and never paraphrase one report sentence by sentence. Short quoted phrases of a few words are allowed only for official statements.
- Don't name news outlets in the text; Wire Room adds the outlet names from your citations. You may name governments, officials and organizations.
- State disputed claims as claims ("Russia's defense ministry said ...").
- Keep numbers exactly as the reports give them.
- If only ONE outlet reported a topic, write exactly one sentence for it.
- Otherwise 2 to ${MAX_SENTENCES} sentences, each one fact.
- Title: a plain, factual label of up to 10 words.

Answer with JSON only, no other text:
{"briefs":[{"title":"...","sentences":[{"text":"...","cite":["r1","r4"]}]}]}`;

const words = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").match(/[\p{L}\p{N}]+/gu) || [];
const numbers = (s) => (String(s || "").match(/\d[\d,.]*/g) || []).map((n) => n.replace(/[,.]+$/, "").replace(/,/g, "")).filter(Boolean);

// The region's reports from the last day and a half, newest first, without those the AI review
// hid as off-topic. Each gets a short id (r1, r2, ...) for the model to cite.
export function briefInput(cache, region, { hiddenUrls = {}, snippets = {}, now = new Date() } = {}) {
  const since = now.getTime() - WINDOW_HOURS * 3600000;
  const all = [];
  const seen = new Set();
  for (const c of region.countries) {
    const entry = cache.countries && cache.countries[c];
    if (!entry) continue;
    for (const type of ["official", "independent"]) {
      for (const r of entry[type] || []) {
        const t = Date.parse(r.publishedAt || "");
        if (!r.url || !r.headline || !(t >= since) || seen.has(r.url) || (type === "independent" && hiddenUrls[r.url])) continue;
        seen.add(r.url);
        all.push({ ...r, type, t, country: c });
      }
    }
  }
  all.sort((a, b) => b.t - a.t);
  return all.slice(0, MAX_INPUT).map((r, i) => ({
    id: `r${i + 1}`,
    type: r.type === "official" ? "official" : "news",
    outlet: r.source || "",
    date: new Date(r.t).toISOString().slice(0, 16).replace("T", " "),
    headline: englishHeadline(r), // the English translation when there is one
    original: r.headline,
    description: (snippets[r.url] || "").slice(0, 300),
    url: r.url,
    country: r.country,
    publishedAt: r.publishedAt,
  }));
}

export function briefRequest(items, model = BRIEF_MODEL) {
  const lines = items.map((it) => JSON.stringify({ id: it.id, type: it.type, outlet: it.outlet, date: it.date, headline: it.headline, ...(it.description ? { description: it.description } : {}) }));
  return {
    model,
    max_tokens: 8000, // thinking counts toward this; only what's written is billed
    output_config: { effort: BRIEF_EFFORT },
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: `Reports:\n${lines.join("\n")}` }],
  };
}

// The model's reply -> {briefs:[...]} or null. Tolerates text around the JSON.
export function parseBriefReply(text) {
  const s = String(text || "");
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try {
    const j = JSON.parse(s.slice(a, b + 1));
    return j && Array.isArray(j.briefs) ? j : null;
  } catch {
    return null;
  }
}

function sharesRun(text, source, n = COPY_RUN) {
  const a = words(text), b = words(source);
  if (a.length < n || b.length < n) return false;
  const grams = new Set();
  for (let i = 0; i + n <= b.length; i++) grams.add(b.slice(i, i + n).join(" "));
  for (let i = 0; i + n <= a.length; i++) if (grams.has(a.slice(i, i + n).join(" "))) return true;
  return false;
}

// The credibility check. Keeps only sentences that pass every rule; drops briefs with nothing
// left. Returns { briefs, dropped: [{ title, text, why }] } so the log can show what was cut.
export function validateBriefs(reply, items, { now = new Date() } = {}) {
  const byId = new Map(items.map((it) => [it.id, it]));
  const dropped = [];
  const out = [];
  const okYears = new Set([String(now.getUTCFullYear()), String(now.getUTCFullYear() - 1)]);
  for (const b of (reply && Array.isArray(reply.briefs) ? reply.briefs : []).slice(0, MAX_BRIEFS)) {
    const title = typeof b.title === "string" ? b.title.replace(/\s+/g, " ").trim().slice(0, 100) : "";
    const kept = [];
    for (const s of (Array.isArray(b.sentences) ? b.sentences : []).slice(0, MAX_SENTENCES)) {
      const text = typeof s.text === "string" ? s.text.replace(/\s+/g, " ").trim() : "";
      const cites = [...new Set((Array.isArray(s.cite) ? s.cite : []).map(String))];
      const why =
        text.length < 15 || text.length > 400 ? "length" :
        !cites.length ? "no citation" :
        cites.some((c) => !byId.has(c)) ? "cites a report it wasn't given" :
        null;
      if (why) { dropped.push({ title, text, why }); continue; }
      const sources = cites.map((c) => byId.get(c));
      const sourceText = sources.map((r) => `${r.headline} ${r.original} ${r.description}`).join(" ");
      const have = new Set(numbers(sourceText));
      const badNumber = numbers(text).find((n) => !have.has(n) && !okYears.has(n));
      if (badNumber) { dropped.push({ title, text, why: `number ${badNumber} isn't in its sources` }); continue; }
      if (sources.some((r) => sharesRun(text, r.headline) || sharesRun(text, r.original) || sharesRun(text, r.description))) { dropped.push({ title, text, why: "copies a source's wording" }); continue; }
      kept.push({ text, cites });
    }
    if (!title || !kept.length) { if (title || kept.length) dropped.push({ title, text: "", why: !title ? "no title" : "no sentences left" }); continue; }
    const allCited = [...new Set(kept.flatMap((s) => s.cites))].map((c) => byId.get(c));
    const titleNums = numbers(title).filter((n) => !okYears.has(n));
    const haveAll = new Set(numbers(allCited.map((r) => `${r.headline} ${r.original} ${r.description}`).join(" ")));
    if (titleNums.some((n) => !haveAll.has(n))) { dropped.push({ title, text: "", why: "title has a number its sources don't" }); continue; }
    const outlets = [...new Set(allCited.map((r) => r.outlet).filter(Boolean))];
    const single = outlets.length === 1;
    const sentences = (single ? kept.slice(0, 1) : kept).map((s) => ({
      text: s.text,
      sources: s.cites.map((c) => byId.get(c)).map((r) => ({ outlet: r.outlet, type: r.type, url: r.url, headline: r.original, publishedAt: r.publishedAt, country: r.country })),
    }));
    out.push({
      title,
      sentences,
      outlets,
      singleSource: single,
      ...(single ? { note: `Only ${outlets[0]} has reported this so far` } : {}),
      countries: [...new Set(allCited.map((r) => r.country))],
    });
  }
  return { briefs: out, dropped };
}

async function callModel(items, { apiKey, model, fetchImpl }) {
  const r = await fetchImpl("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    body: JSON.stringify(briefRequest(items, model)),
    signal: AbortSignal.timeout(180000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}${r.status === 401 ? " (check the API key)" : r.status === 400 ? " (check the model name or account credit)" : ""}`);
  const data = await r.json();
  const text = (data.content || []).filter((c) => c.type === "text").map((c) => c.text).join("");
  return { text, stop: data.stop_reason || "", usage: { in: Number(data.usage?.input_tokens) || 0, out: Number(data.usage?.output_tokens) || 0 } };
}

// One region: pick its reports, ask the model, check the answer. Never throws.
export async function briefRegion(cache, region, { apiKey, model = BRIEF_MODEL, fetchImpl = fetch, now = new Date(), ...inputOpts } = {}) {
  const items = briefInput(cache, region, { now, ...inputOpts });
  const base = { id: region.id, name: region.name, countries: region.countries, reportsRead: items.length };
  if (items.length < 3) return { ...base, briefs: [], dropped: [], error: "too few reports in the last day" };
  try {
    const res = await callModel(items, { apiKey, model, fetchImpl });
    const reply = parseBriefReply(res.text);
    if (!reply) return { ...base, briefs: [], dropped: [], usage: res.usage, error: `unreadable reply (stop: ${res.stop})` };
    const { briefs, dropped } = validateBriefs(reply, items, { now });
    return { ...base, briefs, dropped, usage: res.usage };
  } catch (e) {
    return { ...base, briefs: [], dropped: [], error: String(e.message || e).slice(0, 200) };
  }
}
