# Post the Kaliningrad story (Dec 11, 2026) — fact-check PASSED

Jango asked for this post on Dec 11. A separate fact-check agent passed it (second check, after fixes).
Do NOT change any wording: story.json is the checked text. Follow /home/claude/daily/PLATFORMS.md for each site.

Files (this folder, after `git -C /home/claude/daily pull` or a fresh clone of the daily-kit branch into /home/claude/daily):
- wireroom-kaliningrad-2026-12-11-upload.mp4  (3.6 MB, the video for every platform; it must stay under /home/claude for Chrome uploads)
- inject.js  (paste into javascript_tool on wireroom.onrender.com: backs up Jango's drawing, loads this map)
- Story/captions source: /home/claude/daily/stories/2026-12-11-kaliningrad/story.json

Order (Jango's rule): Wire Room first, then Discord #daily-takes, then TikTok, Instagram, YouTube Shorts, X (@WireRoomHQ), Bluesky.

1. Wire Room: open https://wireroom.onrender.com/ , check Feeds -> Community for an existing Kaliningrad post today (if there is one, use its id and don't post again).
   Paste inject.js via javascript_tool, reload. Feeds -> Community -> New post -> Map. The form should say 3 markers, 1 note.
   Title: Is something brewing in Kaliningrad? What's confirmed, and what isn't
   Caption: story.json -> post.caption.  Countries: Russia, Lithuania, Poland (only those listed in the select).
   Publish; the URL becomes ?post=<id>.
2. Captions with the real id:  python3 /home/claude/daily/wr/captions.py /home/claude/daily/stories/2026-12-11-kaliningrad <POST_ID>
   -> stories/2026-12-11-kaliningrad/out/captions/{discord_title,discord,tiktok,instagram,youtube_title,youtube,x,bluesky}.txt
3. Discord #daily-takes (https://discord.com/channels/1577055807034368061/1577067651967221882): New Post, title + body from the files.
4. TikTok, Instagram, YouTube Shorts, X, Bluesky: upload the mp4 above and paste that platform's caption file (one link each).
   Screenshot before every final Post click. A platform that fails twice: skip it and say so.

Rules: no other public actions (no DMs, follows, likes, replies, profile changes). Never type passwords or codes; if logged out, skip and tell Jango.
Never share a ?drawing= link publicly. Do NOT post the Kyiv embassy story (it failed its fact-check twice) unless Jango says so himself.
Afterwards: tell Jango every post link, and append them to /home/claude/daily/log/2026-12-11-kaliningrad.md (commit + push to daily-kit).
