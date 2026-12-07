// Privacy-friendly visit counts with GoatCounter (no cookies), plus a few named events so the
// dashboard answers the questions that matter for growth:
//   - Where did visitors come from? Links tagged ?ref=tiktok (or youtube, x, bluesky, instagram,
//     discord, email) show up under that name in GoatCounter's Campaigns and Referrers. The app
//     keeps unrelated query parameters when it updates the address bar, so the tag survives.
//   - Do they come back? "visit/returning" is counted at most once a day per browser that has been
//     here on an earlier day; "visit/first" once for a browser that never has. The browser
//     remembers only the date of its last visit (localStorage), and nothing is sent but the
//     event name.
//   - What do they do? "open/country/<id>", "open/war", "open/global", "open/community",
//     "open/briefs", "mode/<mode>", "share".
// Set VITE_GOATCOUNTER to the GoatCounter site code (e.g. "wireroom" for wireroom.goatcounter.com).
// Without it nothing loads and every call here does nothing.

const SITE = (import.meta.env && import.meta.env.VITE_GOATCOUNTER) || "";
const LAST_VISIT_KEY = "wireroom-last-visit";
const pending = [];

function goat() {
  return typeof window !== "undefined" && window.goatcounter && typeof window.goatcounter.count === "function" ? window.goatcounter : null;
}

function send(name) {
  const gc = goat();
  if (!gc) { if (pending.length < 50) pending.push(name); return; }
  try { gc.count({ path: name, title: name, event: true }); } catch { /* never break the app for a count */ }
}

// Loads GoatCounter's script once; it counts the page view itself, then queued events go out.
export function startAnalytics(site = SITE) {
  if (!site || typeof document === "undefined") return false;
  const el = document.createElement("script");
  el.async = true;
  el.src = "https://gc.zgo.at/count.js";
  el.dataset.goatcounter = `https://${site}.goatcounter.com/count`;
  el.onload = () => { while (pending.length) send(pending.shift()); };
  document.head.appendChild(el);
  const visit = visitEvent(safeStorage(), new Date());
  if (visit) send(visit);
  return true;
}

// Counts a named event. Names are short, lowercase and carry no personal data.
export function track(name) {
  if (!SITE) return;
  const clean = eventName(name);
  if (clean) send(clean);
}

export function eventName(name) {
  const s = String(name || "").toLowerCase().replace(/[^a-z0-9/_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  return s || null;
}

// "visit/first", "visit/returning", or null (already counted today), and remembers today's date.
export function visitEvent(storage, now = new Date()) {
  const today = localDay(now);
  let last;
  try { last = storage ? storage.getItem(LAST_VISIT_KEY) : null; } catch { last = null; }
  try { if (storage) storage.setItem(LAST_VISIT_KEY, today); } catch { /* private mode: count as first */ }
  if (!last) return "visit/first";
  if (last === today) return null;
  return "visit/returning";
}

function localDay(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function safeStorage() {
  try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; }
}
