import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { drawingNameFromSearch, drawingUrl, parseDrawingFile, searchWithoutDrawing } from "../src/sharedDrawing.js";

test("drawing links accept plain names only", () => {
  assert.equal(drawingNameFromSearch("?drawing=fake-call-dec6"), "fake-call-dec6");
  assert.equal(drawingNameFromSearch("?ref=x&drawing=Riyadh-Dec6"), "riyadh-dec6");
  assert.equal(drawingNameFromSearch("?drawing=../secrets"), null);
  assert.equal(drawingNameFromSearch("?drawing=https://evil.example/x"), null);
  assert.equal(drawingNameFromSearch("?drawing=a/b"), null);
  assert.equal(drawingNameFromSearch("?drawing=-starts-with-dash"), null);
  assert.equal(drawingNameFromSearch("?drawing=" + "a".repeat(81)), null);
  assert.equal(drawingNameFromSearch("?drawing="), null);
  assert.equal(drawingNameFromSearch(""), null);
  assert.equal(drawingUrl("riyadh-dec6"), "/drawings/riyadh-dec6.json");
});

test("the drawing parameter is removed and the rest is kept", () => {
  assert.equal(searchWithoutDrawing("?drawing=x&ref=tiktok"), "?ref=tiktok");
  assert.equal(searchWithoutDrawing("?drawing=x"), "");
  assert.equal(searchWithoutDrawing("?country=ua&mode=both"), "?country=ua&mode=both");
});

test("a drawing file is cleaned like a Community map", () => {
  const d = parseDrawingFile({
    title: "  Test map  ",
    by: "Wire Room!",
    annotations: [
      { type: "marker", x: 0.1, y: -0.5, label: "A", color: "#ff4d4d", pins: [{ id: "p", headline: "H", url: "javascript:alert(1)", source: "S" }] },
      { type: "nonsense", x: 1, y: 1 },
      { type: "text", x: 0.2, y: -0.6, text: "Note" },
    ],
  }, "test");
  assert.equal(d.title, "Test map");
  assert.equal(d.by, null); // not a valid username, so it isn't shown
  assert.equal(d.annotations.length, 2);
  assert.ok(d.annotations[0].pins.every((p) => !p.url || /^https?:/.test(p.url)));
});

test("files with nothing usable are refused", () => {
  assert.throws(() => parseDrawingFile(null));
  assert.throws(() => parseDrawingFile([]));
  assert.throws(() => parseDrawingFile({ title: "x", annotations: [] }));
  assert.throws(() => parseDrawingFile({ title: "x", annotations: [{ type: "nonsense" }] }));
  assert.equal(parseDrawingFile({ annotations: [{ type: "marker", x: 0, y: 0, label: "A" }] }, "name").title, "name");
});

test("every drawing in public/drawings opens", () => {
  const dir = new URL("../public/drawings/", import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".json"))) {
    const name = f.replace(/\.json$/, "");
    assert.equal(drawingNameFromSearch(`?drawing=${name}`), name, `${f}: file name must be a valid link name`);
    const raw = JSON.parse(readFileSync(new URL(f, dir), "utf-8"));
    const d = parseDrawingFile(raw, name);
    assert.equal(d.annotations.length, raw.annotations.length, `${f}: every item should survive cleaning`);
  }
});
