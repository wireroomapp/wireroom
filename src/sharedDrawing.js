import { LIMITS, sanitizeShared } from "./community/helpers.js";

// Drawings delivered by link: wireroom.onrender.com/?drawing=fake-call-dec6
//
// The drawing is a file in the "drawings" branch of the GitHub repo (a mailbox: data only).
// Render deploys from main, so adding a drawing never rebuilds the site. The file is
//   { "title": "...", "annotations": [ ...same items the map saves... ] }
// It opens read-only on the map, like someone's map post: "Copy to my map" puts it in your own
// drawing (to post to Community; that post's link is the one to share), and Close brings your
// drawing back. Nothing is replaced or saved unless you choose to copy it.

export const DRAWING_PARAM = "drawing";
const NAME = /^[a-z0-9][a-z0-9-]{0,79}$/;

// The drawing a link asks for, or null. Only plain names are allowed, so a link can never
// point the app at another site or another folder.
export function drawingNameFromSearch(search) {
  try {
    const name = (new URLSearchParams(search || "").get(DRAWING_PARAM) || "").trim().toLowerCase();
    return NAME.test(name) ? name : null;
  } catch {
    return null;
  }
}

export const MAILBOX = "https://raw.githubusercontent.com/wireroomapp/wireroom/drawings/";

export function drawingUrl(name) {
  return `${MAILBOX}${name}.json`;
}

// Check a drawing file and clean it the same way a Community map is cleaned (a file could be
// written by hand). Throws if there's nothing usable in it.
export function parseDrawingFile(data, name = "") {
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("not a drawing");
  const annotations = sanitizeShared(data.annotations);
  if (!annotations.length) throw new Error("empty drawing");
  const title = (typeof data.title === "string" ? data.title.trim() : "").slice(0, LIMITS.title) || name || "Shared map";
  const by = typeof data.by === "string" && /^[A-Za-z0-9_]{1,30}$/.test(data.by) ? data.by : null;
  return { title, by, annotations };
}

// The address without ?drawing=..., so closing the map (or a refresh) shows your own drawing.
export function searchWithoutDrawing(search) {
  try {
    const params = new URLSearchParams(search || "");
    params.delete(DRAWING_PARAM);
    const qs = params.toString();
    return qs ? `?${qs}` : "";
  } catch {
    return "";
  }
}
