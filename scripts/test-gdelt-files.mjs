// Diagnostic: GDELT's 15-minute GKG files instead of its search API. How big, how fast, and how
// many articles from our publishers (with page titles) per hour.
import { execSync } from "node:child_process";
import { INDEPENDENT_SOURCES } from "../lib/feeds.mjs";

const domains = [...new Set(Object.values(INDEPENDENT_SOURCES).flat().map((s) => s.domain))];
const last = await (await fetch("http://data.gdeltproject.org/gdeltv2/lastupdate.txt")).text();
console.log(last);
const gkgUrl = last.split("\n").find((l) => l.includes(".gkg.csv.zip")).split(" ")[2];
// The last hour: this file and the three before it (15-minute steps).
const stamp = gkgUrl.match(/(\d{14})/)[1];
const t0 = Date.UTC(+stamp.slice(0, 4), +stamp.slice(4, 6) - 1, +stamp.slice(6, 8), +stamp.slice(8, 10), +stamp.slice(10, 12));
const urls = [0, 1, 2, 3].map((k) => { const d = new Date(t0 - k * 900000); const s = d.toISOString().replace(/[-:T]/g, "").slice(0, 12) + "00"; return `http://data.gdeltproject.org/gdeltv2/${s}.gkg.csv.zip`; });
const counts = {}; const samples = {}; let rows = 0, withTitle = 0, bytes = 0;
const start = Date.now();
for (const u of urls) {
  const res = await fetch(u);
  if (!res.ok) { console.log(`${u}: HTTP ${res.status}`); continue; }
  const buf = Buffer.from(await res.arrayBuffer()); bytes += buf.length;
  const csv = execSync("funzip", { input: buf, maxBuffer: 1 << 30 }).toString("latin1");
  for (const line of csv.split("\n")) {
    const f = line.split("\t"); if (f.length < 27) continue; rows++;
    const url = f[4]; let host = ""; try { host = new URL(url).hostname.replace(/^www\./, ""); } catch { continue; }
    const d = domains.find((x) => host === x || host.endsWith("." + x) || (x === "bbc.com" && host.endsWith("bbc.co.uk")));
    if (!d) continue;
    const title = (/<PAGE_TITLE>(.*?)<\/PAGE_TITLE>/.exec(f[26] || "") || [])[1] || "";
    if (title) withTitle++;
    counts[d] = (counts[d] || 0) + 1;
    (samples[d] ??= []).length < 1 && samples[d].push(title.slice(0, 80));
  }
}
console.log(`downloaded ${(bytes / 1e6).toFixed(1)} MB in ${((Date.now() - start) / 1000).toFixed(0)}s, ${rows} articles, ours with titles: ${withTitle}`);
for (const [d, n] of Object.entries(counts).sort((a, b) => b[1] - a[1])) console.log(`HIT ${d}: ${n} | ${samples[d][0]}`);
console.log(`MISSING: ${domains.filter((d) => !counts[d]).join(", ")}`);
