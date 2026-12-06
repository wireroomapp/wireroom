// Share links with a preview card: wireroom.onrender.com/p/<post id>
//
// The static site sends /p/* here (a Render rewrite rule), so the link keeps the main domain.
// - /p/<id>             A tiny page with the post's title, caption and picture in its tags (what X,
//                       Discord, Bluesky, iMessage and others read to draw the link card). People are
//                       sent straight on to the post in the app.
// - /p/<id>/preview.png The picture: the post's map drawn on a dark world map, with its title.
//                       Drawn here from the saved drawing, so nothing is uploaded and older posts
//                       get a picture too.
// Posts are read with the public (publishable) key, so only what anyone can already read is shown;
// hidden posts and posts that don't exist get the plain Wire Room card.

import { readFileSync } from "node:fs";
import { geoMercator, geoPath } from "d3";
import { feature, mesh } from "topojson-client";
import { Resvg } from "@resvg/resvg-js";
import { annotationsToGeoJSON, annotationLonLats } from "../src/annotationSpace.js";
import { sanitizeShared, describeDrawing } from "../src/community/helpers.js";

export const POST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const W = 1200, H = 630;
const BAR = 150; // title strip at the bottom

const here = (p) => new URL(p, import.meta.url);
const FONT_FILES = [here("./fonts/Inter-Regular.otf").pathname, here("./fonts/Inter-Bold.otf").pathname];

let worldMemo = null;
function world() {
  if (!worldMemo) {
    const topo = JSON.parse(readFileSync(here("../node_modules/world-atlas/countries-50m.json"), "utf-8"));
    worldMemo = { land: feature(topo, topo.objects.countries), borders: mesh(topo, topo.objects.countries, (a, b) => a !== b) };
  }
  return worldMemo;
}

function communityConfig() {
  let cfg = {};
  try { cfg = JSON.parse(readFileSync(here("../config/community.json"), "utf-8")); } catch { /* not set up */ }
  return { url: process.env.SUPABASE_URL || cfg.url || "", key: process.env.SUPABASE_KEY || cfg.publishableKey || "" };
}

export const SITE = (process.env.FRONTEND_URL || "https://wireroom.onrender.com").replace(/\/+$/, "");

// ---------- reading a post ----------
const postMemo = new Map(); // id -> { at, post }
const POST_TTL_MS = 5 * 60 * 1000;

export async function fetchPost(id, { fetchImpl = fetch } = {}) {
  if (!POST_ID.test(id)) return null;
  const hit = postMemo.get(id);
  if (hit && Date.now() - hit.at < POST_TTL_MS) return hit.post;
  const { url, key } = communityConfig();
  if (!url || !key) return null;
  const select = "id,kind,title,body,annotations,hidden,created_at,edited_at,author:profiles(username)";
  const res = await fetchImpl(`${url}/rest/v1/posts?id=eq.${id}&select=${encodeURIComponent(select)}&limit=1`, {
    headers: { apikey: key, Accept: "application/json" },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`posts ${res.status}`);
  const rows = await res.json();
  const row = Array.isArray(rows) && rows[0] && !rows[0].hidden ? rows[0] : null;
  if (postMemo.size > 500) postMemo.clear();
  postMemo.set(id, { at: Date.now(), post: row });
  return row;
}

// ---------- the page link cards read ----------
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const oneLine = (s) => String(s || "").replace(/\s+/g, " ").trim();
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export function shareUrl(id) { return `${SITE}/p/${id}`; }

// Keep the platform tag (?ref=x, ?ref=discord...) on the way to the post, so the visit is still
// counted as coming from that platform. Only short plain tags are passed on.
export function withRef(url, ref) {
  const tag = typeof ref === "string" ? ref.trim().toLowerCase() : "";
  if (!/^[a-z0-9_-]{1,24}$/.test(tag)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}ref=${tag}`;
}
export function appUrl(id) { return `${SITE}/?post=${id}`; }

export function cardFor(post) {
  if (!post) {
    return { title: "Wire Room", description: "What governments say, next to what the news reports, on one live map.", image: `${SITE}/og-image-v2.jpg`, to: `${SITE}/?community=1` };
  }
  const user = post.author && post.author.username ? `@${post.author.username}` : "someone";
  const body = oneLine(post.body);
  let title, description, image;
  if (post.kind === "map") {
    title = clip(oneLine(post.title) || "A map", 110);
    description = clip(body || `A map by ${user} on Wire Room: ${describeDrawing(sanitizeShared(post.annotations))}.`, 200);
    const v = Date.parse(post.edited_at || post.created_at || "") || 0;
    image = `${SITE}/p/${post.id}/preview.png?v=${Math.floor(v / 1000)}`;
  } else {
    title = clip(oneLine(post.title) || clip(body, 90) || "A post on Wire Room", 110);
    description = clip(body || `A post by ${user} on Wire Room.`, 200);
    image = `${SITE}/og-image-v2.jpg`;
  }
  return { title, description, image, to: appUrl(post.id), url: shareUrl(post.id), by: user };
}

export function sharePageHtml(card) {
  const t = esc(card.title), d = esc(card.description), img = esc(card.image);
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t} · Wire Room</title>
<meta name="description" content="${d}">
<meta property="og:site_name" content="Wire Room">
<meta property="og:type" content="article">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
${card.url ? `<meta property="og:url" content="${esc(card.url)}">\n` : ""}<meta property="og:image" content="${img}">
<meta property="og:image:width" content="${W}">
<meta property="og:image:height" content="${H}">
<meta property="og:image:alt" content="${esc(`Map: ${card.title}`)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${t}">
<meta name="twitter:description" content="${d}">
<meta name="twitter:image" content="${img}">
<script>location.replace(${JSON.stringify(card.to).replace(/</g, "\\u003c")});</script>
</head>
<body style="margin:0;background:#0b1220;color:#e8eef6;font:16px system-ui,sans-serif;padding:24px">
<p>Opening <a style="color:#4da3ff" href="${esc(card.to)}">${t}</a> on Wire Room…</p>
</body></html>`;
}

// ---------- the picture ----------
const LAND = "#1c2a3d", WATER = "#0b1220", BORDER = "#3a4e68", TEXT = "#f0f4fa", MUTED = "#9fb0c6", LINE = "#d7dde8";

// Rough text width for Inter (good enough to wrap and to keep labels apart).
const textWidth = (s, size, bold) => s.length * size * (bold ? 0.6 : 0.55);

function wrapLines(text, size, maxW, maxLines, bold) {
  const words = oneLine(text).split(" ").filter(Boolean);
  const lines = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (textWidth(test, size, bold) <= maxW) cur = test;
    else { if (cur) lines.push(cur); cur = w; }
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && cur) lines.push(cur);
  const used = lines.join(" ").length;
  if (used < oneLine(text).length && lines.length) {
    let last = lines[lines.length - 1];
    while (last.length > 1 && textWidth(`${last}…`, size, bold) > maxW) last = last.slice(0, -1);
    lines[lines.length - 1] = `${last.trimEnd()}…`;
  }
  return lines;
}

function haloText(x, y, lines, size, { bold = false, color = TEXT, anchor = "start", lh = 1.22 } = {}) {
  const weight = bold ? 700 : 400;
  const spans = (fill, extra) => lines.map((l, i) => `<text x="${x.toFixed(1)}" y="${(y + i * size * lh).toFixed(1)}" font-family="Inter" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}"${extra}>${esc(l)}</text>`).join("");
  return spans("#07101a", ` stroke="#07101a" stroke-width="${Math.max(3, size / 4)}" stroke-linejoin="round"`) + spans(color, "");
}

function frameBounds(list) {
  // Frame the places (markers, lines, shapes, areas); notes are commentary and can sit anywhere.
  const places = list.filter((a) => a.type !== "text");
  const pts = (places.length ? places : list).flatMap(annotationLonLats).filter((p) => p && Number.isFinite(p[0]) && Number.isFinite(p[1]));
  if (!pts.length) return { type: "Sphere" };
  let w = Math.min(...pts.map((p) => p[0])), e = Math.max(...pts.map((p) => p[0]));
  let s = Math.min(...pts.map((p) => p[1])), n = Math.max(...pts.map((p) => p[1]));
  // Never zoom in past roughly a city: at least 3 degrees across (more for a single spot).
  const minSpan = pts.length === 1 ? 8 : 3;
  if (e - w < minSpan) { const c = (e + w) / 2; w = c - minSpan / 2; e = c + minSpan / 2; }
  if (n - s < minSpan * 0.55) { const c = (n + s) / 2; s = c - minSpan * 0.275; n = c + minSpan * 0.275; }
  s = Math.max(-80, s); n = Math.min(84, n);
  return { type: "MultiPoint", coordinates: [[w, s], [e, n], [w, n], [e, s]] };
}

export function previewSvg(post) {
  const list = sanitizeShared(post && post.annotations);
  const { land, borders } = world();
  // Leave room on the right for labels (they sit to the right of markers, as in the app).
  const projection = geoMercator().fitExtent([[70, 110], [W - 340, H - BAR - 40]], frameBounds(list));
  const path = geoPath(projection);
  const geo = annotationsToGeoJSON(list).features;
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`);
  out.push(`<rect width="${W}" height="${H}" fill="${WATER}"/>`);
  out.push(`<path d="${path(land) || ""}" fill="${LAND}"/>`);
  out.push(`<path d="${path(borders) || ""}" fill="none" stroke="${BORDER}" stroke-width="1.2"/>`);

  for (const f of geo) {
    const k = f.properties.kind;
    if (k === "area") out.push(`<path d="${path(f) || ""}" fill="${esc(f.properties.color)}" fill-opacity="0.14" stroke="${esc(f.properties.color)}" stroke-width="2.5"/>`);
    else if (k === "shape") out.push(`<path d="${path(f) || ""}" fill="#ffffff" fill-opacity="0.05" stroke="${LINE}" stroke-width="2.5"/>`);
    else if (k === "line") out.push(`<path d="${path(f) || ""}" fill="none" stroke="${LINE}" stroke-width="3" stroke-linecap="round"/>`);
  }

  // Markers first (dots), then labels and notes placed so they don't pile on top of each other.
  const placed = [{ x: 20, y: 16, w: 232, h: 68 }]; // the Wire Room mark, top left
  const free = (b) => b.x >= 0 && b.x + b.w <= W && b.y >= 0 && b.y + b.h <= H - BAR + 10 && !placed.some((o) => b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h);
  const points = geo.filter((f) => f.properties.kind === "marker" || f.properties.kind === "text")
    .map((f) => ({ f, xy: projection(f.geometry.coordinates) })).filter((p) => p.xy && Number.isFinite(p.xy[0]))
    .sort((a, b) => (a.f.properties.kind === b.f.properties.kind ? a.xy[0] - b.xy[0] : a.f.properties.kind === "marker" ? -1 : 1));
  for (const { f, xy } of points) {
    if (f.properties.kind !== "marker") continue;
    const [x, y] = xy;
    out.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11" fill="${esc(f.properties.color)}" stroke="#ffffff" stroke-width="3"/>`);
    placed.push({ x: x - 13, y: y - 13, w: 26, h: 26 });
  }
  for (const { f, xy } of points) {
    const [x, y] = xy;
    const marker = f.properties.kind === "marker";
    const size = marker ? 21 : 17;
    // Wide two-line label first; if it doesn't fit anywhere, a narrower three-line one.
    const shapes = marker ? [[340, 2], [230, 3]] : [[280, 2]];
    let done = false;
    for (const [maxW, maxLines] of shapes) {
      const lines = wrapLines(f.properties.label, size, maxW, maxLines, marker);
      if (!lines.length) break;
      const w = Math.max(...lines.map((l) => textWidth(l, size, marker))), h = lines.length * size * 1.22;
      const mid = y - h / 2 + size * 0.8;
      const tries = marker
        ? [[x + 18, mid], [x - 18 - w, mid], [x + 14, y - h - 6 + size * 0.8], [x + 14, y + 20 + size * 0.8], [x - 14 - w, y - h - 6 + size * 0.8], [x - 14 - w, y + 20 + size * 0.8]]
        : [[x, y + size * 0.4], [x, y - h]];
      for (const [tx, ty] of tries) {
        const box = { x: tx - 4, y: ty - size, w: w + 8, h: h + 6 };
        if (!free(box)) continue;
        placed.push(box);
        if (!marker) out.push(`<rect x="${(tx - 10).toFixed(1)}" y="${(ty - size - 6).toFixed(1)}" width="${(w + 20).toFixed(1)}" height="${(h + 14).toFixed(1)}" rx="8" fill="#0d1726" fill-opacity="0.88" stroke="#3a4e68"/>`);
        out.push(haloText(tx, ty, lines, size, { bold: marker }));
        done = true;
        break;
      }
      if (done) break;
    }
  }

  // Title strip.
  out.push(`<defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${WATER}" stop-opacity="0"/><stop offset="0.35" stop-color="${WATER}" stop-opacity="0.92"/><stop offset="1" stop-color="${WATER}" stop-opacity="1"/></linearGradient></defs>`);
  out.push(`<rect x="0" y="${H - BAR - 50}" width="${W}" height="${BAR + 50}" fill="url(#fade)"/>`);
  const title = wrapLines((post && post.title) || "A map on Wire Room", 40, W - 120, 2, true);
  const ty = title.length > 1 ? H - BAR + 38 : H - BAR + 62;
  out.push(haloText(48, ty, title, 40, { bold: true }));
  const user = post && post.author && post.author.username ? `Map by @${post.author.username}` : "Map";
  out.push(`<text x="48" y="${H - 26}" font-family="Inter" font-size="22" fill="${MUTED}">${esc(user)} · tap to open the map and its sources</text>`);
  // Wire Room mark, top left.
  out.push(`<rect x="28" y="24" width="212" height="52" rx="26" fill="#0d1726" fill-opacity="0.9" stroke="#3a4e68"/>`);
  out.push(`<circle cx="58" cy="50" r="13" fill="none" stroke="${TEXT}" stroke-width="2.5"/><ellipse cx="58" cy="50" rx="5.5" ry="13" fill="none" stroke="${TEXT}" stroke-width="2"/><line x1="45" y1="50" x2="71" y2="50" stroke="${TEXT}" stroke-width="2"/>`);
  out.push(`<text x="82" y="58" font-family="Inter" font-size="23" font-weight="700" fill="${TEXT}">Wire Room</text>`);
  out.push(`</svg>`);
  return out.join("");
}

const pngMemo = new Map(); // id + version -> png
export function previewPng(post) {
  const key = `${post.id}:${post.edited_at || post.created_at || ""}`;
  if (pngMemo.has(key)) return pngMemo.get(key);
  const png = new Resvg(previewSvg(post), {
    font: { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: "Inter" },
    fitTo: { mode: "original" },
  }).render().asPng();
  if (pngMemo.size > 200) pngMemo.clear();
  pngMemo.set(key, png);
  return png;
}
