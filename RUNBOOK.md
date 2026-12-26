# Wire Room daily post: runbook (set up Dec 9, 2026, at Jango's request)

The daily scheduled task follows this file top to bottom. Jango (owner of Wire Room) is not a programmer and
is usually on his phone. He asked for this to run every morning without him, posting only after an
independent fact-check passes.

Posting order (Jango, Dec 9): Wire Room map post FIRST, then the Discord take, then the video (Claude's own
soundtrack, no TikTok music step) on TikTok, Instagram, YouTube Shorts, X and Bluesky.

## 0. Setup (every run; the workspace starts empty)
```
cd /home/claude && git clone -b daily-kit https://github.com/wireroomapp/wireroom daily   # or: git -C daily pull
bash daily/setup.sh && bash daily/setup.sh serve
```
- Don't pipe `setup.sh serve` into tail or another command: its background servers keep the pipe open and the call hangs
  until it times out (Dec 21, 10 minutes lost).
- Leave a trace right away (weekly review, Dec 20: Dec 13, 15 and 16 left no log at all, so nobody can tell whether
  the run started): write `daily/log/<YYYY-MM-DD>.md` with one line, `# <date>: run started <HH:MM> UTC (if this is
  all there is, the run stopped early)`, then commit and push it (step 9's commands, message `daily: <date> started`).
  Step 9 replaces the file.
- If the clone fails for access, call the add_repo tool (owner `wireroomapp`, repo `wireroom`, access `push`) and retry.
  Do the same if a `git push` to daily-kit or drawings is refused (403/permission): add_repo with access `push`, then
  push again with `git -c push.negotiate=true push origin daily-kit`. Scheduled tasks can't carry repo access
  themselves, so this call is how a run gets push access.
- Keep everything under /home/claude: Claude in Chrome can only upload files from there (max 3.8 MB per upload).
- Story folder for today: `/home/claude/daily/stories/<YYYY-MM-DD>-<slug>/` (copy the example's story.json as a template;
  it predates the Dec 11 read-time and safe-area checks, so copy its structure, not its text lengths).

## 1. Pick the story (15-25 min)
0. Jango's pick (Dec 21): if `stories/<today>-*/PICKED.md` exists, Jango chose that story. Skip the news search and
   scoring, but still check Wire Room Community so it isn't a duplicate. Read PICKED.md and do its re-checks. Update
   story.json only by attributing anything new or deleting what changed. Then rebuild with step 2's commands (out/
   isn't in git), run QC and post as usual. Every rule still applies: no post without a QC PASS. If the story no longer
   holds up, do a normal pick and tell Jango why. Log "Jango's pick" in place of the scores.
1. Read what's been posted recently so you don't repeat it:
   - `ls daily/log/` and read the last 7 logs.
   - Recent Wire Room posts: WebFetch
     `https://beaafqeisqrxqhiuelit.supabase.co/rest/v1/posts?select=id,kind,title,created_at&order=created_at.desc&limit=10&apikey=sb_publishable_MQyfZ3wd_JTLK3PpyXyZrw_yZgwUrCP`
   - Today's Wire Room AI Brief: `~/wr-main/data/briefs.json` (newest entry) is a good starting list.
2. Search the last 24 hours of geopolitics news (several searches: conflicts, strikes, diplomacy, elections, sanctions, maritime, by region). Collect 4-6 candidates.
3. Score each 1-5 on: reach (how many major outlets carry it; is it trending), map-ability (named places, distances, movement), a clear arc (warned then hit; claim vs. reality; who says what; a timeline), freshness (new in the last 24 h, not a repeat of the last 3 days unless there is a major new development), sourcing (at least 2 independent reputable outlets agree on the core facts), and audience fit (geopolitics/OSINT/news followers likely to follow Wire Room).
   Avoid: stories whose core facts are only one side's unverified claims; graphic content; stories about private individuals.
4. Pick the top one. Write the scores and the reason in the log (step 9).

## 2. Research and write story.json (30-45 min)
- Every fact must come from an article you opened (WebFetch) today, and match its text. Prefer wire reporting (Reuters, AP, AFP) and named officials. When outlets disagree (numbers, weapon types, timing), say so or use the cautious version, and note it in `notes` in story.json.
- Frame it as a timeline or a changing narrative. Cut tangents.
- Map (`map` section):
  - markers at the real locations (look coordinates up; say where they came from in `notes`). Labels <= 60 chars so they fit on a phone.
  - 2-4 source pins per marker (`pins`: url, exact headline, outlet, date).
  - facts not tied to one place go in ONE note starting "Overview (not a location):", placed ON LAND, never over water. <= 500 chars.
  - `view` [lon, lat, zoom] and `tap` (the marker to show tapped in the end card).
- Video (`video` section): hook (title <= ~55 chars, sub <= ~11 words, note), **3-4 timeline steps** (chip, text about 14 words / ~90 chars, source, markers to show), closing only if it adds a needed fact or qualifier, end card. **Total 35-45 s.**
  SHORTER VIDEOS (Jango, Dec 20: "make the videos shorter and optimize for growth and wireroom traffic"). Most viewers
  leave in the first 10-15 s, and 0-2.6% watched to the end of the old 50-57 s videos. Fewer steps, NOT fewer words per
  step: the read-time rule stays. Pick the 3-4 steps that carry the story; facts that don't fit go in the map note,
  captions and Discord. Never drop a qualifier or the other side's response to save time.
  The template has 6 steps and a closing: copy its structure, not its length. `render.py stills` fails above 45 s.
  Read time (Jango's rule, about 3 words per second): a 5.2 s step holds ~14 words. Need more? Set that step's `"duration"`,
  keeping the whole video <= 45 s. `render.py stills` checks this, the safe area and marker labels for you (below). `theme` "auto" (rotates tension/briefing/frontline/signal by date) unless the mood clearly calls for one.
- Look (Jango, Dec 21: "change the look of the videos to match that aesthetic. Lets try that for the week"): videos dated
  Dec 22-28 use the "night" look (blue map, deep space with light streaks behind the map, Encode Sans titles), which matches the app's
  Night look (Jango, Dec 21, replacing the silver "softclub" look before it was used). `video/looks.json` picks it by
  the story's date, so do nothing; `stills` prints which look it used. From Dec 29 it goes back to "classic" unless Jango
  says to keep it (then extend the dates in looks.json). It changes colors, background and title type only. Never change
  words, marker meanings (red = harm) or sourcing for style, and don't use playful effects on stories where people were hurt.
- Weekly review, Dec 27: compare night-look videos with the classic ones (Dec 17-21) on % who stayed to watch, average watch
  time, and Wire Room visits outside the posting hour. Say plainly that length also changed on Dec 20 and topics differ, so
  the look can't be credited or blamed alone. Ask Jango: keep, adjust or go back?
- Wire Room traffic (Dec 20): every map scene now shows a small "wireroom.onrender.com" tag at the bottom-left of the
  map (bottom-right until Dec 21, when TikTok's avatar covered it), because links can't be tapped in TikTok captions or Shorts descriptions and few viewers reach the end card.
  Keep markers and labels clear of it (`stills` fails if one sits under it; base-map names there are skipped).
  captions.py now puts the link line right under the first line on TikTok, Instagram and YouTube. Never write "tap the
  link" or "click below" there (PLATFORMS.md "Where people can actually tap our link").
- Monetization note (Jango, Dec 20: he wants these accounts to earn for Wire Room once big enough): TikTok's Creator
  Rewards pays only for videos of at least 1 minute, and needs 10,000 followers and 100,000 views in 30 days. When
  TikTok passes about 8,000 followers, tell Jango so he can decide on 61 s+ TikTok versions. YouTube Shorts has no length rule.
- Hook (weekly review, Dec 20; early signal from 3 Shorts, and topic is mixed in): lead with who was hurt or what was
  lost, then who says what, and keep the hook scene near 5 s. Golan ("4 UN peacekeepers killed. Israel says its shell
  missed by about 1.3 km.", 5.2 s): 71% stayed, 0:32 watched on average. Crimean Bridge (6.4 s) and Romania ships
  (6.2 s), which led with a place or an object: 62% and 59% stayed, 0:18 and 0:19 watched. Viewers leave mostly in the
  first 10-15 seconds. The read-time check and every qualifier still come first: cut words, never "says" or "about".
- How a Short spreads (Jango, Dec 21, from a video on Shorts growth that quotes YouTube's Shorts lead Todd Sherman):
  - YouTube first shows each Short to a small test audience. If those viewers watch instead of swiping away, YouTube
    shows it to more people; if they swipe, views taper off. Each Short is judged on its own. There is no account-wide
    "view jail": a weak Short doesn't hold back the next one, and one Short that people watch can pass any plateau.
  - Our last three Shorts all stopped at 1.3-1.4K views (Dec 17-19), so they stalled at the test-audience stage. The
    first 1-2 seconds of the hook decide that.
  - To get past viewers who already follow the topic (the ~10K step), write for someone who doesn't follow
    geopolitics: plain words, the person or the loss first, then why it matters. Say who any group or leader is
    before using their name in the hook.
  - Endings cost completion: never end with "thanks for watching", "subscribe", "follow for more" or anything like
    them. Stop soon after the last fact so the video loops.
  - Originality: YouTube holds back and demonetizes mass-produced, repetitive AI videos and reposts. Every video must
    be our own work for that story: its own research, sources, map, text and soundtrack. Never use another creator's
    footage, clips or audio, never re-upload an old video, and never fill a previous day's wording in as a template.
  - Accuracy and qualifiers still come before all of this.
- Who has to see it (Jango, Dec 21: apply the launch-post lessons). Before writing captions, name one specific audience in
  the log ("Filipino workers' families and Gulf news watchers", not "everyone"). Then write for who is on each app:
  - TikTok, Instagram, YouTube: people new to the story. Plain words, the person or the loss first (hook rules above).
  - X, Bluesky, Discord: OSINT and conflict watchers. Lead with what is confirmed, what is only claimed, and who says so,
    then what the map lets them check. Same facts and same qualifiers everywhere; only the angle changes.
  - Show the tool, not an ad: when it fits, say what the map does ("each marker opens its sources"). Only features the
    live app has. No hype, no invented users or numbers.
  - Views don't count as success by themselves. Reach that brings no visits is worth little (Dec 17-19: about 4,900
    YouTube and TikTok views, 4 visits at most).
  - Never buy views, engagement or creator posts, never ask anyone to post copy-paste text, and never post as if Wire
    Room were a neutral third party. X requires a label on paid posts and on posts by people with a stake in the brand.
- Captions (`captions`), Discord take (`discord`), Wire Room post title/caption (`post`). Use `{LINK}` where the platform link goes. Hashtags: see PLATFORMS.md (limits are enforced by captions.py).
- Build and look:
```
K=/home/claude/daily; D=$K/stories/<folder>
python3 $K/wr/annotate.py $D
python3 $K/capture/capture.py $D/end_map.png --ann $D/out/annotations.json --view LON,LAT,ZOOM
python3 $K/capture/capture.py $D/end_tap.png --ann $D/out/annotations.json --view LON,LAT,ZOOM --tap LON,LAT
python3 $K/video/render.py $D stills      # then Read $D/out/contact_safe.jpg and $D/end_map.png (exit 3 = fix list below)
python3 $K/wr/captions.py $D 00000000-0000-0000-0000-000000000000   # limits at the real 36-char id length (Dec 11)
```
  Every caption must pass that check BEFORE QC, so nothing has to be re-worded after the fact-check (Jango, Dec 11:
  respect every platform limit). Keep all video text inside the safe area in PLATFORMS.md ("Where each app covers the video").
  `render.py stills` prints "READABILITY CHECK FAILED" and exits 3 (list also in out/readability.txt) when any text ends
  outside the platform-safe area, needs more read time than its scene, a marker label is cut by the map edge or the
  timeline header, or the video runs past 45 s, or a marker sits under the site tag. Fix story.json (shorter text, a step `"duration"`, the view or a marker's
  `"dy"`) and run stills again until it says OK. contact_safe.jpg shows the safe area in magenta; text must sit inside it.
  Check on the phone capture: no label off-screen, no label overlap, note on land and fully visible. Fix and re-capture.
  Set `endcard.focus_a` (markers + note) in device pixels of the 1081x1925 capture.
  ONE end card (Jango, Dec 21): the video ends on the map with "Every claim and its source, on one map." and the
  wireroom.onrender.com pill (3.8 s), then loops. No second card, no "follow"/"subscribe" line. Still take end_tap.png:
  QC uses it to check the sources panel. (`"cards": 2` plus `focus_b` brings back the tapped-sources card; don't use it
  without Jango's OK.)
- Pre-QC self-check (weekly review, Dec 20). Of 31 blocker/fix issues the checkers raised Dec 10-12 and Dec 17-19, 24
  were wording/sourcing, 4 visual, 2 one-link and 1 a stale render. Go through this list on story.json (every text: labels, note, video,
  captions, Discord, Wire Room caption) before starting QC. It doesn't replace QC; it stops the repeat failures.
  1. Credit: each bracketed source covers EVERY fact in its sentence. A statement (UN, ministry) is credited to the
     outlet that quotes it directly, and that outlet is pinned. (Dec 10, Dec 17, Dec 19)
  2. Quote marks only around words the source itself puts in quotes; a wire paraphrase is not a quote. Titles exact
     ("envoy in London", not "top diplomat"). (Dec 11)
  3. Dates and order: every date checked against the article (event date, not publish date). Words like "then",
     "hours later", "same day", "first" and the order of the steps only when two outlets give the times. (Dec 11, Dec 12 x3)
  4. Numbers: newest figure, attributed ("officials say"); if outlets differ, the cautious one or say so. (Dec 12, Dec 17)
  5. Keep conditions and qualifiers: a threat keeps its "if ...", a claim keeps "says"/"could not be verified". (Dec 11)
  6. Context the checkers asked for: did the other side respond (denial, repair pledge, "no comment")? Was the damage
     already there in earlier images? (Dec 12, Dec 18)
  7. Pins: each pin's headline matches a fresh copy of the page (WebFetch can serve stale copies). (Dec 12)
  8. One link: no URLs anywhere except `{LINK}`; Discord's Sources line names outlets. captions.py now fails otherwise.
  9. Don't add a new fact while fixing a nit between checks; delete or attribute instead. (Dec 17)

## 3. Independent fact-check (QC) - REQUIRED before anything is posted
Spawn a separate agent (Agent tool, subagent_type general-purpose) with the prompt in `QC.md`, filled in with today's
paths. It has not seen your research. It must return PASS or FAIL with a list of issues.
Finish rendering the video (step 4) BEFORE starting the agent, or it checks old files (Dec 17).
- FAIL: fix every blocker and fix-level issue, rebuild (step 2 commands), and run QC again with a NEW agent.
- Second check FAILs (any issue, factual or visual): fix everything it lists, rebuild, and run ONE third check with a
  NEW agent that verifies the fixes and re-checks the whole post (tell it what the earlier checks raised). Post only
  if the third check PASSes (Jango, Dec 12, 2026: "Add a 3rd check to check fixes if any occur").
- Third check FAILs: do not post anything. Go to "If something fails" below.

## 4. Video
`bash /home/claude/daily/make_video.sh $D` -> `$D/out/wireroom-<slug>-<date>.mp4` (full) and `...-upload.mp4` (< 3.8 MB, used for every browser upload). Look at the check frames it prints. Only one video exists now (with Claude's soundtrack).

## 5-7. Post with a fresh helper (Jango, Dec 19, 2026)
Posting here re-reads the whole morning at every browser step, so a NEW agent does it with only the finished files.
Order stays: Wire Room, Discord, TikTok, Instagram, YouTube Shorts, X, Bluesky.
1. Only after QC returned PASS, and after any last nit fixes and rebuilds, lock the approved files:
   `cd $D && sha256sum story.json out/inject.js out/*-upload.mp4 > out/qc_passed.sha256`
   Never write this file without a PASS. Change nothing in the story folder afterwards.
2. Spawn ONE general-purpose agent (Agent tool, `model: "sonnet"`, `run_in_background: false`, so this run waits for it)
   with the prompt in `POSTER.md`, paths filled in. Don't paste in research, logs or sources. Don't post anything while it runs.
   Sonnet is for this step only, to save usage (Jango, Dec 25). Never set `model` on the fact-check agents in step 3: they
   stay on this run's own model. If the tool refuses "sonnet", leave `model` out. Name the helper's model in the log's
   Usage section.
3. When it returns, read `$D/out/post_status.md` and use its links for steps 8 and 9.
   - "NO CHROME TOOLS", or it stopped partway for a reason other than a rule, a failed file check or Chrome being
     unreachable: finish ONLY the platforms not marked "posted" or "skipped" from this run, the old way, following
     PLATFORMS.md. For any marked "clicking", check the profile first. Say in the log that the helper didn't finish and why.
   - File check failed: post nothing until you know why. If the approved files changed, they need a new QC PASS.
   - "CHROME UNREACHABLE": use the Mailbox fallback ("If something fails" below).
   - A caption limit failed: don't reword approved text without a new check; report what was and wasn't posted.

## 8. Report to Jango
Send ONE short message (SendUserMessage) with: the story and why it was picked, the QC result, links to every post
(Wire Room /p/ link, Discord thread, TikTok, Instagram, YouTube, X, Bluesky), the soundtrack theme, and anything held or skipped.
Attach the full video with SendUserFile.

## 8b. One creator message for Jango to send (Jango, Dec 21; optional, never delays posting)
Only after posting is finished. At most 2 a week, one per run, and only on a real match. No match = say nothing.
1. Read `outreach/CREATORS.md` and the last 7 logs. Skip `sent`, `replied`, `no thanks`, `don't contact`, and anyone
   `suggested` in the last 30 days.
2. With at most 3 web calls, check whether one of them published something on TODAY'S story in the last 3 days. Open the
   page; don't guess from a title.
3. If so, add to the step 8 report: the creator, their video or post (link), where to send it, and a message under 60 words,
   ready to copy. It names what they covered, says Wire Room mapped the same story with every source on it, offers it free
   to use with credit, and asks for honest feedback. Link: `https://wireroom.onrender.com/p/<post id>?ref=creator`. The map is
   already drawn when they open it (live since Dec 21), so no "press Show on the map" instruction is needed.
   - Say "mapped the same story", never "made from your video": it wasn't. Say it's an early, free tool.
   - If the status is `unknown`, tell Jango to check his old messages first, since he may have written them in November.
   - End with: "Reply 'sent' here once you send it."
4. Set the status to `suggested <date>`. If Jango replies "sent", set `sent <date>`, commit and push.
NEVER send it, and never follow, like or comment. Jango sends it.

## 9. Log (always, even on failure)
Write `daily/log/<YYYY-MM-DD>.md` (first line under the title: `Run: started HH:MM UTC, finished HH:MM UTC, N min`, with the
start time from step 0's line; then candidates + scores, pick + reason, QC verdicts, post ids/links, theme, problems),
copy the story folder's `story.json` into `daily/stories/<folder>/` (outputs are git-ignored), then do the token total below, then:
`git -C /home/claude/daily add -A && git -C /home/claude/daily commit -m "daily: <date> <slug>" && git -C /home/claude/daily push origin daily-kit`
If the Projects tool is available, also write `claude/wire-room-<slug>-<YYYY-MM-DD>.md` there (same content).

Token total (Jango, Dec 19, 2026; before the commit): run the `explain-usage` skill once with the Skill tool. Use only its
numbers; skip its chart and don't message Jango about it. Add a "## Usage" section to the log: total tokens (input + cache
write + cache read + output), each of those four numbers, the number of requests, the biggest groups with their percent,
whether the posting helper finished the job, and whether the total appears to include the helper and fact-check agents.
Baseline: Dec 19 was about 27 million tokens with posting done in the main run (counted from that session's own log, so
the method may differ). If the skill isn't available or gives no numbers, write "not available"; never estimate.

## Weekly review: extra checks (Jango, Dec 21; the weekly reviewer does these too)
Add these to log/weekly-<date>.md and to the short message:
1. Lead with people, not views: visits outside the posting hour, new Community accounts, and Community posts by anyone
   other than @jangofett. Views come after. For people who came back, read the GoatCounter
   events `visit/returning` and `visit/first` (each counted at most once a day per browser; src/analytics.js on main). They
   count browsers, not named people. Jango turned counting off on his PC and phone browsers (confirmed Dec 21), so
   visits before that may include him. Apps' built-in browsers (Instagram, TikTok) are separate and can still count him.
   Working target (a rough goal, not an industry figure): 25 people using Wire Room every week.
2. Views to visits: for each post, visits outside the posting hour per 1,000 views, by platform. Name the platform that
   brings people, even if its views are small. Say when the numbers are too small to compare.
3. Audience: did the audience named in each daily log match who watched (TikTok countries and searches, YouTube traffic)?
4. Creator messages: how many suggested, sent, replied, and visits tagged `creator`. If 2 or more are waiting to be sent, say
   so once. Fix statuses in outreach/CREATORS.md only from what Jango said. Propose new creators; don't contact them.
5. Launch readiness. A one-day launch (demo video, posts on every account, Jango's own network) only pays off once visitors
   have a reason to stay. Check each and report "done", "not done" or "can't tell", never from memory:
   - Google News searches are off on the live site (`main`, lib/feeds.mjs: any news.google.com query still running = not done)
   - a shared /p/ link opens with the map already drawn (built Dec 21, PR #23: open one to confirm it still works)
   - the YouTube channel has a clickable link to Wire Room
   - the backend no longer sleeps (paid Render plan; ask Jango)
   - a ~45 s demo exists of Jango turning a breaking story into a sourced map
   - at least 3 creators have been messaged
   Recommend a launch date only when all are done, and avoid a day dominated by one huge story. Jango decides.
6. Best candidate: name the week's one post whose map best shows what the tool does, for the demo and the pitch deck.
Don't recommend paid views or a launch agency unless Jango asks: the money isn't there and views aren't users.

## If something fails
- QC fails three times (see step 3), or a fact can't be pinned down: post nothing. Send Jango the QC report, the video and the captions, and ask him.
- Claude in Chrome unreachable (Jango's computer asleep/off; his Wi-Fi adapter sometimes drops): finish steps 1-4, put the drawing in the mailbox (PLATFORMS.md "Mailbox"), and send Jango the mailbox link, the video, and all captions so he can post from his phone. Don't loop retrying; try Chrome twice, a few minutes apart.
- Any caption package sent to Jango before the Wire Room post exists (held OR mailbox): build it with
  `captions.py $D POST-ID-HERE`, so out/package.md starts with "NOT READY TO POST", and put this line first in the
  message: "These captions have a placeholder link. Publish the map, then reply here with its link and I'll send
  finished captions." On Dec 10 a held package was posted by hand with POST-ID-HERE still in it: the link is dead on
  TikTok, Instagram, X and Bluesky (seen by the weekly review). If Jango replies with the link, re-run captions.py with
  the real id and send the finished package.md.
- Logged out of a site: never type passwords or codes. Skip that platform and tell Jango.
- A duplicate went up: delete the extra one (Wire Room: keep the map post; see the confirm-dialog note in PLATFORMS.md) and report it.

## Standing rules (Jango)
- Every claim must match the cited article's text. No speculation presented as fact; opinion only in Discord's "My take", labeled.
- One link per platform: `https://wireroom.onrender.com/p/<post id>?ref=<platform>` (tiktok, instagram, youtube, x, bluesky, discord; `creator` only in a step 8b message Jango sends). Never share `?drawing=` links.
- Never merge to `main` or touch Render. Only push to the `daily-kit` and `drawings` branches.
- Allowed public actions in this task: the QC-passed daily post on Wire Room, Discord #daily-takes, TikTok, Instagram, YouTube, X and Bluesky. Nothing else (no DMs, follows, replies to others, likes, profile or account changes).
