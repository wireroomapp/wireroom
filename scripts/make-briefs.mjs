// AI Intel Briefs (lib/briefs.mjs): once a day, a brief per region into data/briefs.json.
// Runs in the hourly job but only writes new briefs when the last ones are 20+ hours old
// (WIREROOM_BRIEFS_NOW=1 forces it). Needs the ANTHROPIC_API_KEY secret; without it, does nothing.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { REGIONS, BRIEF_MODEL, BRIEF_EVERY_HOURS, briefRegion } from "../lib/briefs.mjs";

const OUT = "data/briefs.json";
const readJson = (f, fallback) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return fallback; } };

const apiKey = process.env.ANTHROPIC_API_KEY;
if (!apiKey) { console.log("No ANTHROPIC_API_KEY: briefs skipped."); process.exit(0); }

const now = new Date();
const previous = readJson(OUT, null);
const ageHours = previous && previous.generatedAt ? (now - Date.parse(previous.generatedAt)) / 3600000 : Infinity;
if (ageHours < BRIEF_EVERY_HOURS && process.env.WIREROOM_BRIEFS_NOW !== "1") {
  console.log(`Briefs are ${ageHours.toFixed(1)} h old; next ones after ${BRIEF_EVERY_HOURS} h.`);
  process.exit(0);
}

const cache = readJson("data/cache.json", { countries: {} });
const hiddenUrls = (readJson("data/hidden-reports.json", {}) || {}).urls || {};
const snippets = existsSync(".cache/snippets.json") ? readJson(".cache/snippets.json", {}) : {};

const regions = [];
let tokensIn = 0, tokensOut = 0;
for (const region of REGIONS) {
  const r = await briefRegion(cache, region, { apiKey, hiddenUrls, snippets, now });
  tokensIn += r.usage?.in || 0; tokensOut += r.usage?.out || 0;
  console.log(`\n=== ${region.name}: read ${r.reportsRead} reports, ${r.briefs.length} briefs, ${r.reworded || 0} sentences reworded, ${r.dropped.length} cut${r.error ? `, error: ${r.error}` : ""}`);
  for (const b of r.briefs) console.log(`  - ${b.title} (${b.outlets.join(", ")})`);
  for (const d of r.dropped) console.log(`  cut (${d.why}): ${d.text.slice(0, 120)}`);
  // A region that failed keeps yesterday's briefs rather than going blank.
  const old = previous && (previous.regions || []).find((x) => x.id === region.id);
  if (!r.briefs.length && old && old.briefs && old.briefs.length) { regions.push({ ...old, stale: true }); continue; }
  regions.push({ id: r.id, name: r.name, countries: r.countries, reportsRead: r.reportsRead, briefs: r.briefs });
}

if (!regions.some((r) => r.briefs.length)) { console.log("::warning::No briefs written this time; keeping the old file."); process.exit(0); }
writeFileSync(OUT, JSON.stringify({ generatedAt: now.toISOString(), model: BRIEF_MODEL, label: "AI-generated", regions }, null, 2));
console.log(`\nWrote ${OUT}. Tokens: ${tokensIn} in, ${tokensOut} out.`);
