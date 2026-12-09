"""Wire Room daily video renderer (1080x1920, 30 fps), driven by STORY_DIR/story.json.

Usage:
  python3 render.py STORY_DIR stills [scene names...]   # key frames -> STORY_DIR/out/still_*.jpg + contact.jpg
  python3 render.py STORY_DIR render                    # all scenes -> STORY_DIR/out/silent.mp4
  python3 render.py STORY_DIR durations                 # print scene lengths, comma-separated (for soundtrack.py)

Needs: STORY_DIR/end_map.png and end_tap.png (phone captures of the real app, from capture/capture.py),
       Natural Earth data in $WR_DATA (default ~/wr-data): ne_10m_admin_0_countries.geojson,
       ne_10m_urban_areas.geojson, ne_10m_roads.geojson, ne_10m_admin_1_states_provinces.geojson (optional layer).
See examples/*/story.json for the schema (documented in RUNBOOK.md).
"""
import json, math, sys, subprocess, os, pathlib
from PIL import Image, ImageDraw, ImageFont

W, H, FPS = 1080, 1920, 30
MAP_Y, MAP_H = 240, 760
TEXT_Y = 1035
MAXW = 840
FONT_DIR = "/usr/share/fonts/opentype/inter/"
DATA = pathlib.Path(os.environ.get("WR_DATA", str(pathlib.Path.home() / "wr-data")))
def F(name, size): return ImageFont.truetype(FONT_DIR + name, size)

BG = (9, 14, 24); WATER = (7, 14, 26); LAND = (40, 53, 74); BORDER = (92, 114, 146); ADM1 = (62, 78, 104)
URBAN = (66, 82, 108); ROAD = (98, 118, 148)
WHITE = (240, 244, 250); MUTED = (150, 168, 190); BLUE = (77, 163, 255); ORANGE = (255, 159, 67); RED = (255, 77, 77)
COLORS = {"red": RED, "orange": ORANGE, "blue": BLUE, "white": WHITE, "grey": (170, 182, 200), "green": (46, 204, 113),
          "purple": (167, 139, 250), "yellow": (255, 214, 10), "teal": (45, 212, 191)}
def C(name): return COLORS[name] if isinstance(name, str) else tuple(name)

STORY_DIR = pathlib.Path(sys.argv[1]).resolve()
OUT = STORY_DIR / "out"; OUT.mkdir(exist_ok=True)
S = json.load(open(STORY_DIR / "story.json")); V = S["video"]
P = {k: tuple(v) for k, v in S["places"].items()}
def place(p): return P[p] if isinstance(p, str) else tuple(p)

def merc(lat): return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))

_geo = {}
def geo(name):
    if name not in _geo:
        fn = DATA / name
        _geo[name] = json.load(open(fn))["features"] if fn.exists() else []
    return _geo[name]

class Base:
    def __init__(self, name, cfg):
        lon0, lon1, lat0, lat1 = cfg["bounds"]
        self.lon0, self.lon1, self.lat0, self.lat1, self.scale = lon0, lon1, lat0, lat1, cfg["scale"]
        self.my0 = merc(lat1)
        self.w = int((lon1 - lon0) * self.scale)
        self.h = int((self.my0 - merc(lat0)) * self.scale * 180 / math.pi)
        fn = OUT / f"base_{name}.png"
        if fn.exists(): self.img = Image.open(fn).convert("RGB")
        else: self.img = self.build(cfg); self.img.save(fn)

    def xy(self, lon, lat):
        return ((lon - self.lon0) * self.scale, (self.my0 - merc(lat)) * self.scale * 180 / math.pi)

    def covers(self, box_lonlat):
        w, s, e, n = box_lonlat
        return w >= self.lon0 and e <= self.lon1 and s >= self.lat0 and n <= self.lat1

    def polys(self, feats):
        out = []
        for f in feats:
            g = f["geometry"]
            if not g or g["type"] not in ("Polygon", "MultiPolygon"): continue
            parts = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
            for poly in parts:
                ext = poly[0]; xs = [p[0] for p in ext]; ys = [p[1] for p in ext]
                if max(xs) < self.lon0 - 2 or min(xs) > self.lon1 + 2 or max(ys) < self.lat0 - 2 or min(ys) > self.lat1 + 2: continue
                out.append([self.xy(x, y) for x, y in ext])
        return out

    def lines(self, feats):
        out = []
        for f in feats:
            g = f["geometry"]
            if not g: continue
            if g["type"] in ("Polygon", "MultiPolygon"):
                parts = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
                ls = [r for poly in parts for r in poly]
            elif g["type"] == "LineString": ls = [g["coordinates"]]
            elif g["type"] == "MultiLineString": ls = g["coordinates"]
            else: continue
            for ln in ls:
                xs = [p[0] for p in ln]; ys = [p[1] for p in ln]
                if max(xs) < self.lon0 - 1 or min(xs) > self.lon1 + 1 or max(ys) < self.lat0 - 1 or min(ys) > self.lat1 + 1: continue
                out.append([self.xy(x, y) for x, y in ln])
        return out

    def build(self, cfg):
        img = Image.new("RGB", (self.w, self.h), WATER); dr = ImageDraw.Draw(img)
        countries = self.polys(geo("ne_10m_admin_0_countries.geojson"))
        for p in countries: dr.polygon(p, fill=LAND)
        if cfg.get("urban", True):
            for p in self.polys(geo("ne_10m_urban_areas.geojson")): dr.polygon(p, fill=URBAN)
        if cfg.get("admin1"):
            for ln in self.lines(geo("ne_10m_admin_1_states_provinces.geojson")):
                if len(ln) > 1: dr.line(ln, fill=ADM1, width=2)
        rw = cfg.get("roads", 0)
        if rw:
            for ln in self.lines(geo("ne_10m_roads.geojson")):
                if len(ln) > 1: dr.line(ln, fill=ROAD, width=rw)
        for p in countries: dr.line(p + [p[0]], fill=BORDER, width=3)
        return img

BASES = {name: Base(name, cfg) for name, cfg in V["bases"].items()}
LABELS = {name: [tuple(l) for l in cfg.get("labels", [])] for name, cfg in V["bases"].items()}

def view_box(base, clon, clat, width_deg):
    cx, cy = base.xy(clon, clat); wpx = width_deg * base.scale; hpx = wpx * MAP_H / W
    return (cx - wpx / 2, cy - hpx / 2, cx + wpx / 2, cy + hpx / 2)

def view_lonlat(view):
    clon, clat, wd = view; hd_merc = wd * MAP_H / W * math.pi / 180
    m = merc(clat)
    lat = lambda y: math.degrees(2 * math.atan(math.exp(y)) - math.pi / 2)
    return (clon - wd / 2, lat(m - hd_merc / 2), clon + wd / 2, lat(m + hd_merc / 2))

def map_panel(base, view):
    box = view_box(base, *view)
    return base.img.transform((W, MAP_H), Image.EXTENT, box, Image.BICUBIC), box

def to_panel(base, lon, lat, box):
    bx, by = base.xy(lon, lat); x0, y0, x1, y1 = box
    return ((bx - x0) / (x1 - x0) * W, (by - y0) / (y1 - y0) * MAP_H)

def ease(t): return 0.5 - 0.5 * math.cos(math.pi * max(0, min(1, t)))
def lerp(a, b, t): return a + (b - a) * t
def lerp_view(v0, v1, t): return (lerp(v0[0], v1[0], t), lerp(v0[1], v1[1], t), math.exp(lerp(math.log(v0[2]), math.log(v1[2]), t)))
def fade(t, start, dur=0.35): return max(0.0, min(1.0, (t - start) / dur))

def wrap(draw, text, font, maxw):
    lines = []
    for para in text.split("\n"):
        cur = ""
        for w in para.split():
            test = (cur + " " + w).strip()
            if draw.textlength(test, font=font) <= maxw: cur = test
            else: lines.append(cur); cur = w
        lines.append(cur)
    return lines

def text_block(layer, x, y, text, font, color, alpha, maxw=MAXW, spacing=1.16):
    d = ImageDraw.Draw(layer)
    for i, ln in enumerate(wrap(d, text, font, maxw)):
        d.text((x, y + i * font.size * spacing), ln, font=font, fill=color + (int(255 * alpha),))

def labels(panel, base_name, box, alpha=1.0):
    base = BASES[base_name]; d = ImageDraw.Draw(panel, "RGBA")
    for name, lon, lat, size, kind in LABELS[base_name]:
        x, y = to_panel(base, lon, lat, box)
        if kind == "country":
            f = F("Inter-SemiBold.otf", size); s = " ".join(name); col = (95, 114, 140, int(255 * alpha))
        else:
            f = F("Inter-Italic.otf", size); s = name; col = (84, 124, 170, int(255 * alpha))
        for i, ln in enumerate(s.split("\n")):
            tw = d.textlength(ln, font=f); d.text((x - tw / 2, y + i * size * 1.2), ln, font=f, fill=col)

def marker(panel, base, box, lon, lat, color, label, t_on, t, side="right", pulse=True, hollow=False, dy=0, dim=1.0):
    a = fade(t, t_on, 0.3) * dim
    if a <= 0: return
    d = ImageDraw.Draw(panel, "RGBA"); x, y = to_panel(base, lon, lat, box)
    if pulse:
        ph = ((t - t_on) % 1.4) / 1.4; r = 18 + 46 * ph
        d.ellipse((x - r, y - r, x + r, y + r), outline=color + (int(200 * (1 - ph) * a),), width=5)
    if hollow: d.ellipse((x - 17, y - 17, x + 17, y + 17), outline=color + (int(255 * a),), width=6)
    else: d.ellipse((x - 17, y - 17, x + 17, y + 17), fill=color + (int(255 * a),), outline=(255, 255, 255, int(255 * a)), width=4)
    if label:
        f = F("Inter-Bold.otf", 34); lines = label.split("\n")
        tw = max(d.textlength(l, font=f) for l in lines); bh = 46 * len(lines) + 18
        bx = x - tw - 64 if side == "left" else x + 34; by = y - bh / 2 + dy
        bx = max(12, min(W - tw - 44, bx))
        d.rounded_rectangle((bx, by, bx + tw + 32, by + bh), radius=12, fill=(8, 12, 20, int(225 * a)), outline=color + (int(255 * a),), width=3)
        for i, l in enumerate(lines): d.text((bx + 16, by + 10 + i * 46), l, font=f, fill=WHITE + (int(255 * a),))

def ring(panel, base, box, center, km, color, t, t_on, label=None, dur=0.8, label_at=270, width=5):
    a = fade(t, t_on, 0.2)
    if a <= 0: return
    prog = ease((t - t_on) / dur); lon0, lat0 = center; d = ImageDraw.Draw(panel, "RGBA"); pts = []; n = 180
    for k in range(int(n * prog) + 1):
        b = math.radians(360 * k / n)
        lat = lat0 + km / 110.6 * math.cos(b); lon = lon0 + km / (111.32 * math.cos(math.radians(lat0))) * math.sin(b)
        pts.append(to_panel(base, lon, lat, box))
    if len(pts) > 1: d.line(pts, fill=color + (int(235 * a),), width=width, joint="curve")
    if label and prog > 0.9:
        b = math.radians(label_at)
        lat = lat0 + km / 110.6 * math.cos(b); lon = lon0 + km / (111.32 * math.cos(math.radians(lat0))) * math.sin(b)
        x, y = to_panel(base, lon, lat, box)
        f = F("Inter-ExtraBold.otf", 34); tw = d.textlength(label, font=f); la = fade(t, t_on + dur * 0.9, 0.3)
        d.rounded_rectangle((x - tw / 2 - 14, y - 26, x + tw / 2 + 14, y + 26), radius=26, fill=(8, 12, 20, int(230 * la)), outline=color + (int(255 * la),), width=3)
        d.text((x - tw / 2, y - 21), label, font=f, fill=color + (int(255 * la),))

def dashed(panel, base, box, p0, p1, t, t_on, dur=1.2, label=None, color=RED):
    a = fade(t, t_on, 0.2)
    if a <= 0: return
    d = ImageDraw.Draw(panel, "RGBA")
    x0, y0 = to_panel(base, *p0, box); x1, y1 = to_panel(base, *p1, box)
    prog = ease((t - t_on) / dur); xe, ye = lerp(x0, x1, prog), lerp(y0, y1, prog)
    L = math.hypot(xe - x0, ye - y0); n = int(L // 26)
    for k in range(n):
        s = k * 26 / max(L, 1); e = min(1, (k * 26 + 15) / max(L, 1))
        d.line((lerp(x0, xe, s), lerp(y0, ye, s), lerp(x0, xe, e), lerp(y0, ye, e)), fill=color + (int(230 * a),), width=6)
    if label and prog > 0.95:
        f = F("Inter-SemiBold.otf", 32); mx, my = (x0 + x1) / 2, (y0 + y1) / 2
        d.text((mx + 26, my - 18), label, font=f, fill=(255, 190, 190, int(255 * fade(t, t_on + dur, 0.3))))

def brand(frame):
    d = ImageDraw.Draw(frame, "RGBA"); cx, cy, r = 84, 190, 24
    d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=WHITE, width=4)
    d.ellipse((cx - r * 0.45, cy - r, cx + r * 0.45, cy + r), outline=WHITE, width=3)
    d.line((cx - r, cy, cx + r, cy), fill=WHITE, width=3)
    d.text((124, 170), "Wire Room", font=F("Inter-Bold.otf", 38), fill=WHITE)
    f = F("Inter-SemiBold.otf", 28); s = V["date"]; x1 = W - 150
    d.rounded_rectangle((x1 - d.textlength(s, font=f) - 32, 168, x1, 214), radius=23, outline=BORDER, width=3)
    d.text((x1 - d.textlength(s, font=f) - 16, 174), s, font=f, fill=MUTED)

def compose(map_img, dim=0.0):
    frame = Image.new("RGB", (W, H), BG)
    if dim > 0: map_img = Image.blend(map_img, Image.new("RGB", map_img.size, BG), dim)
    frame.paste(map_img, (0, MAP_Y))
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0)); od = ImageDraw.Draw(ov)
    for i in range(60):
        a = int(255 * (1 - i / 60))
        od.line((0, MAP_Y + i, W, MAP_Y + i), fill=BG + (a,)); od.line((0, MAP_Y + MAP_H - 1 - i, W, MAP_Y + MAP_H - 1 - i), fill=BG + (a,))
    frame.paste(ov, (0, 0), ov); return frame

def fit_size(text, font, sizes, max_lines):
    meas = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    for s in sizes:
        if len(wrap(meas, text, F(font, s), MAXW)) <= max_lines: return s
    return sizes[-1]

def overlay_text(frame, items, t):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0)); cursor = TEXT_Y
    for it in items:
        if "gap" in it: it = dict(it, y=cursor + it["gap"])
        a = fade(t, it.get("at", 0), 0.35)
        if it.get("kind") == "chip":
            cursor = it["y"] + it["size"] + 26
            if a > 0:
                d = ImageDraw.Draw(layer); f = F("Inter-Bold.otf", it["size"]); tw = d.textlength(it["text"], font=f)
                d.rounded_rectangle((it["x"], it["y"], it["x"] + tw + 36, it["y"] + it["size"] + 26), radius=10, fill=it["color"] + (int(255 * a),))
                d.text((it["x"] + 18, it["y"] + 10), it["text"], font=f, fill=(8, 12, 20, int(255 * a)))
            continue
        f_ = F(it["font"], it["size"]); meas = ImageDraw.Draw(layer)
        cursor = it["y"] + len(wrap(meas, it["text"], f_, it.get("maxw", MAXW))) * f_.size * 1.16
        if a > 0: text_block(layer, it["x"], it["y"], it["text"], f_, it["color"], a, it.get("maxw", MAXW))
    frame.paste(layer, (0, 0), layer); return frame

def draw_marks(m, base, box, t, show, t_on=0.3, dim=1.0, labels_on=True):
    for s in show:
        lon, lat = place(s["place"])
        marker(m, base, box, lon, lat, C(s.get("color", "red")), s.get("label") if labels_on else None, s.get("at", t_on), t,
               side=s.get("side", "right"), pulse=s.get("pulse", True), hollow=s.get("hollow", False), dy=s.get("dy", 0), dim=dim)

def draw_extras(m, base, box, t, spec, default_on=0.3):
    for ln in spec.get("lines", []):
        dashed(m, base, box, place(ln["from"]), place(ln["to"]), t, ln.get("at", default_on), ln.get("dur", 1.2), ln.get("label"), C(ln.get("color", "red")))
    for r in spec.get("rings", []):
        ring(m, base, box, place(r["center"]), r["km"], C(r.get("color", "orange")), t, r.get("at", default_on), r.get("label"), label_at=r.get("label_at", 270))

# ---------------------------------------------------------------- hook
HK = V["hook"]
def s_hook(t):
    b0, v0 = HK["from"]; b1, v1 = HK.get("to", HK["from"])
    v = lerp_view(v0, v1, ease((t - HK.get("move_at", 1.2)) / HK.get("move_dur", 2.4)))
    bname = b1 if BASES[b1].covers(view_lonlat(v)) else b0
    base = BASES[bname]; m, box = map_panel(base, v); labels(m, bname, box, alpha=0.8)
    draw_extras(m, base, box, t, HK)
    for s in HK.get("show", []):
        lab = s.get("label") if (s.get("label_on") in (None, bname)) else None
        lon, lat = place(s["place"])
        marker(m, base, box, lon, lat, C(s.get("color", "red")), lab, s.get("at", 0.2), t, side=s.get("side", "right"), dy=s.get("dy", 0))
    fr = compose(m); brand(fr)
    items = [{"text": HK["title"], "font": "Inter-ExtraBold.otf", "size": HK.get("title_size", 70), "color": WHITE, "x": 60, "y": TEXT_Y + 20, "at": -1}]
    if HK.get("sub"): items.append({"text": HK["sub"], "font": "Inter-SemiBold.otf", "size": 44, "color": ORANGE, "x": 60, "gap": 24, "at": HK.get("sub_at", 1.0)})
    if HK.get("note"): items.append({"text": HK["note"], "font": "Inter-Medium.otf", "size": 38, "color": MUTED, "x": 60, "gap": 20, "at": HK.get("note_at", 2.4)})
    return overlay_text(fr, items, t)

# ---------------------------------------------------------------- timeline
TL = V["timeline"]; STEPS = TL["steps"]; N = len(STEPS)
def header(fr, i):
    title, sub = TL["title"], TL.get("sub", "")
    hdr = Image.new("RGBA", (W, H), (0, 0, 0, 0)); hd = ImageDraw.Draw(hdr)
    hd.rectangle((0, MAP_Y, W, MAP_Y + 190), fill=BG + (150,))
    hf = F("Inter-ExtraBold.otf", 56); hd.text(((W - hd.textlength(title, font=hf)) / 2, MAP_Y + 18), title, font=hf, fill=WHITE)
    sf = F("Inter-SemiBold.otf", 32); hd.text(((W - hd.textlength(sub, font=sf)) / 2, MAP_Y + 88), sub, font=sf, fill=MUTED)
    y = MAP_Y + 156; x0, x1 = W / 2 - 260, W / 2 + 260
    hd.line((x0, y, x1, y), fill=(60, 74, 96), width=6)
    if i >= 1 and N > 1: hd.line((x0, y, x0 + (x1 - x0) * i / (N - 1), y), fill=(150, 168, 190), width=6)
    for k in range(N):
        x = x0 + (x1 - x0) * k / max(1, N - 1); r = 16 if k == i else 11
        col = C(STEPS[k].get("color", "orange")) if k <= i else (50, 62, 80)
        hd.ellipse((x - r, y - r, x + r, y + r), fill=col, outline=BG, width=3)
    fr.paste(hdr, (0, 0), hdr)

def step(i):
    st = STEPS[i]
    bname = st.get("base", TL["base"]); view = st.get("view", TL["view"]); base = BASES[bname]
    current = {json.dumps(s["place"]) for s in st.get("show", [])}
    earlier = {}
    for prev in STEPS[:i]:
        if prev.get("base", TL["base"]) != bname: continue
        for s in prev.get("show", []): earlier[json.dumps(s["place"])] = s
    size = fit_size(st["text"], "Inter-ExtraBold.otf", [52, 48, 44, 40], 5)
    def sc(t):
        m, box = map_panel(base, view); labels(m, bname, box, alpha=0.8)
        if TL.get("keep_lines", True):
            for prev in STEPS[:i]:
                if prev.get("base", TL["base"]) == bname: draw_extras(m, base, box, 99, prev)
        draw_extras(m, base, box, t, st)
        for key, s in earlier.items():
            if key in current: continue
            lon, lat = place(s["place"])
            marker(m, base, box, lon, lat, C(s.get("color", "orange")), None, -10, t, pulse=False, hollow=s.get("hollow", False), dim=0.75)
        draw_marks(m, base, box, t, st.get("show", []))
        fr = compose(m, dim=0.2); brand(fr); header(fr, i)
        items = [{"kind": "chip", "text": st["chip"], "size": 32, "color": C(st.get("color", "orange")), "x": 60, "y": TEXT_Y, "at": 0.05},
                 {"text": st["text"], "font": "Inter-ExtraBold.otf", "size": size, "color": WHITE, "x": 60, "gap": 28, "at": 0.25}]
        if st.get("source"): items.append({"text": "Source: " + st["source"], "font": "Inter-Medium.otf", "size": 34, "color": MUTED, "x": 60, "gap": 22, "at": 0.9})
        return overlay_text(fr, items, t)
    return sc

# ---------------------------------------------------------------- closing
CL = V.get("closing")
def s_closing(t):
    bname = CL.get("base", TL["base"]); base = BASES[bname]
    m, box = map_panel(base, CL.get("view", TL["view"])); labels(m, bname, box, alpha=0.6)
    draw_extras(m, base, box, 99, CL)
    for s in CL.get("show", []):
        lon, lat = place(s["place"])
        marker(m, base, box, lon, lat, C(s.get("color", "red")), s.get("label"), -10, t, pulse=False, side=s.get("side", "right"), dy=s.get("dy", 0))
    fr = compose(m, dim=0.35); brand(fr)
    size = fit_size(CL["text"], "Inter-ExtraBold.otf", [50, 46, 42], 5)
    items = [{"kind": "chip", "text": CL["chip"], "size": 32, "color": C(CL.get("color", "orange")), "x": 60, "y": TEXT_Y, "at": 0.05},
             {"text": CL["text"], "font": "Inter-ExtraBold.otf", "size": size, "color": WHITE, "x": 60, "gap": 28, "at": 0.25}]
    if CL.get("note"): items.append({"text": CL["note"], "font": "Inter-SemiBold.otf", "size": 38, "color": ORANGE, "x": 60, "gap": 22, "at": 1.6})
    if CL.get("source"): items.append({"text": "Source: " + CL["source"], "font": "Inter-Medium.otf", "size": 34, "color": MUTED, "x": 60, "gap": 20, "at": 0.9})
    return overlay_text(fr, items, t)

# ---------------------------------------------------------------- end cards: the real app with this map loaded
EC = V["endcard"]
WIN = (40, 420, 1040, 1400); WW, WH = WIN[2] - WIN[0], WIN[3] - WIN[1]
_app = {}
def app(name):
    if name not in _app: _app[name] = Image.open(STORY_DIR / name).convert("RGB")
    return _app[name]

def crop_of(img, cx, cy, ch):
    cw = ch * WW / WH; box = (cx - cw / 2, cy - ch / 2, cx + cw / 2, cy + ch / 2)
    return img.transform((WW, WH), Image.EXTENT, box, Image.BICUBIC, fillcolor=BG)

FULL = (540, 960, 1920)
_mask = Image.new("L", (WW, WH), 0); ImageDraw.Draw(_mask).rounded_rectangle((0, 0, WW - 1, WH - 1), radius=34, fill=255)

def end_frame(win_img, title, t, title_at=0.0):
    fr = Image.new("RGB", (W, H), BG); brand(fr)
    fr.paste(win_img, (WIN[0], WIN[1]), _mask)
    d = ImageDraw.Draw(fr, "RGBA")
    d.rounded_rectangle((WIN[0] - 2, WIN[1] - 2, WIN[2] + 2, WIN[3] + 2), radius=36, outline=(70, 88, 112), width=3)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ld = ImageDraw.Draw(layer)
    a = fade(t, title_at, 0.35); f = F("Inter-ExtraBold.otf", 54)
    for k, ln in enumerate(wrap(ld, title, f, 960)):
        ld.text(((W - ld.textlength(ln, font=f)) / 2, 262 + k * 64), ln, font=f, fill=WHITE + (int(255 * a),))
    uf = F("Inter-Bold.otf", 50); url = "wireroom.onrender.com"; uw = ld.textlength(url, font=uf)
    ld.rounded_rectangle(((W - uw) / 2 - 32, 1432, (W + uw) / 2 + 32, 1526), radius=47, fill=BLUE + (255,))
    ld.text(((W - uw) / 2, 1450), url, font=uf, fill=(8, 12, 20, 255))
    fr.paste(layer, (0, 0), layer); return fr

def e1(t):
    FA = EC["focus_a"]; p = ease((t - 1.0) / 2.2)
    c = (lerp(FULL[0], FA[0], p), lerp(FULL[1], FA[1], p), math.exp(lerp(math.log(FULL[2]), math.log(FA[2]), p)))
    return end_frame(crop_of(app("end_map.png"), *c), EC.get("title_a", "Every claim and its source, on one Wire Room map."), t, title_at=-1)

def e2(t):
    FA, FB = EC["focus_a"], EC["focus_b"]; p = ease(t / 1.4)
    c = (lerp(FA[0], FB[0], p), lerp(FA[1], FB[1], p), math.exp(lerp(math.log(FA[2]), math.log(FB[2]), p)))
    win = Image.blend(crop_of(app("end_map.png"), *c), crop_of(app("end_tap.png"), *c), min(1.0, t / 0.6))
    return end_frame(win, EC.get("title_b", "Tap any marker to read the sources behind it."), t, title_at=0.0)

SCENES = [("hook", s_hook, HK.get("duration", 4.8))]
SCENES += [(f"t{i+1}", step(i), STEPS[i].get("duration", TL.get("step_duration", 5.2))) for i in range(N)]
if CL: SCENES.append(("closing", s_closing, CL.get("duration", 5.4)))
SCENES += [("e1", e1, EC.get("durations", [4.4, 4.6])[0]), ("e2", e2, EC.get("durations", [4.4, 4.6])[1])]

def render_scene(name, fn, dur):
    final = OUT / f"{name}.mp4"; tmp = OUT / f"{name}.part.mp4"; n = int(round(dur * FPS))
    p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                          "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-r", str(FPS), "-f", "mp4", str(tmp)], stdin=subprocess.PIPE)
    for k in range(n): p.stdin.write(fn(k / FPS).convert("RGB").tobytes())
    p.stdin.close()
    if p.wait() == 0: os.replace(tmp, final)
    else: raise SystemExit(f"ffmpeg failed on {name}")

if __name__ == "__main__":
    cmd = sys.argv[2]
    if cmd == "durations":
        print(",".join(str(d) for _, _, d in SCENES))
    elif cmd == "stills":
        only = sys.argv[3:]; shots = []
        for name, fn, dur in SCENES:
            for tag, t in (("a", 0.0), ("", dur - 0.25)) if name == "hook" else (("", dur - 0.4),):
                shots.append((name + tag, fn, t))
        names = []
        for name, fn, t in shots:
            if not only or name in only: fn(t).convert("RGB").save(OUT / f"still_{name}.jpg", quality=88); names.append(name)
        ims = [Image.open(OUT / f"still_{n}.jpg").resize((270, 480)) for n in names]
        cols = 6; rows = (len(ims) + cols - 1) // cols
        sheet = Image.new("RGB", (cols * 280, rows * 490), (0, 0, 0))
        for i, im in enumerate(ims): sheet.paste(im, ((i % cols) * 280, (i // cols) * 490))
        sheet.save(OUT / "contact.jpg", quality=85); print("contact sheet:", OUT / "contact.jpg")
    elif cmd == "render":
        only = sys.argv[3:] or [s[0] for s in SCENES]
        for name, fn, dur in SCENES:
            if name in only: render_scene(name, fn, dur)
        with open(OUT / "list.txt", "w") as fl:
            for name, _, _ in SCENES: fl.write(f"file '{name}.mp4'\n")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(OUT / "list.txt"), "-c", "copy", str(OUT / "silent.mp4")], check=True)
        print("wrote", OUT / "silent.mp4", "durations", ",".join(str(d) for _, _, d in SCENES))
