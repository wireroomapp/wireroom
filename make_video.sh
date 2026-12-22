#!/usr/bin/env bash
# Render the full video with its soundtrack, plus a <3.8 MB copy for browser uploads.
# Usage: bash make_video.sh STORY_DIR
# Output: STORY_DIR/out/wireroom-<slug>-<date>.mp4 (1080x1920, music) and ...-upload.mp4 (720x1280, ~3.5 MB)
set -euo pipefail
KIT=$(cd "$(dirname "$0")" && pwd)
STORY=$(cd "$1" && pwd); OUT="$STORY/out"
read -r SLUG DATE THEME < <(python3 -c "import json;s=json.load(open('$STORY/story.json'));print(s['slug'],s['date'],s['video'].get('theme','auto'))")
NAME="wireroom-$SLUG-$DATE"
python3 "$KIT/video/render.py" "$STORY" render
DUR=$(python3 "$KIT/video/render.py" "$STORY" durations)
python3 "$KIT/sound/soundtrack.py" "$OUT/track.wav" --scenes "$DUR" --theme "$THEME" --date "$DATE"
ffmpeg -y -loglevel error -i "$OUT/track.wav" -af loudnorm=I=-14:TP=-1.5:LRA=9 -ar 48000 "$OUT/track_norm.wav"
ffmpeg -y -loglevel error -i "$OUT/silent.mp4" -i "$OUT/track_norm.wav" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest "$OUT/$NAME.mp4"
SECS=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT/$NAME.mp4")
VK=$(python3 -c "print(int(3.45e6*8/float('$SECS')/1000) - 64)")
cd "$OUT"
# The encoder can overshoot the target on short, calm videos (Dec 21 test: 38 s came out 3.9 MB), so re-encode lower
# until the copy is safely under the 3.8 MB upload limit.
for TRY in 1 2 3 4; do
  ffmpeg -y -loglevel error -i "$NAME.mp4" -vf scale=720:1280 -c:v libx264 -preset veryfast -b:v ${VK}k -pass 1 -passlogfile "$OUT/x264pass" -an -f mp4 /dev/null
  ffmpeg -y -loglevel error -i "$NAME.mp4" -vf scale=720:1280 -c:v libx264 -preset veryfast -b:v ${VK}k -pass 2 -passlogfile "$OUT/x264pass" -c:a aac -b:a 64k "$NAME-upload.mp4"
  SZ=$(stat -c %s "$NAME-upload.mp4")
  [ "$SZ" -lt 3700000 ] && break
  echo "upload copy $SZ bytes at ${VK}k: too big, re-encoding at a lower bitrate"
  VK=$(python3 -c "print(int($VK * 3.35e6 / $SZ))")
done
ls -la "$OUT/$NAME.mp4" "$OUT/$NAME-upload.mp4"
python3 -c "import os,sys; s=os.path.getsize('$OUT/$NAME-upload.mp4'); print('upload copy', s, 'bytes', 'OK' if s < 3.8e6 else 'TOO BIG (>3.8 MB): lower the bitrate'); sys.exit(0 if s < 3.8e6 else 1)"
for t in 1 $(python3 -c "print(int(float('$SECS')/2))") $(python3 -c "print(int(float('$SECS'))-3)"); do
  ffmpeg -y -loglevel error -ss "$t" -i "$OUT/$NAME.mp4" -frames:v 1 -vf scale=270:480 "$OUT/check_$t.jpg"
done
ffmpeg -i "$OUT/$NAME.mp4" -af volumedetect -vn -f null - 2>&1 | grep -E "mean_volume|max_volume"
echo "theme: $(python3 "$KIT/sound/soundtrack.py" --help >/dev/null; python3 -c "import datetime,sys; sys.path.insert(0,'$KIT/sound'); import soundtrack as s; print(s.theme_for(datetime.date.fromisoformat('$DATE')) if '$THEME'=='auto' else '$THEME')")"
