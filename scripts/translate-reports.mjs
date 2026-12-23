// Adds English translations to non-English reports in data/cache.json.
// Run by the hourly GitHub Action after fetch-feeds.mjs. Safe to run without a key:
// it then only re-attaches translations already in data/translations.json.
// Always exits 0 so a translation problem never blocks the news update.

import { readFileSync, writeFileSync } from "node:fs";
import { makeProvider, translateCache, emptyMemory, FREE_MONTHLY } from "../lib/translate.mjs";
import { hiddenLabel, readPanelRules } from "../lib/ai-check.mjs";

const CACHE_FILE = "data/cache.json";
const MEMORY_FILE = "data/translations.json";
const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);

async function main() {
  const cache = JSON.parse(readFileSync(CACHE_FILE, "utf-8"));
  let memory;
  try { memory = JSON.parse(readFileSync(MEMORY_FILE, "utf-8")); } catch { memory = emptyMemory(); }

  // A main translator, and optionally a backup used when the main one's monthly allowance is spent
  // (DeepL's free 500,000 characters run out mid-month at Wire Room's volume; Microsoft's free tier is 2,000,000).
  const providers = [];
  for (const sfx of ["", "_2"]) {
    try {
      const p = makeProvider({
        provider: process.env[`TRANSLATE_PROVIDER${sfx}`] || (sfx ? "microsoft" : undefined),
        key: (process.env[`TRANSLATE_API_KEY${sfx}`] || "").trim(),
        region: (process.env[`TRANSLATE_REGION${sfx}`] || "").trim(),
      });
      if (p && !providers.some((x) => x.name === p.name)) providers.push(p);
    } catch (e) {
      console.log(`::warning::${e.message}`);
    }
  }
  if (!providers.length) console.log("No TRANSLATE_API_KEY set: re-attaching saved translations only.");

  // Reports the AI review hides from their panel aren't translated (this step runs after the review;
  // data/hidden-reports.json is this run's). Without that file, everything is translated as before.
  let hidden = null, rules = {};
  try { hidden = JSON.parse(readFileSync("data/hidden-reports.json", "utf-8")); } catch { hidden = null; }
  try { rules = readPanelRules(JSON.parse(readFileSync("config/panel-rules.json", "utf-8"))); } catch { rules = {}; }

  // Each provider's characters are counted separately, per month.
  const month = new Date().toISOString().slice(0, 7);
  if (memory.month !== month) memory.byProvider = {};
  memory.byProvider = memory.byProvider || (memory.provider ? { [memory.provider]: memory.charsThisMonth || 0 } : {});

  const runs = providers.length ? providers : [null];
  let stats;
  for (const provider of runs) {
    if (provider) memory.charsThisMonth = memory.byProvider[provider.name] || 0;
    const limit = num(process.env.TRANSLATE_MONTHLY_LIMIT, (provider && FREE_MONTHLY[provider.name]) || 450000);
    ({ stats } = await translateCache(cache, memory, {
      provider,
      skip: (it, countryId) => Boolean(hiddenLabel(it, countryId, hidden, rules)),
      maxCharsPerRun: num(process.env.TRANSLATE_MAX_CHARS_PER_RUN, 40000),
      monthlyLimit: provider === providers[0] ? limit : (provider && FREE_MONTHLY[provider.name]) || 450000,
      maxAgeDays: num(process.env.TRANSLATE_MAX_AGE_DAYS, 14),
      log: (m) => console.log(`::warning::${m}`),
    }));
    if (provider) memory.byProvider[provider.name] = memory.charsThisMonth;
    console.log(`${provider ? provider.name : "No provider"}: ${stats.translated} newly translated (${stats.chars.toLocaleString()} characters), ` +
      `${stats.waiting} waiting, ${stats.errors} failed batches. Month so far: ${(memory.charsThisMonth || 0).toLocaleString()} characters.`);
    if (!stats.waiting) break; // nothing left over for the backup
  }

  writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2));
  writeFileSync(MEMORY_FILE, JSON.stringify(memory));
  console.log(`Translation done: ${stats.hidden} skipped as hidden. This month by provider: ${JSON.stringify(memory.byProvider || {})}.`);
}

main().catch((e) => {
  console.log(`::warning::Translation step failed: ${e.message}`);
  process.exit(0);
});
