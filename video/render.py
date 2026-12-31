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
# Platform-safe area (PLATFORMS.md "Where each app covers the video", Dec 11): TikTok, Instagram and YouTube cover
# the top ~15%, the bottom ~35% and, from ~45% down, a button rail on the right. All text stays inside it:
#   y SAFE_TOP..SAFE_BOTTOM; x SAFE_LEFT..SAFE_RIGHT_UPPER above RAIL_TOP, SAFE_LEFT..SAFE_RIGHT_LOWER below it.
SAFE_TOP, SAFE_BOTTOM, SAFE_LEFT = 288, 1248, 65
# RAIL_TOP was 864 (45%). Jango's TikTok screenshot (Dec 21, a tall phone) shows the avatar from about y 800, x 910.
SAFE_RIGHT_UPPER, SAFE_RIGHT_LOWER, RAIL_TOP = 1015, 885, 790
MAP_Y, MAP_H = 270, 620
TEXT_X, TEXT_Y = 72, 902
MAXW = SAFE_RIGHT_LOWER - TEXT_X - 8
WARN = {}           # scene -> problems found while drawing (printed by `stills`, which then exits 3)
SCENE = [""]        # name of the scene being drawn
def warn(msg): WARN.setdefault(SCENE[0], set()).add(msg)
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

# ---------------------------------------------------------------- look (Jango, Dec 21)
# "classic" = the original dark news map. "softclub" = Gen X Soft Club / Y2K future: silver land, deep blue water,
# soft drifting light, fine grid. Only colors, background and display type change: layout, read time, safe area,
# marker colors and every word stay the same, so the fact-check and readability rules apply as before.
def _look():
    forced = os.environ.get("WR_LOOK") or V.get("look")
    if forced: return forced
    try: rules = json.load(open(pathlib.Path(__file__).parent / "looks.json"))["looks"]
    except (OSError, KeyError, ValueError): return "classic"
    return next((l["name"] for l in rules if l["from"] <= S.get("date", "") <= l["to"]), "classic")
LOOK = _look(); SOFT = LOOK in ("softclub", "night"); NIGHT = LOOK == "night"
NOW = [0.0]         # seconds into the whole video, for the drifting light
LAND_LABEL, SEA_LABEL = (95, 114, 140), (84, 124, 170)
PANEL = (8, 12, 20) # fill behind marker labels
if SOFT:
    BG = (13, 32, 64); WATER = (30, 72, 128); LAND = (150, 176, 204); BORDER = (236, 245, 252); ADM1 = (178, 200, 222)
    URBAN = (172, 194, 218); ROAD = (200, 216, 232); WHITE = (246, 251, 255); MUTED = (184, 208, 232); BLUE = (140, 214, 255)
    COLORS.update(white=WHITE, blue=(70, 190, 255)); LAND_LABEL, SEA_LABEL = (36, 62, 100), (168, 208, 242); PANEL = (10, 26, 54)
if NIGHT:   # matches the app's Night look: blue city at night, icy cyan lines
    BG = (8, 22, 51); WATER = (10, 33, 69); LAND = (42, 100, 136); BORDER = (165, 236, 251); ADM1 = (75, 147, 184)
    URBAN = (120, 200, 228); ROAD = (92, 170, 204); WHITE = (244, 251, 255); MUTED = (182, 212, 234); BLUE = (143, 231, 255)
    COLORS.update(white=WHITE, blue=(90, 200, 255)); LAND_LABEL, SEA_LABEL = (214, 241, 251), (127, 180, 224); PANEL = (7, 20, 46)
_DISPLAY = str(pathlib.Path(__file__).parent / "fonts" / ("EncodeSansExpanded-Medium.ttf" if NIGHT else "Michroma-Regular.ttf"))
def FD(name, size):
    """Display type: Michroma for the brand and titles in the softclub look, the usual Inter otherwise."""
    if SOFT and os.path.exists(_DISPLAY): return ImageFont.truetype(_DISPLAY, round(size * (0.86 if NIGHT else 0.80)))
    return F(name, size)

_DRIFT = 260
def _soft_bg():
    import numpy as np
    w, h = (W + _DRIFT) // 4, H // 4; y, x = np.mgrid[0:h, 0:w].astype("float32"); y /= h; x /= w
    top, mid, low = (np.array(c, "float32") for c in ((18, 44, 84), (30, 74, 126), (10, 26, 54)))
    k = np.clip(y / 0.5, 0, 1)[..., None]; j = np.clip((y - 0.5) / 0.5, 0, 1)[..., None]
    a = (top * (1 - k) + mid * k) * (1 - j) + low * j
    for cx, cy, rx, ry, col, amt in ((0.80, 0.10, 0.42, 0.13, (190, 222, 246), 0.50), (0.18, 0.74, 0.55, 0.12, (96, 168, 226), 0.36),
                                     (0.78, 0.90, 0.40, 0.13, (150, 200, 240), 0.38)):
        g = np.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2))[..., None] * amt; a = a * (1 - g) + np.array(col, "float32") * g
    img = Image.fromarray(a.clip(0, 255).astype("uint8")).resize((W + _DRIFT, H), Image.BICUBIC)
    d = ImageDraw.Draw(img, "RGBA")
    for gx in range(0, W + _DRIFT, 90): d.line((gx, 0, gx, H), fill=(210, 232, 250, 13))
    for gy in range(0, H, 90): d.line((0, gy, W + _DRIFT, gy), fill=(210, 232, 250, 13))
    for r_ in (210, 300, 306, 420): d.ellipse((980 - r_, 1660 - r_, 980 + r_, 1660 + r_), outline=(214, 234, 250, 46), width=3)
    return img
def _night_bg():
    """Deep space and light streaks from the app's Night look (made by us, no photo). Below the map it fades to a calm dark gradient
    with only a faint trace of the picture: Jango (Dec 21) found the skyline behind the words too busy."""
    import numpy as np
    img = Image.open(pathlib.Path(__file__).parent / "night_bg.jpg").convert("RGB").resize((W + _DRIFT, H), Image.BICUBIC)
    a = np.asarray(img).astype("float32"); top = MAP_Y + MAP_H - 40
    y = np.arange(H, dtype="float32")[:, None, None]; f = np.clip((y - top) / (H - top), 0, 1)
    k = np.clip((y - top) / 120.0, 0, 1) * 0.93
    calm = np.array((10, 28, 62), "float32") * (1 - f) + np.array((5, 14, 34), "float32") * f
    return Image.fromarray((a * (1 - k) + calm * k).clip(0, 255).astype("uint8"))
_bg = []
def background():
    """A fresh frame background. The softclub light drifts slowly across the whole video."""
    if not SOFT: return Image.new("RGB", (W, H), BG)
    if not _bg: _bg.append(_night_bg() if NIGHT else _soft_bg())
    x = round(_DRIFT * (0.5 - 0.5 * math.cos(math.pi * min(1.0, NOW[0] / 45))))
    return _bg[0].crop((x, 0, x + W, H))
_feather = []
def feather():
    if not _feather:
        m = Image.new("L", (W, MAP_H), 255); d = ImageDraw.Draw(m)
        for i in range(60): d.line((0, i, W, i), fill=int(255 * i / 60)); d.line((0, MAP_H - 1 - i, W, MAP_H - 1 - i), fill=int(255 * i / 60))
        _feather.append(m)
    return _feather[0]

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
        fn = OUT / (f"base_{name}.png" if not SOFT else f"base_{name}_{LOOK}.png")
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
    # Weekly review, Dec 27: on Dec 23 a view reached past its base map's edge and the video showed a black bar
    # (a QC fix). Catch it here, so `stills` fails before QC instead.
    iw, ih = base.img.size; x0, y0, x1, y1 = box
    if x0 < -2 or y0 < -2 or x1 > iw + 2 or y1 > ih + 2:
        warn("map view reaches past the edge of its base map, so a black bar shows: widen that base's \"bounds\" "
             "[lon_min, lon_max, lat_min, lat_max] or move/zoom the view, then delete out/base_*.png")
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
            f = F("Inter-SemiBold.otf", size); s = " ".join(name); col = LAND_LABEL + (int(255 * alpha),)
        else:
            f = F("Inter-Italic.otf", size); s = name; col = SEA_LABEL + (int(255 * alpha),)
        for i, ln in enumerate(s.split("\n")):
            tw = d.textlength(ln, font=f); ly = y + i * size * 1.2
            if _hits_site(x - tw / 2, ly, x + tw / 2, ly + size): continue   # base-map label under the site tag: skip it
            d.text((x - tw / 2, ly), ln, font=f, fill=col)

MAX_LEN = 45.0      # longest allowed video, s (was 58 until Dec 20)
# Jango, Dec 30: a story can allow a longer video only when its PICKED.md says Jango asked for it (the Dec 31 US-Cuba-Iran
# explainer: "not more than 2 minutes"). Set video.max_seconds in that story.json; never above 120, never on a normal day.
if V.get("max_seconds"): MAX_LEN = min(120.0, float(V["max_seconds"]))
HEADER_H = 162      # the timeline header covers the top of the map panel
# Site address shown on every map scene (Jango, Dec 20: optimize for Wire Room traffic). Most viewers leave before
# the end card, and links in TikTok captions and Shorts descriptions can't be tapped, so the address has to be ON the
# video, early. Bottom-LEFT of the map panel since Dec 21 (at bottom-right, TikTok's avatar covered it on a tall phone).
SITE = "wireroom.onrender.com"
_sf = F("Inter-Bold.otf", 30)
_sw = ImageDraw.Draw(Image.new("RGB", (10, 10))).textlength(SITE, font=_sf)
SITE_BOX = (SAFE_LEFT, MAP_Y + MAP_H - 98, SAFE_LEFT + _sw + 36, MAP_Y + MAP_H - 50)   # frame coords
def site_tag(frame):
    d = ImageDraw.Draw(frame, "RGBA"); x0, y0, x1, y1 = SITE_BOX
    d.rounded_rectangle(SITE_BOX, radius=24, fill=PANEL + (215,), outline=BLUE + (255,), width=2)
    d.text((x0 + 18, y0 + 8), SITE, font=_sf, fill=BLUE + (255,))
    return frame
def _hits_site(x0, y0, x1, y1):   # panel coords -> overlaps the site tag?
    X0, Y0, X1, Y1 = SITE_BOX; y0 += MAP_Y; y1 += MAP_Y
    return x0 < X1 + 6 and x1 > X0 - 6 and y0 < Y1 + 6 and y1 > Y0 - 6

def marker(panel, base, box, lon, lat, color, label, t_on, t, side="right", pulse=True, hollow=False, dy=0, dim=1.0, check_top=None):
    a = fade(t, t_on, 0.3) * dim
    if a <= 0: return
    d = ImageDraw.Draw(panel, "RGBA"); x, y = to_panel(base, lon, lat, box)
    if (label or pulse) and _hits_site(x - 17, y - 17, x + 17, y + 17):
        warn("a marker sits under the wireroom.onrender.com tag (bottom-left of the map): change the view")
    if pulse:
        ph = ((t - t_on) % 1.4) / 1.4; r = 18 + 46 * ph
        d.ellipse((x - r, y - r, x + r, y + r), outline=color + (int(200 * (1 - ph) * a),), width=5)
    if hollow: d.ellipse((x - 17, y - 17, x + 17, y + 17), outline=color + (int(255 * a),), width=6)
    else: d.ellipse((x - 17, y - 17, x + 17, y + 17), fill=color + (int(255 * a),), outline=(255, 255, 255, int(255 * a)), width=4)
    if label:
        f = F("Inter-Bold.otf", 34); lines = label.split("\n")
        tw = max(d.textlength(l, font=f) for l in lines); bh = 46 * len(lines) + 18
        bx = x - tw - 64 if side == "left" else x + 34; by = y - bh / 2 + dy
        right = SAFE_RIGHT_LOWER if MAP_Y + by + bh > RAIL_TOP else SAFE_RIGHT_UPPER
        bx = max(SAFE_LEFT, min(right - tw - 32, bx))
        if _hits_site(bx, by, bx + tw + 32, by + bh):
            warn(f"marker label \"{label.replace(chr(10), ' ')}\" runs under the wireroom.onrender.com tag: change the view, \"side\" or \"dy\"")
        if check_top is not None and (by < check_top or by + bh > MAP_H - 24 or y < check_top or y > MAP_H - 30):
            where = "under the timeline header" if (by < check_top or y < check_top) else "cut by the map's bottom edge"
            warn(f"marker label \"{label.replace(chr(10), ' ')}\" is {where}: change the view or the marker's \"dy\"")
        d.rounded_rectangle((bx, by, bx + tw + 32, by + bh), radius=12, fill=PANEL + (int(225 * a),), outline=color + (int(255 * a),), width=3)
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
        d.rounded_rectangle((x - tw / 2 - 14, y - 26, x + tw / 2 + 14, y + 26), radius=26, fill=PANEL + (int(230 * la),), outline=color + (int(255 * la),), width=3)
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
    d.text((124, 170), "Wire Room", font=FD("Inter-Bold.otf", 38), fill=WHITE)
    f = F("Inter-SemiBold.otf", 28); s = V["date"]; x1 = W - 150
    d.rounded_rectangle((x1 - d.textlength(s, font=f) - 32, 168, x1, 214), radius=23, fill=PANEL if SOFT else None, outline=BORDER, width=3)
    d.text((x1 - d.textlength(s, font=f) - 16, 174), s, font=f, fill=MUTED)

def compose(map_img, dim=0.0):
    frame = background()
    if dim > 0: map_img = Image.blend(map_img, Image.new("RGB", map_img.size, BG), dim * (0.6 if SOFT else 1))
    if SOFT: frame.paste(map_img, (0, MAP_Y), feather()); return frame
    frame.paste(map_img, (0, MAP_Y))
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0)); od = ImageDraw.Draw(ov)
    for i in range(60):
        a = int(255 * (1 - i / 60))
        od.line((0, MAP_Y + i, W, MAP_Y + i), fill=BG + (a,)); od.line((0, MAP_Y + MAP_H - 1 - i, W, MAP_Y + MAP_H - 1 - i), fill=BG + (a,))
    frame.paste(ov, (0, 0), ov); return frame

_MEAS = ImageDraw.Draw(Image.new("RGB", (10, 10)))
def _layout(items, scale):
    """Positions of the text items at a font scale; returns ([(item, y, font, lines)], bottom y, right x)."""
    out = []; cursor = TEXT_Y; right = 0
    for it in items:
        y = cursor + it["gap"] if "gap" in it else it["y"]
        if it.get("kind") == "chip":
            f = F("Inter-Bold.otf", it["size"]); cursor = y + it["size"] + 26
            right = max(right, it["x"] + _MEAS.textlength(it["text"], font=f) + 36); out.append((it, y, f, None)); continue
        f = F(it["font"], max(24, round(it["size"] * scale))); lines = wrap(_MEAS, it["text"], f, it.get("maxw", MAXW))
        right = max([right] + [it["x"] + _MEAS.textlength(l, font=f) for l in lines])
        cursor = y + len(lines) * f.size * 1.16; out.append((it, y, f, lines))
    return out, cursor, right

_fit = {}
def overlay_text(frame, items, t):
    """Draw the scene's text, shrinking the fonts (down to 77%) until it ends inside the platform-safe area."""
    key = json.dumps([[it.get(k) for k in ("text", "font", "size", "x", "y", "gap", "kind", "maxw")] for it in items])
    if key not in _fit:
        for scale in (1.0, 0.94, 0.88, 0.82, 0.77):
            lay, bottom, right = _layout(items, scale)
            if bottom <= SAFE_BOTTOM: break
        if bottom > SAFE_BOTTOM:
            warn(f"text ends at y={bottom:.0f}, below the safe area (y {SAFE_BOTTOM}): shorten it")
        if right > SAFE_RIGHT_LOWER: warn(f"text reaches x={right:.0f}, under the button rail (x {SAFE_RIGHT_LOWER})")
        _fit[key] = lay
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    for it, y, f, lines in _fit[key]:
        a = fade(t, it.get("at", 0), 0.35)
        if a <= 0: continue
        if it.get("kind") == "chip":
            tw = d.textlength(it["text"], font=f)
            d.rounded_rectangle((it["x"], y, it["x"] + tw + 36, y + it["size"] + 26), radius=10, fill=it["color"] + (int(255 * a),))
            d.text((it["x"] + 18, y + 10), it["text"], font=f, fill=(8, 12, 20, int(255 * a)))
        else:
            for i, ln in enumerate(lines): d.text((it["x"], y + i * f.size * 1.16), ln, font=f, fill=it["color"] + (int(255 * a),))
    frame.paste(layer, (0, 0), layer); return frame

def read_check(name, text, shown_at, dur):
    """Jango's rule: text stays on screen long enough to read at about 3 words per second."""
    need = shown_at + len(text.split()) / 3.0
    if need > dur + 0.05:
        warn(f"{len(text.split())} words need {need:.1f} s on screen at 3 words/s; the scene is {dur:.1f} s: "
             f"cut to ~{int(max(1, dur - shown_at) * 3)} words or set this scene's \"duration\" (keep the video <= {MAX_LEN:.0f} s)")

def draw_marks(m, base, box, t, show, t_on=0.3, dim=1.0, labels_on=True, check_top=None):
    for s in show:
        lon, lat = place(s["place"])
        marker(m, base, box, lon, lat, C(s.get("color", "red")), s.get("label") if labels_on else None, s.get("at", t_on), t,
               side=s.get("side", "right"), pulse=s.get("pulse", True), hollow=s.get("hollow", False), dy=s.get("dy", 0), dim=dim,
               check_top=check_top)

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
    fr = compose(m); brand(fr); site_tag(fr)
    items = [{"text": HK["title"], "font": "Inter-ExtraBold.otf", "size": HK.get("title_size", 70), "color": WHITE, "x": TEXT_X, "y": TEXT_Y, "at": -1}]
    if HK.get("sub"): items.append({"text": HK["sub"], "font": "Inter-SemiBold.otf", "size": 44, "color": ORANGE, "x": TEXT_X, "gap": 24, "at": HK.get("sub_at", 1.0)})
    if HK.get("note"): items.append({"text": HK["note"], "font": "Inter-Medium.otf", "size": 38, "color": MUTED, "x": TEXT_X, "gap": 20, "at": HK.get("note_at", 2.4)})
    return overlay_text(fr, items, t)

# ---------------------------------------------------------------- timeline
TL = V["timeline"]; STEPS = TL["steps"]; N = len(STEPS)
def header(fr, i):
    title, sub = TL["title"], TL.get("sub", "")
    hdr = Image.new("RGBA", (W, H), (0, 0, 0, 0)); hd = ImageDraw.Draw(hdr)
    hd.rectangle((0, MAP_Y, W, MAP_Y + HEADER_H), fill=BG + (244 if SOFT else 150,))
    maxw = 2 * (SAFE_RIGHT_UPPER - W / 2)   # centered, so it stays inside the side margins
    for size in (54, 48, 42, 36):
        hf = FD("Inter-ExtraBold.otf", size)
        if hd.textlength(title, font=hf) <= maxw: break
    else: warn(f"timeline title is too wide for the safe area: shorten \"{title}\"")
    hd.text(((W - hd.textlength(title, font=hf)) / 2, SAFE_TOP + 2), title, font=hf, fill=WHITE)
    sf = F("Inter-SemiBold.otf", 30); hd.text(((W - hd.textlength(sub, font=sf)) / 2, MAP_Y + 86), sub, font=sf, fill=MUTED)
    y = MAP_Y + 138; x0, x1 = W / 2 - 260, W / 2 + 260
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
    size = 52   # overlay_text shrinks it (to 40 at most) until the block fits the safe area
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
        draw_marks(m, base, box, t, st.get("show", []), check_top=HEADER_H)
        fr = compose(m, dim=0.2); brand(fr); header(fr, i); site_tag(fr)
        items = [{"kind": "chip", "text": st["chip"], "size": 32, "color": C(st.get("color", "orange")), "x": TEXT_X, "y": TEXT_Y, "at": 0.05},
                 {"text": st["text"], "font": "Inter-ExtraBold.otf", "size": size, "color": WHITE, "x": TEXT_X, "gap": 28, "at": 0.25}]
        if st.get("source"): items.append({"text": "Source: " + st["source"], "font": "Inter-Medium.otf", "size": 34, "color": MUTED, "x": TEXT_X, "gap": 22, "at": 0.9})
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
        marker(m, base, box, lon, lat, C(s.get("color", "red")), s.get("label"), -10, t, pulse=False, side=s.get("side", "right"), dy=s.get("dy", 0), check_top=40)
    fr = compose(m, dim=0.35); brand(fr); site_tag(fr)
    items = [{"kind": "chip", "text": CL["chip"], "size": 32, "color": C(CL.get("color", "orange")), "x": TEXT_X, "y": TEXT_Y, "at": 0.05},
             {"text": CL["text"], "font": "Inter-ExtraBold.otf", "size": 50, "color": WHITE, "x": TEXT_X, "gap": 28, "at": 0.25}]
    if CL.get("note"): items.append({"text": CL["note"], "font": "Inter-SemiBold.otf", "size": 38, "color": ORANGE, "x": TEXT_X, "gap": 22, "at": 1.6})
    if CL.get("source"): items.append({"text": "Source: " + CL["source"], "font": "Inter-Medium.otf", "size": 34, "color": MUTED, "x": TEXT_X, "gap": 20, "at": 0.9})
    return overlay_text(fr, items, t)

# ---------------------------------------------------------------- end cards: the real app with this map loaded
EC = V["endcard"]
# The app window sits inside the safe area (its lower half reaches the button rail's height, so it stops at x 885);
# the title goes above it and the site link below it, both inside the safe area.
WIN = (100, 432, SAFE_RIGHT_LOWER, 1118); WW, WH = WIN[2] - WIN[0], WIN[3] - WIN[1]
END_CX = (WIN[0] + WIN[2]) / 2   # title and link pill are centered on the window
PILL_Y = 1140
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
    fr = background(); brand(fr)
    fr.paste(win_img, (WIN[0], WIN[1]), _mask)
    d = ImageDraw.Draw(fr, "RGBA")
    d.rounded_rectangle((WIN[0] - 2, WIN[1] - 2, WIN[2] + 2, WIN[3] + 2), radius=36, outline=(214, 230, 244) if SOFT else (70, 88, 112), width=5 if SOFT else 3)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ld = ImageDraw.Draw(layer)
    a = fade(t, title_at, 0.35)
    for size in (52, 48, 44):   # two lines at most, centered inside the side margins
        f = F("Inter-ExtraBold.otf", size); lines = wrap(ld, title, f, WW + 40)
        if len(lines) <= 2: break
    else: warn(f"end-card title needs {len(lines)} lines (2 fit): shorten \"{title}\"")
    for k, ln in enumerate(lines):
        ld.text((END_CX - ld.textlength(ln, font=f) / 2, SAFE_TOP + 4 + k * round(size * 1.2)), ln, font=f, fill=WHITE + (int(255 * a),))
    uf = F("Inter-Bold.otf", 48); url = "wireroom.onrender.com"; uw = ld.textlength(url, font=uf)
    ld.rounded_rectangle((END_CX - uw / 2 - 32, PILL_Y, END_CX + uw / 2 + 32, PILL_Y + 90), radius=45, fill=BLUE + (255,))
    ld.text((END_CX - uw / 2, PILL_Y + 17), url, font=uf, fill=(8, 12, 20, 255))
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
# End cards shortened Dec 20 (were 4.4 + 4.6 s) for the 35-45 s target. ONE end card from Dec 22 (Jango, Dec 21: YouTube
# judges a Short by whether people watch to the loop, and the address is already on every map scene). The second card
# (tapped sources panel) runs only if a story sets "endcard": {"cards": 2}.
EC_CARDS = EC.get("cards", 1)
SCENES.append(("e1", e1, EC.get("durations", [3.8, 3.8])[0]))
if EC_CARDS >= 2: SCENES.append(("e2", e2, EC.get("durations", [3.8, 3.8])[1]))

_t0 = 0.0
for _i, (_n, _fn, _d) in enumerate(SCENES):   # give every scene its place in the video, for the drifting light
    def _wrap(t, fn=_fn, t0=_t0): NOW[0] = t0 + t; return fn(t)
    SCENES[_i] = (_n, _wrap, _d); _t0 += _d

def read_checks():
    D = {n: d for n, _, d in SCENES}
    SCENE[0] = "hook"; read_check("hook", HK["title"], 0.0, D["hook"])
    if HK.get("sub"): read_check("hook", HK["sub"], HK.get("sub_at", 1.0), D["hook"])
    if HK.get("note"): read_check("hook", HK["note"], HK.get("note_at", 2.4), D["hook"])
    for i, st in enumerate(STEPS):
        SCENE[0] = f"t{i+1}"; read_check(SCENE[0], st["text"], 0.25, D[SCENE[0]])
    if CL:
        SCENE[0] = "closing"; read_check("closing", CL["text"], 0.25, D["closing"])
        if CL.get("note"): read_check("closing", CL["note"], 1.6, D["closing"])
    SCENE[0] = "e1"; read_check("e1", EC.get("title_a", "Every claim and its source, on one Wire Room map."), 0.0, D["e1"])
    if "e2" in D: SCENE[0] = "e2"; read_check("e2", EC.get("title_b", "Tap any marker to read the sources behind it."), 0.35, D["e2"])
    total = sum(D.values())
    # Jango, Dec 20: shorter videos, optimized for growth and Wire Room traffic. Target 35-45 s.
    if total > MAX_LEN + 0.05: SCENE[0] = "video"; warn(f"video is {total:.1f} s; keep it <= {MAX_LEN:.0f} s: use fewer steps, drop the closing or shorten scenes")

def safe_overlay(im):
    """Draw the platform-safe area on a copy of a frame (for the readability check)."""
    im = im.copy(); d = ImageDraw.Draw(im, "RGBA"); col = (255, 0, 255, 200)
    d.line((SAFE_LEFT, SAFE_TOP, SAFE_RIGHT_UPPER, SAFE_TOP), fill=col, width=4)
    d.line((SAFE_RIGHT_UPPER, SAFE_TOP, SAFE_RIGHT_UPPER, RAIL_TOP), fill=col, width=4)
    d.line((SAFE_RIGHT_UPPER, RAIL_TOP, SAFE_RIGHT_LOWER, RAIL_TOP), fill=col, width=4)
    d.line((SAFE_RIGHT_LOWER, RAIL_TOP, SAFE_RIGHT_LOWER, SAFE_BOTTOM), fill=col, width=4)
    d.line((SAFE_LEFT, SAFE_BOTTOM, SAFE_RIGHT_LOWER, SAFE_BOTTOM), fill=col, width=4)
    d.line((SAFE_LEFT, SAFE_TOP, SAFE_LEFT, SAFE_BOTTOM), fill=col, width=4)
    return im

def render_scene(name, fn, dur):
    final = OUT / f"{name}.mp4"; tmp = OUT / f"{name}.part.mp4"; n = int(round(dur * FPS))
    p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                          "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-r", str(FPS), "-f", "mp4", str(tmp)], stdin=subprocess.PIPE)
    SCENE[0] = name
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
            if not only or name in only:
                SCENE[0] = name.rstrip("a") if name == "hooka" else name
                fn(t).convert("RGB").save(OUT / f"still_{name}.jpg", quality=88); names.append(name)
        cols = 6; rows = (len(names) + cols - 1) // cols
        for fname, over in (("contact.jpg", False), ("contact_safe.jpg", True)):
            sheet = Image.new("RGB", (cols * 280, rows * 490), (0, 0, 0))
            for i, n in enumerate(names):
                im = Image.open(OUT / f"still_{n}.jpg")
                sheet.paste((safe_overlay(im) if over else im).resize((270, 480)), ((i % cols) * 280, (i // cols) * 490))
            sheet.save(OUT / fname, quality=85)
        print("look:", LOOK); print("contact sheet:", OUT / "contact.jpg", "| with the platform-safe area drawn on:", OUT / "contact_safe.jpg")
        if not only:
            # Every scene's text is laid out even if its still was taken before the text faded in.
            for name, fn, dur in SCENES: SCENE[0] = name; fn(dur - 0.01)
            read_checks()
        if WARN:
            print("\nREADABILITY CHECK FAILED (fix story.json, then run stills again):")
            for scene, msgs in WARN.items():
                for m_ in sorted(msgs): print(f"  {scene}: {m_}")
            (OUT / "readability.txt").write_text("\n".join(f"{s}: {m_}" for s, ms in WARN.items() for m_ in sorted(ms)) + "\n")
            sys.exit(3)
        (OUT / "readability.txt").write_text("OK\n"); print("readability check: OK (text inside the platform-safe area, read time OK)")
    elif cmd == "render":
        only = sys.argv[3:] or [s[0] for s in SCENES]
        for name, fn, dur in SCENES:
            if name in only: render_scene(name, fn, dur)
        with open(OUT / "list.txt", "w") as fl:
            for name, _, _ in SCENES: fl.write(f"file '{name}.mp4'\n")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(OUT / "list.txt"), "-c", "copy", str(OUT / "silent.mp4")], check=True)
        print("wrote", OUT / "silent.mp4", "look", LOOK, "durations", ",".join(str(d) for _, _, d in SCENES))
        read_checks()
        for scene, msgs in WARN.items():
            for m_ in sorted(msgs): print(f"WARNING {scene}: {m_}")
