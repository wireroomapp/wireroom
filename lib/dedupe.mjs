// The same story can reach NEWS twice: once through a Google News search (a news.google.com
// link, headline ending " - AP News") and once from the publisher's own RSS feed (its own link). Keep
// one per outlet and headline, preferring the publisher's own link.
const SUFFIX = /\s+[-–—|]\s+[^-–—|]{2,40}$/; // " - AP News", " | Reuters"

export function headlineKey(report) {
  let h = String(report.headline || "");
  const src = String(report.source || "");
  // Drop a trailing outlet name, but only if it names this outlet (or Google's AP/Reuters labels).
  const m = SUFFIX.exec(h);
  if (m) {
    const tail = m[0].replace(/^\s+[-–—|]\s+/, "").toLowerCase();
    if (tail && (src.toLowerCase().includes(tail) || tail.includes(src.toLowerCase()) || /^(ap news|reuters)$/.test(tail))) h = h.slice(0, m.index);
  }
  const norm = h.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return `${report.countryId || ""}|${src.toLowerCase()}|${norm}`;
}

const isGoogleLink = (u) => /^https?:\/\/news\.google\.com\//i.test(String(u || ""));

// Keeps the list's order; the kept copy takes the place of the first one seen.
export function dedupeReports(list) {
  const firstAt = new Map();
  const out = [];
  for (const r of list || []) {
    if (!r) continue;
    const key = headlineKey(r);
    if (!key.endsWith("|") && firstAt.has(key)) {
      const i = firstAt.get(key);
      if (isGoogleLink(out[i].url) && !isGoogleLink(r.url)) out[i] = r;
      continue;
    }
    firstAt.set(key, out.length);
    out.push(r);
  }
  return out;
}
