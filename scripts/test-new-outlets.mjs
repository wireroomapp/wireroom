// Diagnostic: candidate outlets to fill gaps once Google News is switched off. Same checks as
// scripts/test-publisher-feeds.mjs (loads, fresh, own links, names the country, feed's copyright text).
import Parser from "rss-parser";
import { COUNTRY_NEWS_TERMS } from "../lib/feeds.mjs";

const C = [
  ["us", "Voice of America", "voanews.com", ["https://www.voanews.com/api/zmgqoe$moi", "https://www.voanews.com/api/zq$omekvi_"]],
  ["us", "CBS News", "cbsnews.com", ["https://www.cbsnews.com/latest/rss/us", "https://www.cbsnews.com/latest/rss/politics"]],
  ["us", "ABC News", "abcnews.go.com", ["https://abcnews.go.com/abcnews/usheadlines", "https://abcnews.go.com/abcnews/politicsheadlines"]],
  ["us", "NBC News", "nbcnews.com", ["https://feeds.nbcnews.com/nbcnews/public/news", "https://feeds.nbcnews.com/nbcnews/public/politics"]],
  ["us", "The Hill", "thehill.com", ["https://thehill.com/news/feed/", "https://thehill.com/feed/"]],
  ["us", "Politico", "politico.com", ["https://rss.politico.com/politics-news.xml"]],
  ["us", "Axios", "axios.com", ["https://api.axios.com/feed/"]],
  ["us", "The Guardian US", "theguardian.com", ["https://www.theguardian.com/us-news/rss"]],
  ["ca", "CTV News", "ctvnews.ca", ["https://www.ctvnews.ca/rss/ctvnews-ca-canada-public-rss-1.822284", "https://www.ctvnews.ca/rss/ctvnews-ca-top-stories-public-rss-1.822009"]],
  ["ca", "Global News", "globalnews.ca", ["https://globalnews.ca/canada/feed/", "https://globalnews.ca/feed/"]],
  ["ca", "CBC", "cbc.ca", ["https://www.cbc.ca/webfeed/rss/rss-canada"]],
  ["ca", "National Post", "nationalpost.com", ["https://nationalpost.com/feed/"]],
  ["mx", "Mexico News Daily", "mexiconewsdaily.com", ["https://mexiconewsdaily.com/feed/"]],
  ["mx", "La Jornada", "jornada.com.mx", ["https://www.jornada.com.mx/rss/edicion.xml", "https://www.jornada.com.mx/rss/politica.xml"]],
  ["mx", "El Financiero", "elfinanciero.com.mx", ["https://www.elfinanciero.com.mx/arc/outboundfeeds/rss/?outputType=xml"]],
  ["mx", "Proceso", "proceso.com.mx", ["https://www.proceso.com.mx/rss/"]],
  ["fr", "RFI", "rfi.fr", ["https://www.rfi.fr/en/france/rss", "https://www.rfi.fr/en/rss"]],
  ["fr", "The Local France", "thelocal.fr", ["https://feeds.thelocal.com/rss/fr"]],
  ["fr", "franceinfo", "francetvinfo.fr", ["https://www.francetvinfo.fr/politique.rss", "https://www.francetvinfo.fr/titres.rss"]],
  ["fr", "Le Figaro", "lefigaro.fr", ["https://www.lefigaro.fr/rss/figaro_politique.xml"]],
  ["it", "Il Post", "ilpost.it", ["https://www.ilpost.it/italia/feed/", "https://www.ilpost.it/feed/"]],
  ["it", "The Local Italy", "thelocal.it", ["https://feeds.thelocal.com/rss/it"]],
  ["it", "Agenzia Nova", "agenzianova.com", ["https://www.agenzianova.com/en/feed/"]],
  ["it", "Euronews", "euronews.com", ["https://www.euronews.com/rss?level=theme&name=news"]],
  ["es", "El Mundo", "elmundo.es", ["https://e00-elmundo.uecdn.es/elmundo/rss/espana.xml"]],
  ["es", "RTVE", "rtve.es", ["https://api2.rtve.es/rss/temas_espana.xml", "https://www.rtve.es/api/noticias.rss"]],
  ["es", "The Local Spain", "thelocal.es", ["https://feeds.thelocal.com/rss/es"]],
  ["es", "20minutos", "20minutos.es", ["https://www.20minutos.es/rss/nacional/"]],
  ["ua", "Ukrainska Pravda", "pravda.com.ua", ["https://www.pravda.com.ua/eng/rss/view_news/", "https://www.pravda.com.ua/eng/rss/"]],
  ["ua", "Ukrinform", "ukrinform.net", ["https://www.ukrinform.net/rss/block-lastnews"]],
  ["ua", "Kyiv Post", "kyivpost.com", ["https://www.kyivpost.com/feed"]],
  ["tr", "Daily Sabah", "dailysabah.com", ["https://www.dailysabah.com/rss/turkey", "https://www.dailysabah.com/rssFeed/turkey"]],
  ["tr", "Turkish Minute", "turkishminute.com", ["https://www.turkishminute.com/feed/"]],
  ["tr", "Bianet", "bianet.org", ["https://bianet.org/english/rss"]],
  ["tr", "Duvar English", "duvarenglish.com", ["https://www.duvarenglish.com/rss"]],
  ["il", "The Jerusalem Post", "jpost.com", ["https://www.jpost.com/rss/rssfeedsisraelnews.aspx", "https://www.jpost.com/rss/rssfeedsfrontpage.aspx"]],
  ["il", "Ynetnews", "ynetnews.com", ["https://www.ynetnews.com/Integration/StoryRss3089.xml"]],
  ["il", "i24NEWS", "i24news.tv", ["https://www.i24news.tv/en/rss"]],
  ["il", "Times of Israel", "timesofisrael.com", ["https://www.timesofisrael.com/feed/"]],
  ["sa", "Saudi Gazette", "saudigazette.com.sa", ["https://saudigazette.com.sa/rss/saudi-arabia", "https://saudigazette.com.sa/rss"]],
  ["sa", "Asharq Al-Awsat", "aawsat.com", ["https://english.aawsat.com/feed"]],
  ["ae", "Gulf News", "gulfnews.com", ["https://gulfnews.com/feed/uae", "https://gulfnews.com/rss"]],
  ["ae", "Khaleej Times", "khaleejtimes.com", ["https://www.khaleejtimes.com/stories.rss"]],
  ["eg", "Egypt Independent", "egyptindependent.com", ["https://www.egyptindependent.com/feed/"]],
  ["eg", "Daily News Egypt", "dailynewsegypt.com", ["https://www.dailynewsegypt.com/feed/"]],
  ["eg", "Egyptian Streets", "egyptianstreets.com", ["https://egyptianstreets.com/feed/"]],
  ["eg", "Ahram Online", "english.ahram.org.eg", ["https://english.ahram.org.eg/rss/1.aspx"]],
  ["za", "Mail & Guardian", "mg.co.za", ["https://mg.co.za/feed/"]],
  ["za", "The Citizen", "citizen.co.za", ["https://www.citizen.co.za/feed/"]],
  ["za", "EWN", "ewn.co.za", ["https://ewn.co.za/RSS%20Feeds/Latest%20News"]],
  ["za", "IOL", "iol.co.za", ["https://www.iol.co.za/cmlink/1.640"]],
  ["za", "TimesLIVE", "timeslive.co.za", ["https://www.timeslive.co.za/rss/"]],
  ["in", "The Print", "theprint.in", ["https://theprint.in/feed/"]],
  ["in", "Scroll", "scroll.in", ["https://feeds.feedburner.com/ScrollinArticles.rss", "https://scroll.in/feed"]],
  ["in", "Hindustan Times", "hindustantimes.com", ["https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml"]],
  ["in", "Times of India", "timesofindia.indiatimes.com", ["https://timesofindia.indiatimes.com/rssfeeds/-2128936835.cms"]],
  ["cn", "Hong Kong Free Press", "hongkongfp.com", ["https://hongkongfp.com/feed/"]],
  ["cn", "Sixth Tone", "sixthtone.com", ["https://www.sixthtone.com/rss"]],
  ["cn", "The Diplomat", "thediplomat.com", ["https://thediplomat.com/regions/east-asia/feed/", "https://thediplomat.com/feed/"]],
  ["jp", "Japan Today", "japantoday.com", ["https://japantoday.com/category/national/feed", "https://japantoday.com/feed"]],
  ["jp", "Kyodo News", "english.kyodonews.net", ["https://english.kyodonews.net/rss/news.xml", "https://english.kyodonews.net/rss/all.xml"]],
  ["jp", "The Mainichi", "mainichi.jp", ["https://mainichi.jp/english/rss/etc/rss.xml"]],
  ["jp", "NHK World", "nhk.or.jp", ["https://www3.nhk.or.jp/rss/news/cat0.xml"]],
  ["tw", "Taiwan News", "taiwannews.com.tw", ["https://www.taiwannews.com.tw/rss/en", "https://www.taiwannews.com.tw/en/rss"]],
  ["tw", "Focus Taiwan", "focustaiwan.tw", ["https://focustaiwan.tw/rss/aall.xml", "https://focustaiwan.tw/rss/apol.xml"]],
  ["id", "The Jakarta Post", "thejakartapost.com", ["https://www.thejakartapost.com/feed", "https://www.thejakartapost.com/rss"]],
  ["id", "Jakarta Globe", "jakartaglobe.id", ["https://jakartaglobe.id/rss"]],
  ["id", "Antara", "en.antaranews.com", ["https://en.antaranews.com/rss/news.xml"]],
  ["id", "Kompas", "kompas.com", ["https://indeks.kompas.com/rss"]],
];

const HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; WireRoomFeedTest/1.0; +https://wireroom.onrender.com)", Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5" };
const parser = new Parser({ customFields: { feed: ["copyright", "rights", "dc:rights"] } });
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const now = Date.now();
async function tryFeed(url, country, domain) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const res = await fetch(url, { headers: HEADERS, signal: ctl.signal });
    if (!res.ok) return { url, ok: false, why: String(res.status) };
    const feed = await parser.parseString(await res.text());
    const items = feed.items || [];
    const dates = items.map((i) => Date.parse(i.isoDate || i.pubDate || "")).filter(Number.isFinite);
    const terms = (COUNTRY_NEWS_TERMS[country] || []).map((x) => x.toLowerCase());
    return { url, ok: items.length > 0, items: items.length, newestH: dates.length ? Math.round((now - Math.max(...dates)) / 3600000) : null,
      own: items.filter((i) => host(i.link || "").endsWith(domain)).length, names: items.filter((i) => terms.some((x) => String(i.title || "").toLowerCase().includes(x))).length,
      c: String(feed.copyright || feed.rights || feed["dc:rights"] || "").slice(0, 160) };
  } catch (e) { return { url, ok: false, why: e.name === "AbortError" ? "timeout" : String(e.message).slice(0, 60) }; } finally { clearTimeout(t); }
}
await Promise.all(C.map(async ([country, name, domain, urls]) => {
  const r = await Promise.all(urls.map((u) => tryFeed(u, country, domain)));
  const b = r.filter((x) => x.ok && x.newestH !== null && x.newestH < 72).sort((a, z) => z.items - a.items)[0];
  console.log(b ? `OK   ${country} ${name.padEnd(22)} ${b.items} items, newest ${b.newestH}h, own ${b.own}/${b.items}, names ${b.names} ${b.url}${b.c ? ` | (c) ${b.c}` : ""}`
    : `FAIL ${country} ${name.padEnd(22)} ${r.map((x) => x.why || `stale ${x.newestH}h`).join(", ")}`);
}));
