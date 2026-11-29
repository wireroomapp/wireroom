import { writeFileSync, readFileSync, mkdirSync } from "fs";
import { COUNTRY_INFO, fetchAllForCountry, hasVerifiedOfficialSource, fetchWorldwideCyber, toResultItem } from "../lib/feeds.mjs";
import { fetchGdeltAll } from "../lib/gdelt.mjs";
import { dedupeReports } from "../lib/dedupe.mjs";

const CACHE_FILE = "data/cache.json";
const MAX_HISTORY_PER_TYPE = 500;

function loadPreviousCache() {
  try {
    return JSON.parse(readFileSync(CACHE_FILE, "utf-8"));
  } catch {
    return { generatedAt: null, countries: {} };
  }
}

// Repairs a known text-encoding glitch where "..." was saved as three odd characters.
const BAD_ELLIPSIS = "\u00e2\u20ac\u00a6";
function fixText(item) {
  const fix = (v) => (typeof v === "string" ? v.split(BAD_ELLIPSIS).join("\u2026") : v);
  return { ...item, headline: fix(item.headline), summary: fix(item.summary) };
}

function mergeHistory(existing = [], incoming = []) {
  const byId = new Map();

  for (const item of [...existing, ...incoming]) {
    if (!item || !item.id) continue;
    byId.set(item.id, fixText(item));
  }

  return [...byId.values()]
    .sort((a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0))
    .slice(0, MAX_HISTORY_PER_TYPE);
}

async function main() {
  console.log(`Starting feed fetch for ${Object.keys(COUNTRY_INFO).length} countries...`);

  const previousCache = loadPreviousCache();
  const countries = {};

  for (const countryId of Object.keys(COUNTRY_INFO)) {
    process.stdout.write(`  ${countryId}... `);

    const previousEntry = previousCache.countries?.[countryId] || {
      official: [],
      independent: [],
      officialVerified: hasVerifiedOfficialSource(countryId),
    };

    try {
      const result = await fetchAllForCountry(countryId);

      countries[countryId] = {
        official: mergeHistory(previousEntry.official, result.official),
        independent: mergeHistory(previousEntry.independent, result.independent),
        officialVerified: result.officialVerified,
        officialStatus: result.officialStatus,
        officialLastOkAt:
          result.officialStatus === "ok" // the government channel itself, not cyber-agency extras
            ? new Date().toISOString()
            : previousEntry.officialLastOkAt || null,
        officialLastError:
          result.officialErrors && result.officialErrors.length
            ? result.officialErrors[0]
            : null,
      };

      const verifiedLabel = result.officialVerified
        ? "verified-source"
        : "not-yet-verified";

      console.log(
        `new official=${result.official.length} independent=${result.independent.length} ` +
        `| cached official=${countries[countryId].official.length} ` +
        `independent=${countries[countryId].independent.length} (${verifiedLabel})`
      );
    } catch (err) {
      console.log(`FAILED (${err.message}) - keeping previous cached history`);

      countries[countryId] = {
        officialStatus: "unavailable",
        officialLastOkAt: previousEntry.officialLastOkAt || null,
        officialLastError: String(err.message).slice(0, 200),
        official: previousEntry.official || [],
        independent: previousEntry.independent || [],
        officialVerified:
          typeof previousEntry.officialVerified === "boolean"
            ? previousEntry.officialVerified
            : hasVerifiedOfficialSource(countryId),
      };
    }
  }

  // NEWS from GDELT (lib/gdelt.mjs), alongside the Google News searches above. When both find the
  // same story, the copy with the publisher's own link is kept (lib/dedupe.mjs).
  // WIREROOM_GDELT=0 turns it off.
  if (process.env.WIREROOM_GDELT !== "0") {
    console.log("\n=== GDELT news ===");
    const ids = Object.keys(countries);
    const found = await fetchGdeltAll(ids);
    const failed = [];
    for (const id of ids) {
      const r = found[id];
      if (r.error) { failed.push(id); console.log(`${id}: failed (${r.error})`); continue; }
      const fresh = r.items.map((item) => toResultItem(item, id, "independent", item.sourceName));
      const before = countries[id].independent.length;
      countries[id].independent = dedupeReports(mergeHistory(countries[id].independent, fresh));
      console.log(`${id}: new=${fresh.length} cached=${countries[id].independent.length} (was ${before})`);
    }
    if (failed.length) console.log(`::warning::GDELT failed for: ${failed.join(", ")} (Google News results still used)`);
  }

  console.log("\n=== Official source health ===");
  const unavailable = [];
  for (const [id, c] of Object.entries(countries)) {
    const status = c.officialStatus || "unknown";
    console.log(`${id}: ${status}` + (c.officialLastError ? ` (${c.officialLastError})` : ""));
    if (status === "unavailable") unavailable.push(id);
  }
  if (unavailable.length) {
    console.log(`::warning::Official source unavailable: ${unavailable.join(", ")}`);
  }

  // Cyber stories that no single country's search catches (lib/feeds.mjs, fetchWorldwideCyber).
  const previousWorldwide = previousCache.worldwide || { independent: [] };
  let worldwide;
  try {
    const found = await fetchWorldwideCyber();
    worldwide = { independent: mergeHistory(previousWorldwide.independent, found), fetchedAt: new Date().toISOString() };
    console.log(`\nWorldwide cyber searches: new=${found.length} cached=${worldwide.independent.length}`);
  } catch (err) {
    worldwide = previousWorldwide;
    console.log(`::warning::Worldwide cyber searches failed (${err.message}); keeping the previous ones.`);
  }

  const cache = {
    generatedAt: new Date().toISOString(),
    countries,
    worldwide,
  };

  mkdirSync("data", { recursive: true });
  writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2));

  console.log(`Wrote ${CACHE_FILE} with historical report retention.`);
}

main().catch((err) => {
  console.error("Fatal error in fetch-feeds:", err);
  process.exit(1);
});
