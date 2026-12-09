#!/usr/bin/env bash
# One-time setup for a fresh workspace (safe to re-run). Takes about 3-6 minutes the first time.
#   bash setup.sh            downloads map data, builds the Wire Room app from main, checks tools
#   bash setup.sh serve      (re)starts the local tile server (8788) and the app build (8790) for capture.py
set -euo pipefail
KIT=$(cd "$(dirname "$0")" && pwd)
DATA=${WR_DATA:-$HOME/wr-data}
WR=${WR_MAIN:-$HOME/wr-main}
NE=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson

serve() {
  pkill -f "tileserver.mjs" 2>/dev/null || true
  pkill -f "http.server 8790" 2>/dev/null || true
  (cd "$KIT/capture" && nohup node tileserver.mjs >/tmp/wr-tiles.log 2>&1 &)
  (nohup python3 -m http.server 8790 --directory "$WR/dist" >/tmp/wr-dist.log 2>&1 &)
  for i in $(seq 1 60); do
    if curl -s -o /dev/null http://localhost:8788/planet && curl -s -o /dev/null http://localhost:8790/; then echo "servers up (tiles 8788, app 8790)"; return 0; fi
    sleep 1
  done
  echo "servers did not start; see /tmp/wr-tiles.log /tmp/wr-dist.log"; return 1
}

if [ "${1:-}" = "serve" ]; then serve; exit 0; fi

echo "== tools"
command -v ffmpeg >/dev/null || { apt-get update -qq && apt-get install -y -qq ffmpeg; }
[ -f /usr/share/fonts/opentype/inter/Inter-Bold.otf ] || { apt-get update -qq && apt-get install -y -qq fonts-inter; }
python3 -c "import PIL, numpy, scipy" 2>/dev/null || pip install -q --break-system-packages pillow numpy scipy
python3 -c "import playwright" 2>/dev/null || pip install -q --break-system-packages playwright
[ -x /usr/bin/google-chrome ] || echo "WARNING: /usr/bin/google-chrome missing; capture.py needs it (edit executable_path or run: python3 -m playwright install chromium)"

echo "== map data -> $DATA"
mkdir -p "$DATA"
for f in ne_10m_admin_0_countries ne_10m_urban_areas ne_10m_roads ne_10m_admin_1_states_provinces; do
  [ -s "$DATA/$f.geojson" ] || curl -fsSL --retry 3 -o "$DATA/$f.geojson" "$NE/$f.geojson"
done
cd "$KIT/capture"
for f in ne_10m_geography_marine_polys ne_10m_populated_places_simple ne_50m_admin_0_boundary_lines_land ne_50m_admin_0_countries ne_50m_lakes ne_50m_ocean; do
  [ -s "$f.geojson" ] || curl -fsSL --retry 3 -o "$f.geojson" "$NE/$f.geojson"
done
if [ ! -d "fonts/Noto Sans Bold" ]; then
  curl -fsSL --retry 3 -o /tmp/omt-fonts.zip https://github.com/openmaptiles/fonts/releases/download/v2.0/v2.0.zip
  unzip -q -o /tmp/omt-fonts.zip "Noto Sans Regular/*" "Noto Sans Bold/*" "Noto Sans Italic/*" -d fonts
fi
[ -d node_modules/geojson-vt ] || npm ci --silent --no-audit --no-fund

echo "== Wire Room app (main) -> $WR"
if [ -d "$WR/.git" ]; then git -C "$WR" fetch -q origin main && git -C "$WR" checkout -q --detach origin/main
else git clone -q --depth 1 https://github.com/wireroomapp/wireroom "$WR"; fi
cd "$WR"
[ -d node_modules ] || npm ci --silent --no-audit --no-fund
npx vite build --logLevel error
echo "== done. Next: bash $KIT/setup.sh serve"
