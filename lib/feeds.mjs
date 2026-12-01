import Parser from "rss-parser";
import { ProxyAgent } from "undici";
import { createHash } from "crypto";
import { publisherFeeds } from "./publisher-feeds.mjs";

// Optional paid-proxy support. Unset by default (free, direct requests).
// When you're ready to pay for a residential proxy service (needed for
// sites that block cloud/datacenter traffic, like Ukraine's does), set
// the PROXY_URL environment variable to the connection string your
// provider gives you, e.g. http://user:pass@proxy.provider.com:8080 -
// exact format varies by provider, check their docs when you sign up.
const proxyAgent = process.env.PROXY_URL ? new ProxyAgent(process.env.PROXY_URL) : null;

const BROWSER_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
};

const parser = new Parser();

// Collects upstream failures during one country's official-source fetch,
// so "source errored" can be told apart from "nothing new today".
let officialErrors = null;
function noteOfficialError(msg) {
  if (officialErrors) officialErrors.push(String(msg).slice(0, 200));
}

// Confirmed, working official feeds. Add to this as more get verified -
// unverified countries automatically fall back to the Google News layer
// below, so a missing entry here never breaks anything.
export const OFFICIAL_FEEDS = {
  es: ["https://www.lamoncloa.gob.es/paginas/rss.aspx?tipo=1","https://www.lamoncloa.gob.es/paginas/rss.aspx?tipo=2"],
  it: ["https://www.governo.it/it/feed/rss"],
  us: ["https://www.whitehouse.gov/news/feed/"],
  gb: ["https://www.gov.uk/government/organisations/prime-ministers-office-10-downing-street.atom"],
  // Note: Ukraine's president.gov.ua actively blocks cloud/datacenter IP
  // ranges (confirmed 403 from both Render and GitHub Actions/Azure) -
  // a deliberate security measure, not a bug on our end. It runs on the
  // Google News fallback instead; not worth chasing further for a free project.
  ca: ["https://www.pm.gc.ca/en/news.rss"],
  de: ["https://www.bundeskanzler.de/service/rss/bk-de/1859752/feed.xml"],
  fr: ["https://www.elysee.fr/feed"],
  tw: ["https://english.president.gov.tw/RSSNEWS.aspx"],
  jp: ["https://japan.kantei.go.jp/index-e2.rdf"],

};

// National cyber security agencies. Their alerts and news are the government's own cyber
// statements, so they appear in that country's OFFICIAL reports, tagged CYBER. Checked from
// GitHub's servers on Nov 12, 2026. Routine items (vendor patch bulletins, ICS product
// advisories) are left out: CISA's news feed and NCSC's news carry the significant ones.
// Not yet available: India's CERT-In (no working feed), Australia's ASD (blocks automated
// requests), Canada's Cyber Centre (its alerts feed is almost entirely vendor patches).
export const CYBER_FEEDS = {
  us: [{ url: "https://www.cisa.gov/news.xml", source: "CISA" }],
  gb: [
    { url: "https://www.ncsc.gov.uk/api/1/services/v1/news-rss-feed.xml", source: "NCSC" },
    { url: "https://www.ncsc.gov.uk/api/1/services/v1/report-rss-feed.xml", source: "NCSC", maxAgeDays: 400 },
  ],
  jp: [{ url: "https://blogs.jpcert.or.jp/en/atom.xml", source: "JPCERT/CC" }],
};

// Cyberattacks that don't belong to one country (Nov 2026: a supply-chain attack on 178 websites,
// Zoom, CNN, HSBC and others, through the Optimizely testing platform). The country searches never
// see these: they keep a story only when its headline names the country. So these searches ask
// trusted outlets for cyber stories with no country required; the AI review then says whether a
// story is an actual attack, and where (or "worldwide").
export const WORLDWIDE_CYBER_SOURCES = [
  { name: "Reuters", domain: "reuters.com" },
  { name: "AP", domain: "apnews.com" },
  { name: "BBC", domain: "bbc.com" },
  { name: "The Record", domain: "therecord.media" }, // Recorded Future News: cyber and state hacking
];
export const WORLDWIDE_CYBER_TERMS = ["cyberattack", "cyber attack", "hackers", "hacked", "ransomware", "data breach", "malware", "malicious code", "spyware", "supply chain attack"];
export const WORLDWIDE_ID = "ww"; // not a country: reports from these searches carry this id

export function worldwideCyberQuery(domain) {
  return `site:${domain} (${WORLDWIDE_CYBER_TERMS.map((t) => (t.includes(" ") ? `"${t}"` : t)).join(" OR ")}) when:14d`;
}

export async function fetchWorldwideCyber() {
  const lists = await Promise.all(WORLDWIDE_CYBER_SOURCES.map(async (src) => {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(worldwideCyberQuery(src.domain))}&hl=en-US&gl=US&ceid=US:en`;
    const items = await fetchFeed(url);
    return items
      .filter((it) => !/Breaking News & Live Updates|Live Updates|Live Blog/i.test(it.title || ""))
      .sort((a, b) => new Date(b.isoDate || b.pubDate || 0) - new Date(a.isoDate || a.pubDate || 0))
      .slice(0, 30)
      .map((it) => toResultItem(it, WORLDWIDE_ID, "independent", src.name));
  }));
  const seen = new Set();
  return lists.flat().filter((it) => {
    const key = it.url || it.headline;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function fetchCyberAgencies(countryId) {
  const out = [];
  for (const cfg of CYBER_FEEDS[countryId] || []) {
    const cutoff = Date.now() - (cfg.maxAgeDays || 180) * 86400000;
    const items = (await fetchFeed(cfg.url))
      .filter((it) => {
        const t = new Date(it.isoDate || it.pubDate || 0).getTime();
        return t && t >= cutoff;
      })
      .slice(0, 20);
    for (const it of items) {
      out.push({ ...toResultItem(it, countryId, "official", cfg.source), topics: ["cyber"], agency: "cyber" });
    }
  }
  return out;
}

export const OFFICIAL_DOMAINS = {
  mx: ["gob.mx"],
  br: ["gov.br/planalto"],
  ar: ["argentina.gob.ar"],
  ua: ["president.gov.ua", "mfa.gov.ua", "mod.gov.ua"],
  pl: ["gov.pl/web/premier", "gov.pl/web/diplomacy", "gov.pl/web/national-defence"],
  il: ["gov.il"],
  ru: ["kremlin.ru", "mid.ru"],
};



// Countries where we know the official government domain but don't have
// (or can't use) a direct RSS feed - either none exists, or the site
// blocks cloud/datacenter traffic (like Ukraine's does). For these, we
// ask Google News to search *only* that domain. Google fetches the page,
// not us, so this sidesteps the block entirely - and the content is
// still 100% the government's own words, just discovered via Google
// instead of a dedicated feed. Genuinely tagged "official," not a
// workaround dressed up as one.

export const COUNTRY_INFO = {
  us: { name: "United States", sources: ["White House", "Department of Defense", "Department of State"] },
  ca: { name: "Canada", sources: ["Prime Minister's Office", "Global Affairs Canada", "National Defence"] },
  mx: { name: "Mexico", sources: ["Presidencia", "Secretaría de Relaciones Exteriores", "Defensa"] },
  br: { name: "Brazil", sources: ["Presidência", "Ministério das Relações Exteriores", "Ministério da Defesa"] },
  ar: { name: "Argentina", sources: ["Casa Rosada", "Cancillería", "Ministerio de Defensa"] },
  gb: { name: "United Kingdom", sources: ["Prime Minister's Office", "Foreign Office", "Ministry of Defence"] },
  fr: { name: "France", sources: ["Élysée", "Ministère de l'Europe et des Affaires étrangères", "Ministère des Armées"] },
  de: { name: "Germany", sources: ["Bundesregierung", "Auswärtiges Amt", "Bundeswehr"] },
  it: { name: "Italy", sources: ["Presidenza del Consiglio", "Ministero degli Esteri", "Ministero della Difesa"] },
  es: { name: "Spain", sources: ["La Moncloa", "Ministerio de Asuntos Exteriores", "Ministerio de Defensa"] },
  pl: { name: "Poland", sources: ["Kancelaria Premiera", "Ministerstwo Spraw Zagranicznych", "Ministerstwo Obrony"] },
  ua: { name: "Ukraine", sources: ["Office of the President", "Ministry of Foreign Affairs", "Ministry of Defence"] },
  ru: { name: "Russia", sources: ["Kremlin", "Ministry of Foreign Affairs", "Ministry of Defence"] },
  tr: { name: "Türkiye", sources: ["Presidency", "Ministry of Foreign Affairs", "Ministry of National Defence"] },
  il: { name: "Israel", sources: ["Prime Minister's Office", "Ministry of Foreign Affairs", "IDF"] },
  ir: { name: "Iran", sources: ["Presidency", "Ministry of Foreign Affairs", "Armed Forces"] },
  sa: { name: "Saudi Arabia", sources: ["Royal Court", "Ministry of Foreign Affairs", "Ministry of Defense"] },
  ae: { name: "United Arab Emirates", sources: ["Presidential Court", "Ministry of Foreign Affairs", "Ministry of Defence"] },
  eg: { name: "Egypt", sources: ["Presidency", "Ministry of Foreign Affairs", "Ministry of Defence"] },
  za: { name: "South Africa", sources: ["The Presidency", "DIRCO", "Department of Defence"] },
  ng: { name: "Nigeria", sources: ["State House", "Ministry of Foreign Affairs", "Defence Headquarters"] },
  in: { name: "India", sources: ["Prime Minister's Office", "Ministry of External Affairs", "Ministry of Defence"] },
  pk: { name: "Pakistan", sources: ["Prime Minister's Office", "Ministry of Foreign Affairs", "Inter-Services Public Relations"] },
  cn: { name: "China", sources: ["State Council", "Ministry of Foreign Affairs", "Ministry of National Defense"] },
  jp: { name: "Japan", sources: ["Prime Minister's Office", "Ministry of Foreign Affairs", "Ministry of Defense"] },
  kr: { name: "South Korea", sources: ["Office of the President", "Ministry of Foreign Affairs", "Ministry of National Defense"] },
  tw: { name: "Taiwan", sources: ["Presidential Office", "Ministry of Foreign Affairs", "Ministry of National Defense"] },
  id: { name: "Indonesia", sources: ["Presidential Office", "Ministry of Foreign Affairs", "Ministry of Defense"] },
  au: { name: "Australia", sources: ["Prime Minister's Office", "Department of Foreign Affairs and Trade", "Department of Defence"] },
};

export const INDEPENDENT_SOURCES = {
  "us": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "NPR",
      "domain": "npr.org"
    },
    {
      "name": "PBS NewsHour",
      "domain": "pbs.org"
    },
    {
      "name": "CBS News",
      "domain": "cbsnews.com"
    },
    {
      "name": "The Hill",
      "domain": "thehill.com"
    },
    {
      "name": "Politico",
      "domain": "politico.com"
    }
  ],
  "ca": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "CBC",
      "domain": "cbc.ca"
    },
    {
      "name": "The Globe and Mail",
      "domain": "theglobeandmail.com"
    },
    {
      "name": "Global News",
      "domain": "globalnews.ca"
    }
  ],
  "mx": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "El Universal",
      "domain": "eluniversal.com.mx"
    },
    {
      "name": "Milenio",
      "domain": "milenio.com"
    },
    {
      "name": "Mexico News Daily",
      "domain": "mexiconewsdaily.com"
    },
    {
      "name": "La Jornada",
      "domain": "jornada.com.mx"
    }
  ],
  "br": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "G1",
      "domain": "g1.globo.com"
    },
    {
      "name": "Folha de S.Paulo",
      "domain": "folha.uol.com.br"
    }
  ],
  "ar": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "La Nacion",
      "domain": "lanacion.com.ar"
    },
    {
      "name": "Clarin",
      "domain": "clarin.com"
    }
  ],
  "gb": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "BBC",
      "domain": "bbc.com"
    },
    {
      "name": "Financial Times",
      "domain": "ft.com"
    }
  ],
  "fr": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "Le Monde",
      "domain": "lemonde.fr"
    },
    {
      "name": "France 24",
      "domain": "france24.com"
    },
    {
      "name": "RFI",
      "domain": "rfi.fr"
    },
    {
      "name": "The Local France",
      "domain": "thelocal.fr"
    }
  ],
  "de": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "Tagesschau",
      "domain": "tagesschau.de"
    },
    {
      "name": "Deutsche Welle",
      "domain": "dw.com"
    }
  ],
  "it": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "ANSA",
      "domain": "ansa.it"
    },
    {
      "name": "Corriere della Sera",
      "domain": "corriere.it"
    },
    {
      "name": "The Local Italy",
      "domain": "thelocal.it"
    },
    {
      "name": "Il Post",
      "domain": "ilpost.it"
    }
  ],
  "es": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "EFE",
      "domain": "efe.com"
    },
    {
      "name": "El Pais",
      "domain": "elpais.com"
    },
    {
      "name": "The Local Spain",
      "domain": "thelocal.es"
    },
    {
      "name": "El Mundo",
      "domain": "elmundo.es"
    }
  ],
  "pl": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "TVN24",
      "domain": "tvn24.pl"
    },
    {
      "name": "Rzeczpospolita",
      "domain": "rp.pl"
    },
    {
      "name": "Notes from Poland",
      "domain": "notesfrompoland.com"
    }
  ],
  "ua": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "The Kyiv Independent",
      "domain": "kyivindependent.com"
    },
    {
      "name": "Suspilne",
      "domain": "suspilne.media"
    },
    {
      "name": "Kyiv Post",
      "domain": "kyivpost.com"
    },
    {
      "name": "Ukrainska Pravda",
      "domain": "pravda.com.ua"
    }
  ],
  "ru": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "The Moscow Times",
      "domain": "themoscowtimes.com"
    },
    {
      "name": "Meduza",
      "domain": "meduza.io"
    }
  ],
  "tr": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "T24",
      "domain": "t24.com.tr"
    },
    {
      "name": "Hurriyet Daily News",
      "domain": "hurriyetdailynews.com"
    },
    {
      "name": "Bianet",
      "domain": "bianet.org"
    },
    {
      "name": "Daily Sabah",
      "domain": "dailysabah.com"
    }
  ],
  "il": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "The Times of Israel",
      "domain": "timesofisrael.com"
    },
    {
      "name": "Haaretz",
      "domain": "haaretz.com"
    },
    {
      "name": "The Jerusalem Post",
      "domain": "jpost.com"
    }
  ],
  "ir": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "BBC",
      "domain": "bbc.com"
    },
    {
      "name": "Al Jazeera",
      "domain": "aljazeera.com"
    }
  ],
  "sa": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "Arab News",
      "domain": "arabnews.com"
    },
    {
      "name": "Al Arabiya",
      "domain": "alarabiya.net"
    },
    {
      "name": "Asharq Al-Awsat",
      "domain": "aawsat.com"
    }
  ],
  "ae": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "The National",
      "domain": "thenationalnews.com"
    },
    {
      "name": "Khaleej Times",
      "domain": "khaleejtimes.com"
    }
  ],
  "eg": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "Ahram Online",
      "domain": "english.ahram.org.eg"
    },
    {
      "name": "Mada Masr",
      "domain": "madamasr.com"
    },
    {
      "name": "Daily News Egypt",
      "domain": "dailynewsegypt.com"
    },
    {
      "name": "Egyptian Streets",
      "domain": "egyptianstreets.com"
    }
  ],
  "za": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "News24",
      "domain": "news24.com"
    },
    {
      "name": "Daily Maverick",
      "domain": "dailymaverick.co.za"
    },
    {
      "name": "The Citizen",
      "domain": "citizen.co.za"
    }
  ],
  "ng": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "Channels TV",
      "domain": "channelstv.com"
    },
    {
      "name": "Premium Times",
      "domain": "premiumtimesng.com"
    }
  ],
  "in": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "The Hindu",
      "domain": "thehindu.com"
    },
    {
      "name": "The Indian Express",
      "domain": "indianexpress.com"
    },
    {
      "name": "Hindustan Times",
      "domain": "hindustantimes.com"
    },
    {
      "name": "Scroll",
      "domain": "scroll.in"
    }
  ],
  "pk": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "Dawn",
      "domain": "dawn.com"
    },
    {
      "name": "Geo News",
      "domain": "geo.tv"
    }
  ],
  "cn": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "South China Morning Post",
      "domain": "scmp.com"
    },
    {
      "name": "Caixin Global",
      "domain": "caixinglobal.com"
    },
    {
      "name": "Hong Kong Free Press",
      "domain": "hongkongfp.com"
    },
    {
      "name": "The Diplomat",
      "domain": "thediplomat.com"
    }
  ],
  "jp": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "NHK",
      "domain": "nhk.or.jp"
    },
    {
      "name": "The Japan Times",
      "domain": "japantimes.co.jp"
    },
    {
      "name": "Japan Today",
      "domain": "japantoday.com"
    }
  ],
  "kr": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "Yonhap",
      "domain": "en.yna.co.kr"
    },
    {
      "name": "The Korea Herald",
      "domain": "koreaherald.com"
    }
  ],
  "tw": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "Focus Taiwan",
      "domain": "focustaiwan.tw"
    },
    {
      "name": "Taipei Times",
      "domain": "taipeitimes.com"
    }
  ],
  "id": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "Kompas",
      "domain": "kompas.com"
    },
    {
      "name": "Tempo",
      "domain": "tempo.co"
    }
  ],
  "au": [
    {
      "name": "Reuters",
      "domain": "reuters.com"
    },
    {
      "name": "AP",
      "domain": "apnews.com"
    },
    {
      "name": "ABC News Australia",
      "domain": "abc.net.au"
    },
    {
      "name": "The Sydney Morning Herald",
      "domain": "smh.com.au"
    }
  ]
};

export const COUNTRY_NEWS_TERMS = {
  "us": [
    "United States",
    "U.S.",
    "Washington",
    "American"
  ],
  "ca": [
    "Canada",
    "Canadian",
    "Ottawa",
    "Toronto"
  ],
  "mx": [
    "Mexico",
    "Mexican",
    "Mexico City",
    "Ciudad de Mexico"
  ],
  "br": [
    "Brazil",
    "Brazilian",
    "Brasilia",
    "Brasil"
  ],
  "ar": [
    "Argentina",
    "Argentine",
    "Buenos Aires"
  ],
  "gb": [
    "United Kingdom",
    "Britain",
    "British",
    "London"
  ],
  "fr": [
    "France",
    "French",
    "Paris"
  ],
  "de": [
    "Germany",
    "German",
    "Berlin",
    "Deutschland"
  ],
  "it": [
    "Italy",
    "Italian",
    "Rome"
  ],
  "es": [
    "Spain",
    "Spanish",
    "Madrid",
    "Barcelona"
  ],
  "pl": [
    "Poland",
    "Polish",
    "Warsaw",
    "Polska"
  ],
  "ua": [
    "Ukraine",
    "Ukrainian",
    "Kyiv",
    "Kiev",
    "Odesa",
    "Ukraine"
  ],
  "ru": [
    "Russia",
    "Russian",
    "Moscow",
    "Kremlin",
    "St Petersburg",
    "Saint Petersburg"
  ],
  "tr": [
    "Turkey",
    "Türkiye",
    "Turkish",
    "Ankara",
    "Istanbul"
  ],
  "il": [
    "Israel",
    "Israeli",
    "Jerusalem",
    "Tel Aviv",
    "IDF"
  ],
  "ir": [
    "Iran",
    "Iranian",
    "Tehran",
    "IRGC"
  ],
  "sa": [
    "Saudi Arabia",
    "Saudi",
    "Riyadh",
    "Jeddah"
  ],
  "ae": [
    "United Arab Emirates",
    "UAE",
    "Emirati",
    "Abu Dhabi",
    "Dubai"
  ],
  "eg": [
    "Egypt",
    "Egyptian",
    "Cairo",
    "Suez"
  ],
  "za": [
    "South Africa",
    "South African",
    "Pretoria",
    "Johannesburg",
    "Cape Town",
    "Ramaphosa",
    "Durban"
  ],
  "ng": [
    "Nigeria",
    "Nigerian",
    "Abuja",
    "Lagos"
  ],
  "in": [
    "India",
    "Indian",
    "New Delhi",
    "Mumbai"
  ],
  "pk": [
    "Pakistan",
    "Pakistani",
    "Islamabad",
    "Karachi",
    "Rawalpindi"
  ],
  "cn": [
    "China",
    "Chinese",
    "Beijing",
    "Shanghai",
    "Hong Kong",
    "Xi"
  ],
  "jp": [
    "Japan",
    "Japanese",
    "Tokyo",
    "Osaka"
  ],
  "kr": [
    "South Korea",
    "South Korean",
    "Seoul",
    "Korea"
  ],
  "tw": [
    "Taiwan",
    "Taiwanese",
    "Taipei",
    "Kaohsiung"
  ],
  "id": [
    "Indonesia",
    "Indonesian",
    "Jakarta"
  ],
  "au": [
    "Australia",
    "Australian",
    "Canberra",
    "Sydney",
    "Melbourne"
  ]
};

const HTML_ENTITIES = {
  "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'",
  "&nbsp;": " ", "&iacute;": "\u00ed", "&aacute;": "\u00e1", "&eacute;": "\u00e9",
  "&oacute;": "\u00f3", "&uacute;": "\u00fa", "&ntilde;": "\u00f1",
};

function decodeEntities(str = "") {
  let out = str.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(code));
  for (const [entity, char] of Object.entries(HTML_ENTITIES)) {
    out = out.replaceAll(entity, char);
  }
  return out;
}

export function stripHtml(str = "") {
  return decodeEntities(str.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();
}

function toSummary(item) {
  const raw = item.contentSnippet || item.content || item.summary || "";
  const clean = stripHtml(raw);
  return clean.length > 220 ? clean.slice(0, 217) + "\u2026" : clean;
}

const COUNTRY_TIMEZONES = {
  br: "America/Sao_Paulo",
  in: "Asia/Kolkata",
};

function toDateLabel(item, countryId) {
  const d = item.isoDate || item.pubDate;
  if (!d) return "Recent";

  const parsed = new Date(d);
  if (isNaN(parsed)) return "Recent";

  const timeZone = COUNTRY_TIMEZONES[countryId] || undefined;

  const datePart = parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone,
  });

  if (item.dateOnly) return datePart;

  const timePart = parsed.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });

  return `${datePart} \u00B7 ${timePart}`;
}

export function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

// Google News answers HTTP 429 ("too many requests") when its searches arrive in a burst, and a
// country's outlets are all fetched at once. So its searches go out one at a time, a short gap
// apart, and a 429 is tried once more after a pause. (Dec 1, 2026: two searches got 429 in the
// hourly run; the same kind of searches sent 1.5 s apart from GitHub's servers all answered.)
export const GOOGLE_NEWS_GAP_MS = Number(process.env.WIREROOM_GOOGLE_NEWS_GAP_MS) || 1200;
const GOOGLE_NEWS_RETRY_MS = 8000;
let googleNewsNextAt = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isGoogleNews = (url) => /^https:\/\/news\.google\.com\//.test(url);
// Reserves the next free slot and waits for it, so parallel callers line up instead of bursting.
async function googleNewsTurn() {
  const now = Date.now();
  const at = Math.max(now, googleNewsNextAt);
  googleNewsNextAt = at + GOOGLE_NEWS_GAP_MS;
  if (at > now) await sleep(at - now);
}

async function fetchFeed(url) {
  const google = isGoogleNews(url);
  if (google) await googleNewsTurn();
  const controller = new AbortController();
  let timeoutId = setTimeout(() => controller.abort(), 8000);
  try {
    const fetchOptions = { headers: BROWSER_HEADERS, signal: controller.signal };
    if (proxyAgent) fetchOptions.dispatcher = proxyAgent;

    let res = await fetch(url, fetchOptions);
    if (res.status === 429 && google) {
      clearTimeout(timeoutId);
      const after = Number(res.headers.get("retry-after"));
      await sleep(Number.isFinite(after) && after > 0 ? Math.min(30, after) * 1000 : GOOGLE_NEWS_RETRY_MS);
      await googleNewsTurn();
      timeoutId = setTimeout(() => controller.abort(), 8000);
      res = await fetch(url, fetchOptions);
    }
    if (!res.ok) throw new Error(`Status code ${res.status}`);

    const xml = await res.text();
    const feed = await parser.parseString(xml);
    return feed.items || [];
  } catch (err) {
    console.error(`Feed failed: ${url} - ${err.message}`);
    noteOfficialError(`${url}: ${err.message}`);
    return []; // one bad feed never breaks the whole run
  } finally {
    clearTimeout(timeoutId);
  }
}

export function toResultItem(item, countryId, sourceType, source) {
  const key = item.link || item.title || Math.random().toString();
  const hash = createHash("sha1").update(key).digest("hex").slice(0, 16);

  const rawDate = item.isoDate || item.pubDate || null;

  const effectiveDateOnly =
    Boolean(item.dateOnly) ||
    (countryId === "br" && sourceType === "official");

  const displayItem = { ...item, dateOnly: effectiveDateOnly };

  let displayDate = toDateLabel(displayItem, countryId);

  // Brazil official results are discovered through Google News, whose
  // timestamp can fall on the previous calendar day in Brazil.
  // When the government headline contains the actual date, use it.
  if (countryId === "br" && sourceType === "official") {
    const brazilDateMatch = `${item.title || ""} ${item.contentSnippet || ""}`.match(
      /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/
    );

    if (brazilDateMatch) {
      const [, day, month, year] = brazilDateMatch;
      const months = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
      ];

      const monthIndex = Number(month) - 1;

      if (monthIndex >= 0 && monthIndex < 12) {
        displayDate = `${months[monthIndex]} ${Number(day)}, ${year}`;
      }
    }
  }

  return {
    id: `${countryId}-${sourceType}-${hash}`,
    countryId,
    sourceType,
    source,
    headline: stripHtml(item.title || "Untitled"),
    summary: toSummary(item),
    date: displayDate,
    publishedAt: rawDate,
    dateOnly: effectiveDateOnly,
    url: item.link || "",
    importance: sourceType === "official" ? 3 : 2,
  };
}

// Fetches official content indirectly via Google News, restricted to a
// specific government domain. Double-checks each result's actual link
// domain before trusting it - belt and suspenders.

// Government sites that publish mainly in a local language often need a
// same-language query to be indexed as "News" results by Google - an
// English-only search can come back empty even when the site IS indexed.
const DOMAIN_SEARCH_LOCALE = {
  mx: { hl: "es-MX", gl: "MX", term: "presidencia" },
  br: { hl: "pt-BR", gl: "BR", term: "Presidente da República" },
  ar: { hl: "es-419", gl: "AR", term: "Comunicado Oficial Número" },
  ua: { hl: "uk", gl: "UA", term: "" },
  kr: { hl: "ko", gl: "KR", term: "ëŒ€í†µë ¹" },
};

async function fetchPolandOfficialPage(url, section, source) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(url, {
      headers: BROWSER_HEADERS,
      signal: controller.signal
    });

    if (!res.ok) throw new Error(`Status code ${res.status}`);

    const html = await res.text();
    const items = [];

    const blockRe = /<div class="event">[\s\S]*?<span class="date">\s*(\d{2})\.(\d{2})\.(\d{4})\s*<\/span>[\s\S]*?<div class="title">\s*<a href="([^"]+)">\s*([\s\S]*?)\s*<\/a>/gi;

    for (const match of html.matchAll(blockRe)) {
      const [, day, month, year, href, rawTitle] = match;
      const title = stripHtml(rawTitle || "");

      if (!title || title.length < 8) continue;
      if (!href.startsWith(section + "/")) continue;

      const isoDate = `${year}-${month}-${day}T12:00:00.000Z`;
      const link = href.startsWith("http")
        ? href
        : `https://www.gov.pl${href}`;

      items.push({
        title,
        content: title,
        pubDate: isoDate,
        isoDate,
        dateOnly: true,
        link,
        source
      });
    }

    return items;
  } catch (err) {
    console.error(`Poland official page failed: ${url} - ${err.message}`);
    noteOfficialError(`Poland: ${err.message}`);
    return [];
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchOfficialViaGoogle(countryId, domains) {
  if (countryId === "pl") {
    const pages = [
      ["https://www.gov.pl/web/premier", "/web/premier", "Prime Minister's Office"],
      ["https://www.gov.pl/web/diplomacy/news-", "/web/diplomacy", "Ministry of Foreign Affairs"],
      ["https://www.gov.pl/web/national-defence/news", "/web/national-defence", "Ministry of National Defence"]
    ];

    const out = [];
    const seen = new Set();

    for (const [url, section, source] of pages) {
      const items = await fetchPolandOfficialPage(url, section, source);

      for (const item of items) {
        if (seen.has(item.link)) continue;
        seen.add(item.link);
        out.push(item);
      }
    }

    return out;
  }

  if (countryId === "ru") {
    const cutoff = Date.now() - 180 * 24 * 60 * 60 * 1000;
    const out = [];
    const seen = new Set();

    for (const domain of domains) {
      const queries = domain === "kremlin.ru"
        ? [`site:${domain}`]
        : [`site:${domain} "Foreign Minister"`, `site:${domain} "Ministry of Foreign Affairs"`];

      for (const query of queries) {
        const url = "https://news.google.com/rss/search?q=" +
          encodeURIComponent(query) + "&hl=en-US&gl=US&ceid=US:en";
        const domainItems = await fetchFeed(url);

        for (const item of domainItems) {
          const title = stripHtml(item.title || "");
          const published = new Date(item.isoDate || item.pubDate || 0).getTime();

          if (!published || published < cutoff) continue;

          if (domain === "kremlin.ru") {
            if (/Photos|Latest events|Using Website Content|Correspondence from citizens|Videos and Photos/i.test(title)) continue;
          } else {
            if (/Visa to Russia|Notary Services|Embassy|Consulate|Contacts|Home|About|Addresses/i.test(title)) continue;
          }

          const key = item.link || item.title || "";
          if (seen.has(key)) continue;
          seen.add(key);
          out.push(item);
        }
      }
    }

    return out;
  }

  const siteQuery = domains.map((d) => `site:${d}`).join(" OR ");
  const locale = DOMAIN_SEARCH_LOCALE[countryId] || { hl: "en-US", gl: "US", term: "" };
  const fullQuery = locale.term ? `${locale.term} ${siteQuery}` : siteQuery;
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(fullQuery)}&hl=${locale.hl}&gl=${locale.gl}&ceid=${locale.gl}:${locale.hl}`;
  const items = await fetchFeed(url);

  return items.filter((item) => {
    if (countryId === "mx") {
      const text = `${item.title || ""} ${item.contentSnippet || ""}`;
      return /Gob MX/i.test(text);
    }

    if (countryId === "br") {
      const text = `${item.title || ""} ${item.contentSnippet || ""}`;
      if (!/Planalto/i.test(text)) return false;

      // Ignore static Planalto navigation/index pages.
      if (/Página Inicial|Indice|Índice|^Home|Área de Imprensa/i.test(item.title || "")) {
        return false;
      }

      return true;
    }    if (countryId === "ar") {
      const text = `${item.title || ""} ${item.contentSnippet || ""}`;
      return /Comunicado Oficial Número/i.test(text);
    }


    if (countryId === "ua") {
      // The Google News query is already restricted to the
      // configured Ukrainian government domains.
      return true;
    }

    return domains.some((d) => domainOf(item.link || "").includes(d));
  });
}
// Does this country have ANY configured way to reach an official source
// (direct feed or domain-restricted search) - regardless of whether
// today's run happened to find items? This is what lets the frontend
// distinguish "verified source, just quiet today" from "we haven't
// found a way in for this country yet."
async function fetchKoreaOfficial() {
  const body = "pageNo=1&pagePerCnt=10&MENU_CD=nFSy219D&CONTENTS_CD=vqNUjDNc&pSiteNo=2&pBoardSeq=2&BBS_CD=&SHORT_URL=briefings";

  try {
    const res = await fetch("https://www.president.go.kr/ajaxf/frBoard/bbsViewGalleryList.do", {
      method: "POST",
      headers: {
        ...BROWSER_HEADERS,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body
    });

    if (!res.ok) throw new Error(`Status code ${res.status}`);

    const data = await res.json();

    return (data?.data?.list || []).map(item => ({
      title: item.SUBJECT || "Untitled",
      content: item.CONTENTS || "",
      pubDate: item.WRITE_DT
        ? item.WRITE_DT.replace(" ", "T").replace(/\.\d+$/, "") + "+09:00"
        : null,
      isoDate: item.WRITE_DT
        ? item.WRITE_DT.replace(" ", "T").replace(/\.\d+$/, "") + "+09:00"
        : null,
      link: item.BBS_CD
        ? `https://www.president.go.kr/briefings/${item.BBS_CD}`
        : ""
    }));
  } catch (err) {
    console.error(`Korea official feed failed: ${err.message}`);
    noteOfficialError(`Korea: ${err.message}`);
    return [];
  }
}
async function fetchIsraelOfficial() {
  const cutoff = Date.now() - 180 * 24 * 60 * 60 * 1000;

  const queries = [
    ['site:gov.il/en "Prime Minister Office"', "Prime Minister's Office"],
    ['site:gov.il/en "Ministry of Foreign Affairs"', "Ministry of Foreign Affairs"],
    ['site:gov.il/en "Ministry of Defense"', "Ministry of Defense"]
  ];

  const out = [];
  const seen = new Set();

  for (const [query, source] of queries) {
    try {
      const url =
        "https://news.google.com/rss/search?q=" +
        encodeURIComponent(query) +
        "&hl=en-US&gl=US&ceid=US:en";

      const items = await fetchFeed(url);

      for (const item of items) {
        const title = stripHtml(item.title || "");
        const snippet = stripHtml(
          item.contentSnippet || item.content || item.summary || ""
        );
        const published = new Date(
          item.isoDate || item.pubDate || 0
        ).getTime();

        if (!published || published < cutoff) continue;

        const combined = title + " " + snippet;

        if (!/gov\.il/i.test(combined)) continue;

        if (
          /Prime Minister Office - Gov\.il/i.test(title) ||
          /government services and information website/i.test(title) ||
          /Book an appointment|GoVisit|Contact us|Home|About|Addresses|Mossad \| Contact us/i.test(title)
        ) continue;

        const key = item.link || item.title || "";
        if (seen.has(key)) continue;
        seen.add(key);

        out.push({
          ...item,
          source
        });
      }
    } catch (err) {
      console.error("Israel official query failed: " + err.message);
      noteOfficialError("Israel: " + err.message);
    }
  }

  return out;
}

async function fetchChinaOfficial() {
  const urls = [
    "https://www.mfa.gov.cn/eng/xw/zyxw/",
    "https://www.mfa.gov.cn/eng/xw/wjbxw/"
  ];

  try {
    const pages = await Promise.all(urls.map(async (url) => {
      const res = await fetch(url, { headers: BROWSER_HEADERS });
      if (!res.ok) throw new Error("Status code " + res.status + " for " + url);
      return await res.text();
    }));

    const items = [];

    for (const html of pages) {
      const matches = html.matchAll(/<div>\s*<a\s+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>\s*<div>\s*([A-Za-z]+\s+\d{1,2},\s+\d{4})\s*<\/div>\s*<\/div>/gi);

      for (const match of matches) {
        const [, href, rawTitle, dateStr] = match;

        const title = rawTitle
          .replace(/<[^>]+>/g, "")
          .replace(/\s+/g, " ")
          .trim();

        const date = new Date(dateStr);

        if (!title || Number.isNaN(date.getTime())) continue;

        const articleUrl = new URL(href, "https://www.mfa.gov.cn/eng/xw/").href;

        let isoDate = date.toISOString();
        let dateOnly = true;

        try {
          const articlePathMatch = articleUrl.match(/\/(t\d+_\d+)\.html$/);
          if (articlePathMatch) {
            const articlePath = articlePathMatch[1];
            const mirrorUrl = "https://un.china-mission.gov.cn/eng/zgyw/" + articlePath.slice(1, 7) + "/" + articlePath + ".htm";

            const mirrorRes = await fetch(mirrorUrl, { headers: BROWSER_HEADERS });
            if (mirrorRes.ok) {
              const mirrorHtml = await mirrorRes.text();
              const timeMatch = mirrorHtml.match(/(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\s+\d{1,2}:\d{2})/);

              if (timeMatch) {
                const parts = timeMatch[1].match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\s+(\d{1,2}):(\d{2})/);
                if (parts) {
                  if (Number(parts[4]) !== 0 || Number(parts[5]) !== 0) {
                    isoDate = new Date(
                      Number(parts[1]),
                      Number(parts[2]) - 1,
                      Number(parts[3]),
                      Number(parts[4]),
                      Number(parts[5])
                    ).toISOString();
                    dateOnly = false;
                  }
                }
              }
            }
          }
        } catch {}

        items.push({
          title,
          content: title,
          pubDate: isoDate,
          isoDate,
          dateOnly,
          link: articleUrl
        });
      }
    }

    const seen = new Set();

    return items
      .filter(item => {
        if (seen.has(item.link)) return false;
        seen.add(item.link);
        return true;
      })
      .sort((a, b) => new Date(b.isoDate) - new Date(a.isoDate));
  } catch (err) {
    console.error("China official feed failed: " + err.message);
    noteOfficialError("China: " + err.message);
    return [];
  }
}
async function fetchAustraliaOfficial() {
  const url = "https://www.pm.gov.au/media?page=0";

  try {
    const res = await fetch(url, { headers: BROWSER_HEADERS });
    if (!res.ok) throw new Error("Status code " + res.status);

    const html = await res.text();
    const items = [];
    const matches = html.matchAll(
      /<h3[^>]*class="card-title"[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>\s*<\/h3>\s*<div[^>]*class="card-text date"[^>]*>\s*<time[^>]*datetime="([^"]+)"[^>]*>/gi
    );

    for (const match of matches) {
      const [, href, rawTitle, dateStr] = match;
      const title = rawTitle
        .replace(/<[^>]+>/g, "")
        .replace(/\s+/g, " ")
        .trim();

      const date = new Date(dateStr);
      if (!title || Number.isNaN(date.getTime())) continue;

      items.push({
        title,
        content: title,
        pubDate: date.toISOString(),
        isoDate: date.toISOString(),
        link: new URL(href, "https://www.pm.gov.au/").href
      });
    }

    return items
      .filter((item, index, arr) => arr.findIndex(x => x.link === item.link) === index)
      .sort((a, b) => new Date(b.isoDate) - new Date(a.isoDate));
  } catch (err) {
    console.error("Australia official feed failed: " + err.message);
    noteOfficialError("Australia: " + err.message);
    return [];
  }
}
async function fetchIndiaOfficial() {
  const url = "https://www.pib.gov.in/PMContents/PMContents.aspx?lang=1&menuid=1&reg=3";

  try {
    const res = await fetch(url, { headers: BROWSER_HEADERS });
    if (!res.ok) throw new Error("Status code " + res.status);

    const html = await res.text();
    const items = [];
    const matches = html.matchAll(
      /<li><a[^>]*href='([^']*PressReleseDetail\.aspx\?PRID=\d+)'[^>]*>([^<]+)<\/a>\s*<span[^>]*>Posted on:\s*([^<]+)/gi
    );

    for (const match of matches) {
      const [, href, rawTitle, dateStr] = match;
      const title = rawTitle
        .replace(/<[^>]+>/g, "")
        .replace(/\s+/g, " ")
        .trim();

      const parsedDate = new Date(dateStr.trim() + " UTC");
      if (!title || Number.isNaN(parsedDate.getTime())) continue;

      const isoDate = parsedDate.toISOString();

      items.push({
        title,
        content: title,
        pubDate: isoDate,
        isoDate,
        dateOnly: true,
        link: new URL(href, "https://www.pib.gov.in/").href
      });
    }

    if (items.length === 0) {
      noteOfficialError("India: page loaded but no press releases could be parsed (layout may have changed)");
    }
    return items
      .filter((item, index, arr) => arr.findIndex(x => x.link === item.link) === index)
      .sort((a, b) => new Date(b.isoDate) - new Date(a.isoDate));
  } catch (err) {
    console.error("India official feed failed: " + err.message);
    noteOfficialError("India: " + err.message);
    return [];
  }
}
export function hasVerifiedOfficialSource(countryId) {
  return Boolean(OFFICIAL_FEEDS[countryId] || OFFICIAL_DOMAINS[countryId] || countryId === "kr" || countryId === "cn" || countryId === "au" || countryId === "in");
}

// Does a news headline really concern this country? The country (or one of its terms) must
// appear early in the headline itself, not just somewhere in the story. Used for every NEWS
// source: Google News searches and GDELT (lib/gdelt.mjs).
const normalizeNewsText = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // accents (é -> e)
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const DASHES = ["-", String.fromCharCode(0x2013), String.fromCharCode(0x2014)];
const US_TERMS = ["united states", "u s", "usa", "american", "americans", "washington", "white house", "pentagon", "congress", "senate", "house of representatives", "federal reserve", "supreme court", "nasa"];
const NOISY_TITLE = /fashion week|billie jean king cup|football|soccer|nba|nfl|mlb|nhl|tennis|cricket|rugby|celebrity|movie|film|album|concert|music|horoscope|crossword|recipe|reality tv|editorial cartoon/i;

export function headlineRelevant(countryId, rawTitle, sourceName = "") {
  const title = String(rawTitle || "");
  const info = COUNTRY_INFO[countryId];
  const relevanceTerms = COUNTRY_NEWS_TERMS[countryId] || (info ? [info.name] : []);

  // Google News appends the publisher to headlines; drop that so the name can't make a story
  // look country-specific.
  let relevanceTitle = title;
  for (const name of [sourceName, "Reuters", "AP News"].filter(Boolean)) {
    const suffix = DASHES.map((d) => ` ${d} ${name}`).find((x) => relevanceTitle.endsWith(x));
    if (suffix) { relevanceTitle = relevanceTitle.slice(0, -suffix.length); break; }
  }

  // The country must appear in roughly the first half of the headline.
  const titleWindow = relevanceTitle.slice(0, Math.max(35, Math.ceil(relevanceTitle.length * 0.45)));
  const whole = ` ${normalizeNewsText(relevanceTitle)} `;
  const windowText = ` ${normalizeNewsText(titleWindow)} `;

  let relevant = relevanceTerms.some((term) => {
    const t = normalizeNewsText(term);
    // Short terms (UK, UAE, IDF) must be whole words; longer ones may start a word
    // ("Israel" also matches "Israeli").
    return t && windowText.includes(t.length <= 4 ? ` ${t} ` : ` ${t}`);
  });
  if (countryId === "us") relevant = US_TERMS.some((t) => whole.includes(` ${t} `));
  if (countryId === "mx") relevant = /\b(mexico|mexican|mexicans)\b/.test(whole.replaceAll(" new mexico ", " "));

  if (!relevant) return false;
  if (NOISY_TITLE.test(title)) return false;
  if (/Breaking News & Live Updates|Live Updates|Live Blog/i.test(title)) return false;
  return true;
}

// Headlines that are never news for a country panel (sports, culture, live blogs).
export function noisyHeadline(title) {
  return NOISY_TITLE.test(String(title || "")) || /Breaking News & Live Updates|Live Updates|Live Blog/i.test(String(title || ""));
}

const linkHost = (u) => { try { return new URL(u).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };
const PUBLISHER_HOSTS = { "bbc.com": ["bbc.com", "bbc.co.uk"] };
// Busy outlets (G1, The Hindu) post hundreds a day; the newest 15 per hour keeps a country's
// 500-report archive from filling up with one outlet in a day or two.
export const MAX_PER_PUBLISHER_FEED = 15;

// Feed descriptions, kept out of the public data file: the AI briefs read them (link -> text)
// within the same hourly run (scripts/fetch-feeds.mjs writes .cache/snippets.json, which is
// never committed). Wire Room doesn't display them.
export const privateSnippets = new Map();

// One publisher's own RSS feeds -> items for toResultItem: headline, the publisher's own link,
// date and outlet. The feed's description is dropped unless the feed is marked snippets: true.
export function publisherItems(countryId, sourceConfig, feedConfig, items, cutoff = 0) {
  const hosts = PUBLISHER_HOSTS[sourceConfig.domain] || [sourceConfig.domain];
  const out = [];
  for (const item of items || []) {
    const title = stripHtml(item.title || "").replace(/\s+/g, " ").trim();
    const link = typeof item.link === "string" && /^https?:\/\//i.test(item.link) ? item.link.trim() : "";
    const host = linkHost(link);
    if (!title || !link || !hosts.some((h) => host === h || host.endsWith(`.${h}`))) continue; // only the publisher's own pages
    const published = new Date(item.isoDate || item.pubDate || 0).getTime();
    if (!published || published < cutoff || published > Date.now() + 3600000) continue;
    if (noisyHeadline(title)) continue;
    if (!feedConfig.domestic && !headlineRelevant(countryId, title, sourceConfig.name)) continue;
    const kept = { title, link, isoDate: new Date(published).toISOString(), sourceName: sourceConfig.name, via: "publisher-rss" };
    if (feedConfig.snippets) kept.contentSnippet = item.contentSnippet || "";
    const desc = stripHtml(item.contentSnippet || item.content || item.summary || "").replace(/\s+/g, " ").trim();
    if (desc && desc !== title) privateSnippets.set(link, desc.slice(0, 300));
    out.push(kept);
  }
  return out;
}

async function fetchPublisherNews(countryId, sourceConfig, feeds, cutoff) {
  const lists = await Promise.all(feeds.map(async (f) => publisherItems(countryId, sourceConfig, f, await fetchFeed(f.url), cutoff)));
  const seen = new Set();
  return lists.flat()
    .filter((i) => !seen.has(i.link) && seen.add(i.link))
    .sort((a, b) => b.isoDate.localeCompare(a.isoDate))
    .slice(0, MAX_PER_PUBLISHER_FEED);
}

export async function fetchAllForCountry(countryId) {
  const info = COUNTRY_INFO[countryId];
  if (!info) return { official: [], independent: [], officialVerified: false };

  officialErrors = [];
  let officialRaw = [];
  if (OFFICIAL_FEEDS[countryId]) {
    officialRaw = (await Promise.all(OFFICIAL_FEEDS[countryId].map(fetchFeed))).flat();
  } else if (countryId === "kr") {
    officialRaw = await fetchKoreaOfficial();
  } else if (countryId === "il") {
    officialRaw = await fetchIsraelOfficial();
  } else if (OFFICIAL_DOMAINS[countryId]) {
    officialRaw = await fetchOfficialViaGoogle(countryId, OFFICIAL_DOMAINS[countryId]);
  } else if (countryId === "au") {
    officialRaw = await fetchAustraliaOfficial();
  } else if (countryId === "in") {
    officialRaw = await fetchIndiaOfficial();
  } else if (countryId === "cn" || countryId === "au" || countryId === "in") {
    officialRaw = await fetchChinaOfficial();
  }
  const officialFetchErrors = officialErrors || [];
  officialErrors = null;
  const sortNewestFirst = (items) =>
    [...items].sort((a, b) => {
      const diff =
        new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0);
      if (diff !== 0) return diff;
      return String(a.id || "").localeCompare(String(b.id || ""));
    });

  const official = sortNewestFirst(
    officialRaw.map((item) =>
      toResultItem(item, countryId, "official", item.source || info.sources[0])
    )
  );

  const configuredSources = INDEPENDENT_SOURCES[countryId];

  let independentRaw = [];

  if (configuredSources?.length) {
    const cutoff = Date.now() - 180 * 24 * 60 * 60 * 1000;

    const results = await Promise.all(
      configuredSources.map(async (sourceConfig) => {
        // The publisher's own feed when it has a usable one (lib/publisher-feeds.mjs).
        const ownFeeds = publisherFeeds(countryId, sourceConfig.domain);
        if (ownFeeds) {
          const own = await fetchPublisherNews(countryId, sourceConfig, ownFeeds, cutoff);
          // Feeds go down now and then (PBS sent broken XML, Rzeczpospolita a 403 in testing):
          // fall back to the Google News search for this run so the outlet doesn't vanish.
          if (own.length || process.env.WIREROOM_GOOGLE_NEWS === "0") return own;
        } else if (process.env.WIREROOM_GOOGLE_NEWS === "0") return [];

        const relevanceTerms = COUNTRY_NEWS_TERMS[countryId] || [info.name];
        const termQuery = relevanceTerms
          .map((term) => `"${term}"`)
          .join(" OR ");
        const searchQuery = `site:${sourceConfig.domain} (${termQuery})`;
        const url =
          `https://news.google.com/rss/search?q=${encodeURIComponent(searchQuery)}&hl=en-US&gl=US&ceid=US:en`;

        const items = await fetchFeed(url);

        return items
          .filter((item) => {
            const published = new Date(
              item.isoDate || item.pubDate || 0
            ).getTime();

            if (!published || published < cutoff) return false;

            const title = stripHtml(item.title || "");
            const snippet = stripHtml(
              item.contentSnippet || item.content || item.summary || ""
            );

            const titleLower = title.toLocaleLowerCase();

            // Google News commonly appends the publisher name to the RSS
            // headline. Remove that suffix before checking country relevance
            // so publisher branding cannot make an unrelated story appear
            // country-specific.
            let relevanceTitle = title;

            const publisherSuffixes = [
              ` - ${sourceConfig.name}`,
              ` ${String.fromCharCode(0x2013)} ${sourceConfig.name}`,
              ` ${String.fromCharCode(0x2014)} ${sourceConfig.name}`,
              " - Reuters",
              ` ${String.fromCharCode(0x2013)} Reuters`,
              ` ${String.fromCharCode(0x2014)} Reuters`,
              " - AP News",
              ` ${String.fromCharCode(0x2013)} AP News`,
              ` ${String.fromCharCode(0x2014)} AP News`
            ]

            for (const suffix of publisherSuffixes) {
              if (relevanceTitle.endsWith(suffix)) {
                relevanceTitle = relevanceTitle.slice(0, -suffix.length);
                break;
              }
            }

            relevanceTitle = relevanceTitle.toLocaleLowerCase();

            // Require the country signal to appear relatively early in the
            // actual headline. This filters stories where the country is only
            // a secondary destination, market, or passing reference.
            const titleWindow = relevanceTitle.slice(
              0,
              Math.max(35, Math.ceil(relevanceTitle.length * 0.45))
            );

            const normalizeNewsText = (value) =>
              String(value || '')
                .normalize('NFD')
                .replace(/[\\u0300-\\u036f]/g, '')
                .toLocaleLowerCase()
                .replace(/[^a-z0-9]+/g, ' ')
                .trim();

            const normalizedRelevanceTitle = normalizeNewsText(relevanceTitle);
            const normalizedTitleWindow = normalizeNewsText(titleWindow);

            let titleRelevant = relevanceTerms.some((term) =>
              normalizedTitleWindow.includes(normalizeNewsText(term))
            );

            if (countryId === "us") {
              const usTitle = normalizedRelevanceTitle;

              titleRelevant =
                usTitle.includes("united states") ||
                usTitle.includes("u s") ||
                usTitle.includes("usa") ||
                usTitle.includes("american") ||
                usTitle.includes("americans") ||
                usTitle.includes("washington") ||
                usTitle.includes("white house") ||
                usTitle.includes("pentagon") ||
                usTitle.includes("congress") ||
                usTitle.includes("senate") ||
                usTitle.includes("house of representatives") ||
                usTitle.includes("federal reserve") ||
                usTitle.includes("supreme court") ||
                usTitle.includes("nasa");
            }

            if (countryId === "mx") {
              const mexicoTitle = normalizedRelevanceTitle
                .replaceAll("new mexico", " ");

              titleRelevant =
                mexicoTitle.includes("mexico") ||
                mexicoTitle.includes("mexican") ||
                mexicoTitle.includes("mexicans") ||
                mexicoTitle.includes("mexico city") ||
                mexicoTitle.includes("ciudad de mexico");
            }

            if (!titleRelevant) return false;

            // Remove obvious non-news feed noise while keeping general
            // national, economic, political, security, and international news.
            const noisyTitle =
              /fashion week|billie jean king cup|football|soccer|nba|nfl|mlb|nhl|tennis|cricket|rugby|celebrity|movie|film|album|concert|music|horoscope|crossword|recipe|reality tv/i.test(
                title
              );

            if (noisyTitle) return false;

            if (
              /Breaking News & Live Updates|Live Updates|Live Blog/i.test(title)
            ) {
              return false;
            }

            return titleRelevant;
          })
          .sort(
            (a, b) =>
              new Date(b.isoDate || b.pubDate || 0) -
              new Date(a.isoDate || a.pubDate || 0)
          )
          .slice(0, 20)
          .map((item) => ({
            ...item,
            sourceName: sourceConfig.name
          }));
      })
    );

    independentRaw = results.flat();

    // Final Israel-specific gate after all configured publishers are merged.
    // This protects against Google News returning unrelated AP/Reuters items
    // despite the source-specific search query.
    if (countryId === 'il') {
      const israelTerms = ['Israel', 'Israeli', 'Jerusalem', 'Tel Aviv', 'IDF'];

      const normalizeIsraelText = (value) =>
        String(value || '')
          .normalize('NFD')
          .replace(/[\\u0300-\\u036f]/g, '')
          .toLocaleLowerCase()
          .replace(/[^a-z0-9]+/g, ' ')
          .trim();

      independentRaw = independentRaw.filter((item) => {
        const title = stripHtml(item.title || '');
        const normalizedTitle = normalizeIsraelText(title);

        return israelTerms.some((term) => {
          const normalizedTerm = normalizeIsraelText(term);
          return (
            ` ${normalizedTitle} `.includes(` ${normalizedTerm} `) ||
            (normalizedTerm === 'id f' && ` ${normalizedTitle} `.includes(' idf '))
          );
        });
      });
    }
  } else {
    const query = encodeURIComponent(`${info.name} ${info.sources[0]}`);
    const newsUrl =
      `https://news.google.com/rss/search?q=${query}&hl=en-US&gl=US&ceid=US:en`;
    independentRaw = await fetchFeed(newsUrl);
  }

  const seenIndependent = new Set();

  const independent = sortNewestFirst(
    independentRaw
      .filter((item) => {
        const key = item.link || item.title || "";
        if (seenIndependent.has(key)) return false;
        seenIndependent.add(key);
        return true;
      })
      .map((item) =>
        toResultItem(
          item,
          countryId,
          "independent",
          item.sourceName || "Google News"
        )
      )
  );

  // Cyber agency items are added after the status check below, so a working cyber feed
  // never makes a broken government channel look healthy (or the other way round).
  let cyber = [];
  try { cyber = await fetchCyberAgencies(countryId); } catch (err) { console.error(`Cyber feeds failed for ${countryId}: ${err.message}`); }

  return {
    official: cyber.length ? sortNewestFirst([...official, ...cyber]) : official,
    independent,
    officialVerified: hasVerifiedOfficialSource(countryId),
    officialStatus: !hasVerifiedOfficialSource(countryId)
      ? "not-configured"
      : official.length > 0
        ? "ok"
        : officialFetchErrors.length > 0
          ? "unavailable"
          : "empty",
    officialErrors: officialFetchErrors,
  };
}











