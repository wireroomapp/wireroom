// Diagnostic, not part of the hourly job: can each NEWS publisher be read from its own RSS feed
// instead of through Google News? For every candidate feed: does it load, how many items, how
// fresh, do links go to the publisher itself, how many items name the country (the same test the
// Google News path uses), and what the feed says about copyright.
// Run: node scripts/test-publisher-feeds.mjs  (writes data/feed-test.json)
import Parser from "rss-parser";
import { writeFileSync } from "node:fs";
import { INDEPENDENT_SOURCES, COUNTRY_NEWS_TERMS } from "../lib/feeds.mjs";

const CANDIDATES = {
  "reuters.com": ["https://www.reuters.com/arc/outboundfeeds/v3/all/?outputType=xml", "https://www.reuters.com/world/rss"],
  "apnews.com": ["https://apnews.com/index.rss", "https://apnews.com/hub/world-news.rss"],
  "npr.org": ["https://feeds.npr.org/1004/rss.xml", "https://feeds.npr.org/1001/rss.xml"],
  "pbs.org": ["https://www.pbs.org/newshour/feeds/rss/world", "https://www.pbs.org/newshour/feeds/rss/headlines"],
  "cbc.ca": ["https://www.cbc.ca/webfeed/rss/rss-canada", "https://www.cbc.ca/webfeed/rss/rss-world"],
  "theglobeandmail.com": ["https://www.theglobeandmail.com/arc/outboundfeeds/rss/category/canada/", "https://www.theglobeandmail.com/arc/outboundfeeds/rss/category/world/"],
  "eluniversal.com.mx": ["https://www.eluniversal.com.mx/arc/outboundfeeds/rss/?outputType=xml", "https://www.eluniversal.com.mx/rss.xml"],
  "milenio.com": ["https://www.milenio.com/rss", "https://www.milenio.com/arc/outboundfeeds/rss/?outputType=xml"],
  "g1.globo.com": ["https://g1.globo.com/rss/g1/", "https://g1.globo.com/rss/g1/politica/"],
  "folha.uol.com.br": ["https://feeds.folha.uol.com.br/poder/rss091.xml", "https://feeds.folha.uol.com.br/mundo/rss091.xml"],
  "lanacion.com.ar": ["https://www.lanacion.com.ar/arc/outboundfeeds/rss/?outputType=xml"],
  "clarin.com": ["https://www.clarin.com/rss/lo-ultimo/", "https://www.clarin.com/rss/politica/"],
  "bbc.com": ["https://feeds.bbci.co.uk/news/uk/rss.xml", "https://feeds.bbci.co.uk/news/world/rss.xml", "https://feeds.bbci.co.uk/news/world/middle_east/rss.xml"],
  "ft.com": ["https://www.ft.com/world?format=rss", "https://www.ft.com/world/uk?format=rss"],
  "lemonde.fr": ["https://www.lemonde.fr/en/rss/une.xml", "https://www.lemonde.fr/en/france/rss_full.xml"],
  "france24.com": ["https://www.france24.com/en/france/rss", "https://www.france24.com/en/rss"],
  "tagesschau.de": ["https://www.tagesschau.de/inland/index~rss2.xml", "https://www.tagesschau.de/xml/rss2/"],
  "dw.com": ["https://rss.dw.com/rdf/rss-en-ger", "https://rss.dw.com/rdf/rss-en-all"],
  "ansa.it": ["https://www.ansa.it/english/news/english_nr_rss.xml", "https://www.ansa.it/sito/notizie/politica/politica_rss.xml"],
  "corriere.it": ["https://xml2.corriereobjects.it/rss/politica.xml", "https://xml2.corriereobjects.it/rss/homepage.xml"],
  "efe.com": ["https://efe.com/feed/", "https://www.efe.com/espana/feed/"],
  "elpais.com": ["https://feeds.elpais.com/mrss-s/pages/ep/site/english.elpais.com/portada", "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/espana/portada"],
  "tvn24.pl": ["https://tvn24.pl/najnowsze.xml", "https://tvn24.pl/polska.xml"],
  "rp.pl": ["https://www.rp.pl/rss_main", "https://www.rp.pl/rss/1019-kraj"],
  "kyivindependent.com": ["https://kyivindependent.com/news-archive/rss/", "https://kyivindependent.com/rss/"],
  "suspilne.media": ["https://suspilne.media/rss/all.rss", "https://suspilne.media/rss/ukrnews.rss"],
  "themoscowtimes.com": ["https://www.themoscowtimes.com/rss/news"],
  "meduza.io": ["https://meduza.io/rss/en/all", "https://meduza.io/rss/all"],
  "t24.com.tr": ["https://t24.com.tr/rss"],
  "hurriyetdailynews.com": ["https://www.hurriyetdailynews.com/rss/turkey", "https://www.hurriyetdailynews.com/rss"],
  "timesofisrael.com": ["https://www.timesofisrael.com/feed/", "https://www.timesofisrael.com/israel-news/feed/"],
  "haaretz.com": ["https://www.haaretz.com/srv/haaretz-latest-headlines", "https://www.haaretz.com/cmlink/1.628752"],
  "aljazeera.com": ["https://www.aljazeera.com/xml/rss/all.xml"],
  "arabnews.com": ["https://www.arabnews.com/cat/1/rss.xml", "https://www.arabnews.com/rss.xml"],
  "alarabiya.net": ["https://english.alarabiya.net/feed/rss2/en.xml", "https://english.alarabiya.net/feed/rss2/en/News.xml"],
  "thenationalnews.com": ["https://www.thenationalnews.com/arc/outboundfeeds/rss/category/uae/?outputType=xml", "https://www.thenationalnews.com/arc/outboundfeeds/rss/?outputType=xml"],
  "khaleejtimes.com": ["https://www.khaleejtimes.com/arc/outboundfeeds/rss/category/uae/?outputType=xml", "https://www.khaleejtimes.com/rss"],
  "english.ahram.org.eg": ["https://english.ahram.org.eg/rss/ahramonline.aspx", "https://english.ahram.org.eg/UI/Front/Rss.aspx"],
  "madamasr.com": ["https://www.madamasr.com/en/feed/"],
  "news24.com": ["https://feeds.24.com/articles/news24/SouthAfrica/rss", "https://feeds.news24.com/articles/news24/TopStories/rss"],
  "dailymaverick.co.za": ["https://www.dailymaverick.co.za/dmrss/"],
  "channelstv.com": ["https://www.channelstv.com/feed/"],
  "premiumtimesng.com": ["https://www.premiumtimesng.com/feed"],
  "thehindu.com": ["https://www.thehindu.com/news/national/feeder/default.rss", "https://www.thehindu.com/news/international/feeder/default.rss"],
  "indianexpress.com": ["https://indianexpress.com/section/india/feed/"],
  "dawn.com": ["https://www.dawn.com/feeds/pakistan", "https://www.dawn.com/feeds/home"],
  "geo.tv": ["https://www.geo.tv/rss/1/1", "https://www.geo.tv/rss/1/53"],
  "scmp.com": ["https://www.scmp.com/rss/4/feed", "https://www.scmp.com/rss/91/feed"],
  "caixinglobal.com": ["https://gateway.caixin.com/api/data/global/feedlyRss.xml", "https://www.caixinglobal.com/rss/"],
  "nhk.or.jp": ["https://www3.nhk.or.jp/nhkworld/en/news/rss/", "https://www3.nhk.or.jp/rss/news/cat0.xml"],
  "japantimes.co.jp": ["https://www.japantimes.co.jp/news/national/feed/", "https://www.japantimes.co.jp/feed/"],
  "en.yna.co.kr": ["https://en.yna.co.kr/RSS/news.xml", "https://en.yna.co.kr/RSS/nk.xml"],
  "koreaherald.com": ["https://www.koreaherald.com/rss/newsAll", "https://www.koreaherald.com/common/rss_xml.php?ct=102"],
  "focustaiwan.tw": ["https://focustaiwan.tw/rss", "https://feeds.feedburner.com/rsscna/engnews/"],
  "taipeitimes.com": ["https://www.taipeitimes.com/xml/index.rss", "https://www.taipeitimes.com/xml/taiwan.rss"],
  "kompas.com": ["https://rss.kompas.com/api/feed/social?apikey=bc58c81819dff4b8d5c53540a2fc7ffd83e6314a", "https://www.kompas.com/getrss/all"],
  "tempo.co": ["https://en.tempo.co/rss", "https://rss.tempo.co/"],
  "abc.net.au": ["https://www.abc.net.au/news/feed/51120/rss.xml", "https://www.abc.net.au/news/feed/2942460/rss.xml"],
  "smh.com.au": ["https://www.smh.com.au/rss/national.xml", "https://www.smh.com.au/rss/feed.xml"],
};

const HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; WireRoomFeedTest/1.0; +https://wireroom.onrender.com)", Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5" };
const parser = new Parser({ customFields: { feed: ["copyright", "rights", "dc:rights"] } });
const DAY = 86400000;
const now = Date.now();
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const root = (d) => d.split(".").slice(-2).join(".");

const byDomain = {};
for (const [country, list] of Object.entries(INDEPENDENT_SOURCES)) for (const p of list) (byDomain[p.domain] ??= { name: p.name, countries: [] }).countries.push(country);

async function tryFeed(url, countries) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const res = await fetch(url, { headers: HEADERS, signal: ctl.signal, redirect: "follow" });
    if (!res.ok) return { url, ok: false, status: res.status };
    const feed = await parser.parseString(await res.text());
    const items = feed.items || [];
    const dates = items.map((i) => Date.parse(i.isoDate || i.pubDate || "")).filter(Number.isFinite);
    const newest = dates.length ? Math.max(...dates) : null;
    const pubRoot = root(host(res.url) || host(url));
    const ownLinks = items.filter((i) => { const h = host(i.link || ""); return h && (root(h) === pubRoot || h.endsWith(pubRoot)); }).length;
    const mentions = {};
    for (const c of countries) {
      const terms = (COUNTRY_NEWS_TERMS[c] || []).map((x) => x.toLowerCase());
      mentions[c] = items.filter((i) => terms.some((x) => String(i.title || "").toLowerCase().includes(x))).length;
    }
    return {
      url, ok: items.length > 0, status: res.status, items: items.length,
      newestHoursAgo: newest ? Math.round((now - newest) / 3600000) : null,
      last7d: dates.filter((d) => now - d < 7 * DAY).length,
      ownLinks, mentions, copyright: String(feed.copyright || feed.rights || feed["dc:rights"] || "").slice(0, 200),
      sample: items.slice(0, 2).map((i) => ({ title: String(i.title || "").slice(0, 100), link: i.link })),
    };
  } catch (e) {
    return { url, ok: false, error: e.name === "AbortError" ? "timeout" : String(e.message).slice(0, 120) };
  } finally { clearTimeout(t); }
}

const results = [];
for (const [domain, info] of Object.entries(byDomain)) {
  const tries = await Promise.all((CANDIDATES[domain] || []).map((u) => tryFeed(u, info.countries)));
  const best = tries.filter((r) => r.ok).sort((a, b) => (b.last7d || 0) - (a.last7d || 0))[0] || null;
  results.push({ domain, name: info.name, countries: info.countries, best, tries });
  const b = best;
  console.log(b
    ? `OK   ${info.name.padEnd(28)} ${String(b.items).padStart(3)} items, newest ${b.newestHoursAgo ?? "?"}h, own links ${b.ownLinks}/${b.items}, names country ${JSON.stringify(b.mentions)} ${b.url}${b.copyright ? ` | (c) ${b.copyright}` : ""}`
    : `FAIL ${info.name.padEnd(28)} ${tries.map((r) => `${r.status || r.error}`).join(", ")}`);
}
writeFileSync("data/feed-test.json", JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2));
console.log(`\n${results.filter((r) => r.best).length} of ${results.length} publishers have a working feed.`);
