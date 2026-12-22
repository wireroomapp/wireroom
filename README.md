# Wire Room daily post kit (branch `daily-kit`)

Tools and instructions for the daily Wire Room post. This branch holds tools and logs only; Render deploys from
`main`, so nothing here changes the live site.

- `RUNBOOK.md`: the daily procedure (pick a story, build the map, fact-check, post, report, log).
- `QC.md`: the prompt for the independent fact-check agent.
- `POSTER.md`: the prompt for the helper agent that does the posting.
- `PLATFORMS.md`: how to post on Wire Room, Discord, TikTok, Instagram, YouTube, X and Bluesky; hashtag limits.
- `outreach/CREATORS.md`: creators to message, with status. Jango sends; agents only draft (RUNBOOK step 8b).
- `setup.sh`: one-time setup in a fresh workspace (map data, app build); `setup.sh serve` starts the capture servers.
- `wr/annotate.py`: story.json -> Wire Room drawing (+ checks, browser inject script, mailbox file).
- `wr/captions.py`: story.json + post id -> every platform's text, with limit checks.
- `video/render.py`: story.json -> 1080x1920 video scenes. `make_video.sh`: full video + soundtrack + upload copy.
- `sound/soundtrack.py`: four original synthesized themes (tension, briefing, frontline, signal), rotated by date.
- `capture/`: screenshots of the real app (local tile stand-in, since the tile servers are blocked in the workspace).
- `examples/2026-12-09-kingdom-tower/story.json`: a complete worked example (the Dec 9 post).
- `stories/`, `log/`: each day's story.json and run log.
