// NEWS from GDELT (https://www.gdeltproject.org), a free open index of the world's news.
// GDELT lists each article's headline, link, outlet and the time it saw it. It never sends the
// article text, and Wire Room keeps no image from it (no publisher photos).
//
// One search per country: the country's terms, limited to that country's publishers in
// INDEPENDENT_SOURCES (lib/feeds.mjs). Links go straight to the publisher, not through Google.
// GDELT asks for at most one request every 5 seconds, so countries are searched one by one.
//
// GDELT's terms allow commercial use with a citation and a link back to GDELT. Headlines are
// still the publishers' words: Wire Room shows only the headline, the outlet and a link.
import { COUNTRY_INFO, COUNTRY_NEWS_TERMS, INDEPENDENT_SOURCES, headlineRelevant } from "./feeds.mjs";

const API = "https://api.gdeltproject.org/api/v2/doc/doc";
export const GDELT_GAP_MS = 5500; // a little over GDELT's one-request-per-5-seconds rule
const MAX_PER_PUBLISHER = 20; // same cap as the Google News path
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Some outlets publish on more than one domain.
const EXTRA_DOMAINS = { "bbc.com": ["bbc.co.uk"] };

const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };
const onDomain = (host, domain) => host === domain || host.endsWith(`.${domain}`);

// "20261128T201500Z" -> ISO time
export function gdeltTime(s) {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(String(s || ""));
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}.000Z` : null;
}

// GDELT's query language: words of 3+ letters, phrases in quotes, OR inside parentheses.
// Terms it can't search (like "U.S.") are left out here but still count in the headline check.
export function gdeltQuery(countryId) {
  const terms = (COUNTRY_NEWS_TERMS[countryId] || [COUNTRY_INFO[countryId]?.name].filter(Boolean))
    .filter((t) => /^[\p{L}\p{N} '-]+$/u.test(t) && t.replace(/[^\p{L}]/gu, "").length >= 3)
    .map((t) => (/\s/.test(t) ? `"${t}"` : t));
  const domains = (INDEPENDENT_SOURCES[countryId] || []).flatMap((s) => [s.domain, ...(EXTRA_DOMAINS[s.domain] || [])]);
  if (!terms.length || !domains.length) return null;
  const group = (list) => (list.length > 1 ? `(${list.join(" OR ")})` : list[0]);
  return `${group(terms)} ${group(domains.map((d) => `domain:${d}`))}`;
}

// GDELT's answer -> items shaped like RSS items, so toResultItem (lib/feeds.mjs) can use them.
// Only the country's own publishers, headlines that pass the same check as every NEWS source,
// newest first, at most 20 per publisher.
export function gdeltItems(countryId, json) {
  const sources = INDEPENDENT_SOURCES[countryId] || [];
  const perSource = new Map();
  const seen = new Set();
  const out = [];
  const articles = (json && Array.isArray(json.articles) ? json.articles : [])
    .map((a) => ({ ...a, isoDate: gdeltTime(a.seendate) }))
    .filter((a) => a.isoDate)
    .sort((a, b) => b.isoDate.localeCompare(a.isoDate));
  for (const a of articles) {
    const link = typeof a.url === "string" && /^https?:\/\//i.test(a.url) ? a.url : "";
    const title = String(a.title || "").replace(/\s+/g, " ").trim();
    if (!link || !title || seen.has(link)) continue;
    const host = hostOf(link);
    const source = sources.find((s) => [s.domain, ...(EXTRA_DOMAINS[s.domain] || [])].some((d) => onDomain(host, d)));
    if (!source) continue;
    if (!headlineRelevant(countryId, title, source.name)) continue;
    const n = perSource.get(source.name) || 0;
    if (n >= MAX_PER_PUBLISHER) continue;
    perSource.set(source.name, n + 1);
    seen.add(link);
    // No summary and no image: GDELT has no article text, and we don't show publisher photos.
    out.push({ title, link, isoDate: a.isoDate, sourceName: source.name, via: "gdelt", language: a.language || "" });
  }
  return out;
}

// Search GDELT for one country. Returns { items } or { error } (never throws).
export async function fetchGdeltForCountry(countryId, { timespan = "3d", fetchImpl = fetch } = {}) {
  const query = gdeltQuery(countryId);
  if (!query) return { items: [] };
  const url = `${API}?${new URLSearchParams({ query, mode: "artlist", format: "json", maxrecords: "250", sort: "datedesc", timespan })}`;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const res = await fetchImpl(url, { signal: ctl.signal, headers: { "User-Agent": "WireRoom/1.0 (+https://wireroom.onrender.com)" } });
    const text = await res.text();
    if (!res.ok) return { error: `HTTP ${res.status}` };
    // GDELT answers problems (too many requests, a bad query) in plain text, not JSON.
    if (!text.trim().startsWith("{")) return { error: text.trim().slice(0, 160) || "empty answer" };
    return { items: gdeltItems(countryId, JSON.parse(text)) };
  } catch (e) {
    return { error: e.name === "AbortError" ? "timeout" : String(e.message).slice(0, 160) };
  } finally {
    clearTimeout(timer);
  }
}

// Every country, one at a time with GDELT's required gap. Returns { [countryId]: { items } | { error } }.
export async function fetchGdeltAll(countryIds, opts = {}) {
  const gap = opts.gapMs ?? GDELT_GAP_MS;
  const out = {};
  for (const [i, id] of countryIds.entries()) {
    if (i > 0) await sleep(gap);
    out[id] = await fetchGdeltForCountry(id, opts);
    // Told to slow down: wait longer and try once more.
    if (out[id].error && /limit requests|429/i.test(out[id].error)) {
      await sleep(gap * 2);
      out[id] = await fetchGdeltForCountry(id, opts);
    }
  }
  return out;
}
