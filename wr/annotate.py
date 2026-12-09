"""Build the Wire Room drawing from STORY_DIR/story.json ("map" section) and check it.

Usage: python3 annotate.py STORY_DIR
Writes STORY_DIR/out/:
  annotations.json   the drawing (Wire Room storage format, Natural Earth 1 map units)
  ann_compact.json   same, one line (for capture.py and the browser)
  inject.js          paste as-is into Claude in Chrome's javascript_tool on wireroom.onrender.com: backs up the
                     current drawing to localStorage 'wireroom-annotations-backup-<date>' and loads this one
  mailbox.json       {"title", "annotations"} for the GitHub 'drawings' branch fallback
Exits non-zero if a check fails (label > 120 chars, note > 500, unknown pin key, a note not starting
"Overview (not a location):" or a region prefix, duplicate pins, missing fields).
"""
import json, math, sys, uuid, pathlib

def NE(lon, lat):
    l = math.radians(lon); p = math.radians(lat); p2 = p * p; p4 = p2 * p2
    x = l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)))
    y = -p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)))
    return round(x, 6), round(y, 6)

HEX = {"red": "#ff4d4d", "orange": "#ff9f43", "blue": "#4da3ff", "green": "#2ecc71", "purple": "#a78bfa",
       "yellow": "#ffd60a", "white": "#f0f4fa", "grey": "#aab6c8", "teal": "#2dd4bf"}

def main(story_dir):
    d = pathlib.Path(story_dir); out = d / "out"; out.mkdir(exist_ok=True)
    S = json.load(open(d / "story.json")); M = S["map"]; places = S["places"]
    errors, warnings = [], []
    def where(p): return tuple(places[p]) if isinstance(p, str) else tuple(p)
    def pins(keys, ctx):
        res = []
        for k in keys:
            if k not in M["pins"]: errors.append(f"{ctx}: unknown pin '{k}'"); continue
            p = M["pins"][k]
            for f in ("url", "headline", "source", "date"):
                if not p.get(f): errors.append(f"pin {k}: missing {f}")
            res.append({"id": ("link:" + p["url"])[:120], "headline": p["headline"], "url": p["url"], "source": p["source"],
                        "sourceType": p.get("sourceType", "independent"), "date": p["date"], "publishedAt": "", "countryId": ""})
        if len({r["id"] for r in res}) != len(res): errors.append(f"{ctx}: the same pin twice")
        return res
    items = []
    for m in M["markers"]:
        lab = m["label"]
        if len(lab) > 120: errors.append(f"marker label > 120 chars: {lab}")
        elif len(lab) > 60: warnings.append(f"marker label {len(lab)} chars (aim for <= 60 so it fits on a phone): {lab}")
        x, y = NE(*where(m["place"]))
        items.append({"id": str(uuid.uuid4()), "type": "marker", "x": x, "y": y, "label": lab,
                      "color": HEX.get(m.get("color", "red"), m.get("color")), "pins": pins(m.get("pins", []), lab[:30])})
    for c in M.get("circles", []):
        x, y = NE(*where(c["center"]))
        items.append({"id": str(uuid.uuid4()), "type": "circle", "x": x, "y": y, "radiusKm": c["radius_km"], "unit": "km",
                      "label": c.get("label", ""), "color": HEX.get(c.get("color", "orange"), c.get("color")), "pins": pins(c.get("pins", []), "circle")})
    for ln in M.get("lines", []):
        x1, y1 = NE(*where(ln["from"])); x2, y2 = NE(*where(ln["to"]))
        items.append({"id": str(uuid.uuid4()), "type": "line", "x1": x1, "y1": y1, "x2": x2, "y2": y2, "label": ln.get("label", ""),
                      "color": HEX.get(ln.get("color", "red"), ln.get("color")), "pins": pins(ln.get("pins", []), "line")})
    for n in M.get("notes", []):
        txt = n["text"]
        if len(txt) > 500: errors.append(f"note > 500 chars ({len(txt)})")
        if not (txt.startswith("Overview (not a location):") or txt.split(":")[0].endswith("-wide")):
            errors.append("a note must start 'Overview (not a location):' (or '<Country>-wide:')")
        x, y = NE(*where(n["at"]))
        items.append({"id": str(uuid.uuid4()), "type": "text", "x": x, "y": y, "text": txt, "pins": pins(n.get("pins", []), "note")})
    used = {k for m in M["markers"] for k in m.get("pins", [])} | {k for n in M.get("notes", []) for k in n.get("pins", [])}
    for k in set(M["pins"]) - used: warnings.append(f"pin '{k}' is defined but not used")
    json.dump(items, open(out / "annotations.json", "w"), indent=1, ensure_ascii=False)
    compact = json.dumps(items, ensure_ascii=False, separators=(",", ":"))
    open(out / "ann_compact.json", "w").write(compact)
    json.dump({"title": S["post"]["title"], "annotations": items}, open(out / "mailbox.json", "w"), indent=1, ensure_ascii=False)
    open(out / "inject.js", "w").write(
        "const cur = localStorage.getItem('wireroom-annotations-v2');\n"
        f"localStorage.setItem('wireroom-annotations-backup-{S['date']}', cur || '[]');\n"
        f"const ann = {compact};\n"
        "localStorage.setItem('wireroom-annotations-v2', JSON.stringify(ann));\n"
        "[cur ? JSON.parse(cur).length : 0, JSON.parse(localStorage.getItem('wireroom-annotations-v2')).length]\n")
    n_pins = sum(len(i.get("pins", [])) for i in items)
    print(f"{len(items)} items ({sum(i['type'] == 'marker' for i in items)} markers), {n_pins} pins")
    for w in warnings: print("WARN:", w)
    for e in errors: print("ERROR:", e)
    if errors: sys.exit(1)

if __name__ == "__main__":
    main(sys.argv[1])
