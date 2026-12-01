// Temporary: test replacement feeds from GitHub's servers (deleted after the test).
import Parser from "rss-parser";
const H = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Accept": "application/rss+xml,application/atom+xml,application/xml;q=0.9,text/html;q=0.8,*/*;q=0.7",
  "Accept-Language": "en-US,en;q=0.9",
};
const parser = new Parser();
const URLS = [
  "https://www.pbs.org/newshour/feeds/rss/headlines",
  "https://www.pbs.org/newshour/feeds/rss/world",
  "https://www.pbs.org/newshour/feeds/rss/politics",
  "https://www.jornada.com.mx/rss/edicion.xml",
  "https://www.jornada.com.mx/rss/edicion.xml?v=1",
  "https://www.jornada.com.mx/feeds/category/politica.rss",
  "https://www.jornada.com.mx/feeds/mundo.atom.xml",
  "https://www.jornada.com.mx/feeds/all.atom.xml",
  "https://www.rp.pl/rss_main",
  "https://www.rp.pl/rss/1019-kraj",
  "https://notesfrompoland.com/feed/",
  "https://japantoday.com/category/national/feed",
  "https://japantoday.com/feed",
  "https://japantoday.com/category/politics/feed",
  "https://english.kyodonews.net/rss/all.xml",
  "https://english.kyodonews.net/rss/news.xml",
  "https://asia.nikkei.com/rss/feed/nar",
  "https://mainichi.jp/english/rss/etc/english.rss",
  "https://www.ft.com/world?format=rss",
  "https://www.ft.com/world/uk?format=rss",
  "https://www.milenio.com/rss",
];
for (const url of URLS) {
  try {
    const r = await fetch(url, { headers: H, signal: AbortSignal.timeout(10000) });
    const body = await r.text();
    let line = `${r.status} ${r.headers.get("content-type") || "?"} ${body.length}b`;
    if (r.ok) {
      try {
        const f = await parser.parseString(body);
        const items = f.items || [];
        const newest = items.map((i) => Date.parse(i.isoDate || i.pubDate || 0)).filter(Boolean).sort((a, b) => b - a)[0];
        const hosts = [...new Set(items.slice(0, 5).map((i) => { try { return new URL(i.link).hostname; } catch { return "?"; } }))];
        line += ` | ${items.length} items, newest ${newest ? new Date(newest).toISOString() : "?"}, links ${hosts.join(",")} | ${items.slice(0, 3).map((i) => (i.title || "").slice(0, 70)).join(" || ")}`;
      } catch (e) { line += ` | PARSE FAIL ${e.message.split("\n")[0]} | starts: ${JSON.stringify(body.slice(0, 120))}`; }
    }
    console.log(`RESULT ${url} -> ${line}`);
  } catch (e) { console.log(`RESULT ${url} -> ERROR ${e.message}`); }
}
// Google News: 12 searches 1.5 s apart (the hourly job fires them in bursts).
const qs = ["site:milenio.com Mexico", "site:ft.com Britain", "site:reuters.com Japan", "site:apnews.com Poland", "site:bbc.com Iran", "site:aljazeera.com Egypt", "site:reuters.com Nigeria", "site:apnews.com Brazil", "site:reuters.com Turkey", "site:bbc.com India", "site:reuters.com Pakistan", "site:apnews.com Indonesia"];
for (const q of qs) {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`;
  const r = await fetch(url, { headers: H, signal: AbortSignal.timeout(10000) }).catch((e) => ({ status: e.message }));
  console.log(`GNEWS ${q} -> ${r.status}`);
  await new Promise((res) => setTimeout(res, 1500));
}
