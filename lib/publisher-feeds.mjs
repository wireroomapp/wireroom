// NEWS straight from publishers' own RSS feeds (tested Nov 28, 2026 with
// scripts/test-publisher-feeds.mjs). Wire Room keeps only the headline, the outlet, the date and
// a link to the publisher's own page: no summary, no image.
//
// PUBLISHER_FEEDS[country][publisher domain] = list of feeds:
//   url       the feed
//   domestic  true for a home-country outlet or a home-news section: its headlines often don't
//             name the country ("Parliament passes budget"), so the "country must be in the
//             headline" check is skipped. The AI review still hides off-topic reports.
//             false: the headline must name the country (lib/feeds.mjs, headlineRelevant).
//   snippets  true to also keep the feed's short description. Off for every outlet: a summary
//             is the outlet's own writing, and data/cache.json is public in the GitHub repo.
//
// Added Nov 29 to fill gaps for when Google News is switched off (scripts/test-new-outlets.mjs).
// Dec 1: Notes from Poland added (English, independent; its feed works from GitHub's servers).
// Left out on purpose: state-run agencies (Ukrinform, Antara, Sixth Tone) in the NEWS column.
//
// Publishers in INDEPENDENT_SOURCES that are NOT listed here are still found through Google News
// for now (NO_FEED says why). Set WIREROOM_GOOGLE_NEWS=0 to stop using Google News for them.
export const PUBLISHER_FEEDS = {
  us: {
    "cbsnews.com": [{ url: "https://www.cbsnews.com/latest/rss/us", domestic: true }],
    "thehill.com": [{ url: "https://thehill.com/feed/", domestic: true }],
    "politico.com": [{ url: "https://rss.politico.com/politics-news.xml", domestic: true }],
  },
  ca: {
    "theglobeandmail.com": [{ url: "https://www.theglobeandmail.com/arc/outboundfeeds/rss/category/canada/", domestic: true }],
    "globalnews.ca": [{ url: "https://globalnews.ca/canada/feed/", domestic: true }],
  },
  mx: {
    "eluniversal.com.mx": [{ url: "https://www.eluniversal.com.mx/arc/outboundfeeds/rss/?outputType=xml", domestic: true }],
    "mexiconewsdaily.com": [{ url: "https://mexiconewsdaily.com/feed/", domestic: true }],
  },
  br: {
    "g1.globo.com": [{ url: "https://g1.globo.com/rss/g1/", domestic: true }],
    "folha.uol.com.br": [{ url: "https://feeds.folha.uol.com.br/poder/rss091.xml", domestic: true }],
  },
  ar: {
    "lanacion.com.ar": [{ url: "https://www.lanacion.com.ar/arc/outboundfeeds/rss/?outputType=xml", domestic: true }],
    "clarin.com": [{ url: "https://www.clarin.com/rss/lo-ultimo/", domestic: true }],
  },
  gb: {
    "bbc.com": [{ url: "https://feeds.bbci.co.uk/news/uk/rss.xml", domestic: true }],
    // The UK section (Dec 1): the world feed rarely names Britain in a headline, so it kept nothing
    // and FT fell back to Google News every hour.
    "ft.com": [{ url: "https://www.ft.com/world/uk?format=rss", domestic: true }],
  },
  fr: {
    "france24.com": [{ url: "https://www.france24.com/en/france/rss", domestic: true }, { url: "https://www.france24.com/en/rss" }],
    "rfi.fr": [{ url: "https://www.rfi.fr/en/france/rss", domestic: true }],
    "thelocal.fr": [{ url: "https://feeds.thelocal.com/rss/fr", domestic: true }],
  },
  de: {
    "tagesschau.de": [{ url: "https://www.tagesschau.de/inland/index~rss2.xml", domestic: true }],
    "dw.com": [{ url: "https://rss.dw.com/rdf/rss-en-ger", domestic: true }, { url: "https://rss.dw.com/rdf/rss-en-all" }],
  },
  it: {
    "ansa.it": [{ url: "https://www.ansa.it/english/news/english_nr_rss.xml", domestic: true }],
    "thelocal.it": [{ url: "https://feeds.thelocal.com/rss/it", domestic: true }],
    "ilpost.it": [{ url: "https://www.ilpost.it/italia/feed/", domestic: true }],
  },
  es: {
    "elpais.com": [{ url: "https://feeds.elpais.com/mrss-s/pages/ep/site/english.elpais.com/portada" }],
    "thelocal.es": [{ url: "https://feeds.thelocal.com/rss/es", domestic: true }],
    "elmundo.es": [{ url: "https://e00-elmundo.uecdn.es/elmundo/rss/espana.xml", domestic: true }],
  },
  pl: {
    "tvn24.pl": [{ url: "https://tvn24.pl/najnowsze.xml", domestic: true }],
    "notesfrompoland.com": [{ url: "https://notesfrompoland.com/feed/", domestic: true }],
  },
  ua: {
    "kyivindependent.com": [{ url: "https://kyivindependent.com/news-archive/rss/", domestic: true }],
    "kyivpost.com": [{ url: "https://www.kyivpost.com/feed", domestic: true }],
    "pravda.com.ua": [{ url: "https://www.pravda.com.ua/eng/rss/view_news/", domestic: true }],
  },
  ru: {
    "themoscowtimes.com": [{ url: "https://www.themoscowtimes.com/rss/news", domestic: true }],
    "meduza.io": [{ url: "https://meduza.io/rss/en/all", domestic: true }],
  },
  tr: {
    "hurriyetdailynews.com": [{ url: "https://www.hurriyetdailynews.com/rss/turkey", domestic: true }],
    "bianet.org": [{ url: "https://bianet.org/english/rss", domestic: true }],
    "dailysabah.com": [{ url: "https://www.dailysabah.com/rss/turkey", domestic: true }],
  },
  il: {
    "haaretz.com": [{ url: "https://www.haaretz.com/srv/haaretz-latest-headlines", domestic: true }],
    "jpost.com": [{ url: "https://www.jpost.com/rss/rssfeedsisraelnews.aspx", domestic: true }],
  },
  ir: {
    "bbc.com": [{ url: "https://feeds.bbci.co.uk/news/world/middle_east/rss.xml" }],
    "aljazeera.com": [{ url: "https://www.aljazeera.com/xml/rss/all.xml" }],
  },
  sa: {
    "arabnews.com": [{ url: "https://www.arabnews.com/rss.xml", domestic: true }],
    "aawsat.com": [{ url: "https://english.aawsat.com/feed" }],
  },
  ae: {
    "thenationalnews.com": [{ url: "https://www.thenationalnews.com/arc/outboundfeeds/rss/?outputType=xml", domestic: true }],
    "khaleejtimes.com": [{ url: "https://www.khaleejtimes.com/stories.rss", domestic: true }],
  },
  eg: {
    "madamasr.com": [{ url: "https://www.madamasr.com/en/feed/", domestic: true }],
    "dailynewsegypt.com": [{ url: "https://www.dailynewsegypt.com/feed/", domestic: true }],
    "egyptianstreets.com": [{ url: "https://egyptianstreets.com/feed/", domestic: true }],
  },
  za: {
    "dailymaverick.co.za": [{ url: "https://www.dailymaverick.co.za/dmrss/", domestic: true }],
    "citizen.co.za": [{ url: "https://www.citizen.co.za/feed/", domestic: true }],
  },
  ng: {
    "channelstv.com": [{ url: "https://www.channelstv.com/feed/", domestic: true }],
    "premiumtimesng.com": [{ url: "https://www.premiumtimesng.com/feed", domestic: true }],
  },
  in: {
    "thehindu.com": [{ url: "https://www.thehindu.com/news/national/feeder/default.rss", domestic: true }],
    "hindustantimes.com": [{ url: "https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml", domestic: true }],
    "scroll.in": [{ url: "https://feeds.feedburner.com/ScrollinArticles.rss", domestic: true }],
  },
  pk: {
    "dawn.com": [{ url: "https://www.dawn.com/feeds/pakistan", domestic: true }],
    "geo.tv": [{ url: "https://www.geo.tv/rss/1/1", domestic: true }],
  },
  cn: {
    "scmp.com": [{ url: "https://www.scmp.com/rss/4/feed", domestic: true }],
    "hongkongfp.com": [{ url: "https://hongkongfp.com/feed/" }],
    "thediplomat.com": [{ url: "https://thediplomat.com/regions/east-asia/feed/" }],
  },
  jp: {
    "japantimes.co.jp": [{ url: "https://www.japantimes.co.jp/feed/", domestic: true }],
  },
  kr: {
    "en.yna.co.kr": [{ url: "https://en.yna.co.kr/RSS/news.xml", domestic: true }],
    "koreaherald.com": [{ url: "https://www.koreaherald.com/rss/newsAll", domestic: true }],
  },
  tw: { "taipeitimes.com": [{ url: "https://www.taipeitimes.com/xml/index.rss", domestic: true }] },
  id: { "tempo.co": [{ url: "https://rss.tempo.co/", domestic: true }] },
  au: {
    "abc.net.au": [{ url: "https://www.abc.net.au/news/feed/51120/rss.xml", domestic: true }],
    "smh.com.au": [{ url: "https://www.smh.com.au/rss/national.xml", domestic: true }],
  },
};

// Why the other publishers are still on Google News (from the Nov 28 test).
export const NO_FEED = {
  "reuters.com": "no public RSS (Reuters closed its feeds; sells news to paying customers)",
  "apnews.com": "no public RSS (AP sells news to paying customers; blocked)",
  "npr.org": "feed says 'For Personal Use Only'",
  "lemonde.fr": "feed says 'strictly personal, private and non-collective use'",
  "cbc.ca": "feed timed out from GitHub's servers",
  "milenio.com": "no feed found (www.milenio.com/rss is 404, Dec 1)",
  // Dec 1, 2026, tested from GitHub's servers (the hourly job's): these block it on every feed
  // address tried, so they stay on Google News, which still finds their stories.
  "pbs.org": "GitHub's servers get a bot-check page (HTTP 202, HTML) instead of the feed",
  "jornada.com.mx": "old feed 404; the newer feed addresses answer 403",
  "rp.pl": "blocked (403) on every feed address",
  "japantoday.com": "blocked (403) on every feed address",
  "corriere.it": "feed is out of date (2024)",
  "efe.com": "feed errors (500, 429)",
  "suspilne.media": "blocked (403)",
  "t24.com.tr": "feed is broken (bad XML)",
  "timesofisrael.com": "blocked (403)",
  "alarabiya.net": "blocked (403)",
  "english.ahram.org.eg": "blocked (403)",
  "news24.com": "blocked (403)",
  "indianexpress.com": "blocked (403)",
  "caixinglobal.com": "blocked (403/406)",
  "nhk.or.jp": "English feed not found; Japanese feed out of date",
  "focustaiwan.tw": "feed links go through FeedBurner, not Focus Taiwan",
  "kompas.com": "blocked or not found",
};

export function publisherFeeds(countryId, domain) {
  return (PUBLISHER_FEEDS[countryId] && PUBLISHER_FEEDS[countryId][domain]) || null;
}
