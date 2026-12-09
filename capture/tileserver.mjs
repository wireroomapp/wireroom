// Local stand-in for tiles.openfreemap.org, built from Natural Earth data, so the real Wire Room
// app can render in this workspace (the real tile servers are blocked here).
// Serves the OpenMapTiles layer names the Wire Room style uses: water, boundary, place, water_name.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import geojsonvt from "geojson-vt";
import vtpbf from "vt-pbf";

const DIR = path.dirname(new URL(import.meta.url).pathname);
const read = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf-8"));

const fc = (features) => ({ type: "FeatureCollection", features });

// water polygons
const water = fc([...read("ne_50m_ocean.geojson").features, ...read("ne_50m_lakes.geojson").features]
  .map((f) => ({ type: "Feature", geometry: f.geometry, properties: { class: "ocean" } })));

// country borders
const boundary = fc(read("ne_50m_admin_0_boundary_lines_land.geojson").features.map((f) => {
  const cla = String(f.properties.FEATURECLA || f.properties.featurecla || "");
  const disputed = /disputed|control|indefinite/i.test(cla) ? 1 : 0;
  return { type: "Feature", geometry: f.geometry, properties: { admin_level: 2, maritime: 0, disputed } };
}));

// country and city labels
const countries = read("ne_50m_admin_0_countries.geojson").features
  .filter((f) => f.properties.LABEL_X != null)
  .map((f) => ({
    type: "Feature",
    geometry: { type: "Point", coordinates: [f.properties.LABEL_X, f.properties.LABEL_Y] },
    properties: { class: "country", "name:en": f.properties.NAME_EN || f.properties.NAME, name: f.properties.NAME, rank: f.properties.LABELRANK },
  }));
const cities = read("ne_10m_populated_places_simple.geojson").features
  .filter((f) => (f.properties.scalerank ?? 10) <= 4)
  .map((f) => ({
    type: "Feature",
    geometry: f.geometry,
    properties: { class: "city", "name:en": f.properties.name_en || f.properties.name, name: f.properties.name, rank: f.properties.scalerank },
  }));
const place = fc([...countries, ...cities]);

// sea labels: one point per named marine polygon (center of its largest ring's bounding box)
const water_name = fc(read("ne_10m_geography_marine_polys.geojson").features
  .filter((f) => (f.properties.scalerank ?? 9) <= 3 && f.properties.name)
  .map((f) => {
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    let best = null, bestA = -1;
    for (const p of polys) {
      const xs = p[0].map((c) => c[0]), ys = p[0].map((c) => c[1]);
      const a = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
      if (a > bestA) { bestA = a; best = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2]; }
    }
    return { type: "Feature", geometry: { type: "Point", coordinates: best }, properties: { class: "sea", "name:en": f.properties.name, name: f.properties.name } };
  }));

const opts = { maxZoom: 8, indexMaxZoom: 4, tolerance: 2, extent: 4096, buffer: 64 };
const layers = {
  water: new geojsonvt(water, opts),
  boundary: new geojsonvt(boundary, opts),
  place: new geojsonvt(place, { ...opts, tolerance: 0 }),
  water_name: new geojsonvt(water_name, { ...opts, tolerance: 0 }),
};

const tilejson = (host) => ({
  tilejson: "3.0.0",
  tiles: [`https://${host}/planet/{z}/{x}/{y}.pbf`],
  minzoom: 0,
  maxzoom: 8,
  vector_layers: Object.keys(layers).map((id) => ({ id, fields: {} })),
});

http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const send = (code, type, body) => { res.writeHead(code, { "content-type": type, "access-control-allow-origin": "*" }); res.end(body); };
  if (u.pathname === "/planet") return send(200, "application/json", JSON.stringify(tilejson("tiles.openfreemap.org")));
  let m = u.pathname.match(/^\/planet\/(\d+)\/(\d+)\/(\d+)\.pbf$/);
  if (m) {
    const [z, x, y] = m.slice(1).map(Number);
    const out = {};
    for (const [name, idx] of Object.entries(layers)) {
      const t = idx.getTile(z, x, y);
      if (t && t.features.length) out[name] = t;
    }
    if (!Object.keys(out).length) return send(204, "application/x-protobuf", "");
    return send(200, "application/x-protobuf", Buffer.from(vtpbf.fromGeojsonVt(out, { version: 2 })));
  }
  m = u.pathname.match(/^\/fonts\/([^/]+)\/(\d+-\d+)\.pbf$/);
  if (m) {
    const stack = decodeURIComponent(m[1]).split(",")[0].trim();
    const f = path.join(DIR, "fonts", stack, `${m[2]}.pbf`);
    if (fs.existsSync(f)) return send(200, "application/x-protobuf", fs.readFileSync(f));
    return send(404, "text/plain", "no font");
  }
  send(404, "text/plain", "not found");
}).listen(8788, () => console.log("tiles on 8788"));
