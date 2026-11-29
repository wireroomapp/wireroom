const c = require("../data/cache.json"); const day = Date.now() - 86400000; let tot = 0;
for (const [id, e] of Object.entries(c.countries)) {
  const l = e.independent.filter((x) => Date.parse(x.publishedAt) > day);
  const own = l.filter((x) => !/news\.google/.test(x.url || "")); tot += own.length;
  const by = {}; for (const x of own) by[x.source] = (by[x.source] || 0) + 1;
  console.log("RES", id, "own24h=" + own.length, "google24h=" + (l.length - own.length), JSON.stringify(by), "| " + (own[0] ? own[0].headline.slice(0, 60) : ""));
}
console.log("RES TOTAL own24h=" + tot);
