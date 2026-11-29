// Diagnostic, not part of the hourly job: what GDELT finds per country over the last 3 days,
// next to what the Google News searches found in the same window (data/cache.json).
import { readFileSync } from "node:fs";
import { COUNTRY_INFO } from "../lib/feeds.mjs";
import { fetchGdeltAll } from "../lib/gdelt.mjs";

const cache = JSON.parse(readFileSync("data/cache.json", "utf8"));
const since = Date.now() - 3 * 86400000;
const ids = Object.keys(COUNTRY_INFO);
const found = await fetchGdeltAll(ids);
let total = 0, google = 0;
for (const id of ids) {
  const r = found[id];
  const g = (cache.countries[id]?.independent || []).filter((x) => Date.parse(x.publishedAt) > since && /news\.google\.com/.test(x.url || "")).length;
  google += g;
  if (r.error) { console.log(`${id}: FAILED ${r.error} | google 3d=${g}`); continue; }
  total += r.items.length;
  const by = {};
  for (const i of r.items) by[i.sourceName] = (by[i.sourceName] || 0) + 1;
  console.log(`${id}: gdelt=${r.items.length} google3d=${g} ${JSON.stringify(by)} e.g. "${(r.items[0]?.title || "").slice(0, 70)}"`);
}
console.log(`TOTAL gdelt=${total} google3d=${google}`);
