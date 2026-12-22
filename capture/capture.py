"""Render the real Wire Room app (local build of origin/main) in headless Chrome, with a drawing
loaded, and take phone-sized screenshots. Tiles come from the local Natural Earth stand-in.
Usage: python3 capture.py out.png [--view lon,lat,zoom] [--click-marker N] [--desktop]"""
import json, sys, time, argparse, pathlib
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).parent
ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--view", default="17.5,51.5,2.9")
ap.add_argument("--fit", default="")  # "w,s,e,n"
ap.add_argument("--click", default="")  # "x,y" css px to tap after load
ap.add_argument("--ann", default=str(HERE / "annotations.json"))
ap.add_argument("--w", type=int, default=393)
ap.add_argument("--h", type=int, default=700)
ap.add_argument("--dsf", type=float, default=2.75)
ap.add_argument("--js", default="")
ap.add_argument("--tap", default="")  # "lon,lat" to tap a marker
args = ap.parse_args()

ann = json.load(open(args.ann))
world = (HERE / "node_modules/world-atlas/countries-110m.json").read_text()

def route(r):
    u = r.request.url
    if u.startswith("https://tiles.openfreemap.org/"):
        import urllib.request
        local = "http://localhost:8788/" + u.split("tiles.openfreemap.org/", 1)[1]
        try:
            with urllib.request.urlopen(local, timeout=20) as resp:
                body = resp.read(); code = resp.status
                ctype = resp.headers.get("content-type", "application/octet-stream")
        except Exception:
            return r.fulfill(status=404, body="")
        return r.fulfill(status=code, body=body, headers={"content-type": ctype, "access-control-allow-origin": "*"})
    if "world-atlas" in u and u.endswith("countries-110m.json"):
        return r.fulfill(status=200, body=world, headers={"content-type": "application/json", "access-control-allow-origin": "*"})
    if u.startswith("http://localhost"):
        return r.continue_()
    return r.abort()

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True,
                          args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"])
    ctx = b.new_context(viewport={"width": args.w, "height": args.h}, device_scale_factor=args.dsf, is_mobile=args.w < 700, has_touch=args.w < 700,
                        user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" if args.w < 700 else None)
    ctx.add_init_script("try{localStorage.setItem('wireroom-welcomed-v3','1');localStorage.setItem('wireroom-welcomed-v4','1');localStorage.setItem('wireroom-theme','dark');localStorage.setItem('wireroom-map-view-v2',JSON.stringify({base:'night',globe:false,terrain:false}));localStorage.setItem('wireroom-annotations-v2'," + json.dumps(json.dumps(ann)) + ");}catch(e){}")
    page = ctx.new_page()
    logs = []
    page.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
    page.route("**/*", route)
    page.goto("http://localhost:8790/?mode=news", wait_until="domcontentloaded")
    page.wait_for_function("window.__wireroomMap && window.__wireroomMap.loaded()", timeout=60000)
    m = "window.__wireroomMap"
    if args.fit:
        w, s, e, n = [float(v) for v in args.fit.split(",")]
        page.evaluate(f"{m}.fitBounds([[{w},{s}],[{e},{n}]],{{padding:20,duration:0}})")
    else:
        lon, lat, z = [float(v) for v in args.view.split(",")]
        page.evaluate(f"{m}.jumpTo({{center:[{lon},{lat}],zoom:{z}}})")
    if args.js:
        page.evaluate(args.js)
    time.sleep(1.5)
    page.wait_for_function(f"{m}.areTilesLoaded() && !{m}.isMoving()", timeout=60000)
    time.sleep(2.5)
    page.evaluate("document.querySelectorAll('.maplibregl-ctrl-attrib').forEach(e=>{e.classList.remove('maplibregl-compact-show');e.removeAttribute('open')})")
    time.sleep(0.5)
    if args.tap:
        lo, la = [float(v) for v in args.tap.split(",")]
        pt = page.evaluate(f"(()=>{{const r={m}.getCanvas().getBoundingClientRect();const p={m}.project([{lo},{la}]);return [p.x+r.left,p.y+r.top]}})()")
        page.mouse.click(pt[0], pt[1])
        time.sleep(2.0)
    if args.click:
        x, y = [float(v) for v in args.click.split(",")]
        page.mouse.click(x, y)
        time.sleep(2.0)
    page.screenshot(path=args.out)
    print("zoom", page.evaluate(f"{m}.getZoom()"), "center", page.evaluate(f"{m}.getCenter()"))
    errs = [l for l in logs if l.startswith("error")]
    print("console errors:", len(errs)); [print(" ", e[:200]) for e in errs[:6]]
    b.close()
