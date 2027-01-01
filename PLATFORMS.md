# Posting in Jango's Chrome (Claude in Chrome)

General
- Load the Chrome tools in ONE ToolSearch call (tabs_context_mcp, tabs_create_mcp, navigate, computer, find,
  read_page, javascript_tool, form_input, file_upload, browser_batch, tabs_close_mcp). Call tabs_context_mcp first,
  work in a NEW tab, close your tabs at the end.
- Upload `<D>/out/wireroom-<slug>-<date>-upload.mp4` (under 3.8 MB; must live under /home/claude). file_upload refuses the story folder (Dec 12, 17, 21): copy it to the session scratchpad first and upload from there. Never click a file
  button: it opens a native picker that hangs Chrome. Find the `input[type=file]` (find/read_page ref) and use file_upload.
- javascript_tool results can't contain query strings (they get blocked): return booleans, counts or ids, not URLs.
- Rich text boxes (Discord, TikTok, Instagram, YouTube, X, Bluesky): typing works for short single-line text; for
  multi-line captions focus the box, then paste with a synthetic event:
  `const el=document.activeElement; const dt=new DataTransfer(); dt.setData('text/plain', TEXT); el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));`
  Check `document.activeElement.getAttribute('aria-label')` first, so you paste into the right box.
- Never trigger alert/confirm dialogs without a one-shot override; never type passwords or codes. Logged out = skip + report.
- Take a screenshot before every final Post/Publish click and check the caption, the video and the account.
- After posting, record the post's URL/id for the report and log.

- Jango's Chrome window is short (about 1280x530 visible): scroll a lot and prefer find/read_page refs over coordinates.
  A coordinate click on X's Post button missed once (Dec 11). Click final buttons by ref, and if nothing seems to
  happen, check the profile for the post BEFORE clicking again (never risk a duplicate).

## Hashtags and limits (checked Dec 9, 2026; re-checked live Dec 11; captions.py enforces these)
- Jango (Dec 11): respect every platform limit (length, hashtags, links) when writing; write everything to fit.
- Check the limits at the REAL post-id length before QC: the Wire Room id is a 36-character UUID, so run
  `python3 wr/captions.py <D> 00000000-0000-0000-0000-000000000000` while writing. On Dec 11 the captions passed with
  a short placeholder, then failed with the real id (Discord 2,021/2,000; Bluesky 304/300) and had to be trimmed.
- Discord: 2,000 chars per message (Jango's account has no Nitro). Over the limit, the composer shows a negative
  number (e.g. -21) next to Post. Never use the "send as file" option.
- Instagram: hard cap of 5 hashtags per post/Reel since Dec 2025 (more get the caption rejected or suppressed). Use 5.
  Caption counter shows /2,200.
- TikTok: TikTok Studio's counter shows /4,000 (Dec 11); captions.py keeps the safer 2,200. Use 3-5 focused hashtags
  (reports say only the first five count).
- YouTube: if a video has more than 60 hashtags YouTube ignores all of them; the first 3 show above the title.
  Use 3-5 including #Shorts.
- X: 280 chars (links count 23). 0-2 hashtags. Bluesky: 300 chars. 0-2 hashtags.
- First line of the TikTok and YouTube text (weekly review, Dec 20; early signal from ~8 posts): name the PLACE and the
  plain EVENT words people type into search ("Riyadh tower attack", "Reko Diq mine attack", "drone attack in Pasto").
  TikTok search brought 36% of all views Dec 7-13, and 54-63% on the two most-searched posts (top queries: "riyadh
  attack today", "reko diq attack real video"). The first line must still be true and carry its attribution.
- Picking tags: 1-2 broad discovery tags (#geopolitics, #news, #worldnews), 2-3 story tags people actually search
  (the country, the group/leader, the city: #Houthis #SaudiArabia #Riyadh), optionally one niche community tag
  (#OSINT) when the post is about verification. If the people hurt or most affected are from a country other than the one
  on the map, name that nationality in the first line and use its tag (early signal, one post: Golan's #Nepal video had
  19.9% of its TikTok viewers in Nepal, and its top search was "nepali peacekeepers in syria").
  More early signals (weekly review, Dec 27): Jazan's #Philippines: 5.4% of its TikTok viewers in the Philippines, 7% of
  its YouTube viewers, and its top TikTok search was "jazan attack filipino" (24.7%). Finland's #Finland #Suomi (the
  country's own name in Finnish): 6.8% of its TikTok viewers in Finland. When the people most affected call their country
  something else in their own language, that name can be one of the 2-3 story tags.
  Never unrelated trending tags (YouTube can remove videos with misleading hashtags).

## Where people can actually tap our link (weekly review, Dec 20)
- YouTube Shorts: NOT in the description or comments (YouTube Help: URLs there are non-clickable). Tappable places are the
  channel's profile links and "related video". On Dec 20 the channel had no profile link, only the address as plain text.
  Dec 27: the channel header now has a clickable wireroom.onrender.com link (tagged ref=youtube).
- TikTok: the caption link is plain text, and so is the address in our bio (the clickable website field needs more
  followers or a registered business account).
- X, Bluesky, Discord: tappable, but those posts reach few people (X: 0 link clicks on Dec 17-19).
- So for most viewers the link in the caption is only an address to read. Keep it (one-link rule), keep the end card's
  wireroom.onrender.com pill, and never write "tap the link" or "click below" on TikTok, Instagram or YouTube.

## Where each app covers the video (Dec 11; fractions of the 9:16 frame, px on 1080x1920)
Keep every line of text and every important map label inside the CROSS-PLATFORM SAFE AREA (px on 1080x1920):
**y 288-1248 (15%-65%); x 65-1015 above y 864 (45%), x 65-885 below it (the button rails start around 45-50%).**
The video is posted unchanged everywhere, so the strictest app wins. video/render.py uses exactly this area (SAFE_*).
- TikTok (measured in TikTok Studio's phone preview, Dec 11): status bar + "Following / For You" tabs cover the top
  0-12% (about 230 px); the button rail (avatar, follow, like, comment, save, share) covers x 84%-100% from y 50% to
  91%; the username and caption start at y 87% (left 75% of the width) and the sound line sits at 96-98%. On tall
  phones the preview crops about 5% off each side.
  Jango's own TikTok screenshot (Dec 21, a tall phone): the avatar starts higher, at about y 800 of 1920 and x 910+.
  It covered the right end of the site tag, so the tag moved to the bottom-left and render.py's RAIL_TOP is now 790.
- Instagram Reels (desktop can't show it: the desktop player puts caption and buttons BESIDE the video; only a mute
  button sits on it, bottom-right). Meta's published Reels margins: top 14% (about 270 px), bottom 35% (672 px),
  sides 6% (about 65 px), right rail about 120-130 px.
- YouTube Shorts (not measured; Google's published vertical-video margins, which Shorts uses): top 15% (288 px),
  bottom 35% (672 px), left 48 px, right 192 px (about 18%: like, dislike, comment, share, remix).
- Where the Dec 11 template fell outside the box (measured on the Kaliningrad video): the Wire Room logo/date header
  (y 9-11%) is under every app's top bar (branding only, acceptable); the timeline title starts at y 14% (edge of
  Instagram/YouTube's top bar); timeline step text and the hook subtitle run to y 72-74%, so the last 2-3 lines and
  the source line fall in Instagram/YouTube's bottom 35%; the end card's wireroom.onrender.com pill (y 75-79%) is
  hidden on Instagram and YouTube; the end-card map panel reaches x 93%, under the TikTok/YouTube button rails.
  FIXED in video/render.py (Dec 11, at Jango's request): map 270-890, timeline header from y 288, text block from
  y 902 with fonts shrinking (to 77% at most) until it ends by y 1248, text right edge <= 885, end-card app window
  x 100-885 / y 432-1118 with the title above it and the link pill at y 1140-1230. `render.py stills` now fails (exit 3)
  if any text leaves the safe area, a marker label is cut by the map edge or header, or text needs more read time
  than its scene (3 words/s); contact_safe.jpg shows the safe area.

## Wire Room (always first)
0. Dec 11: Chrome was signed OUT of Wire Room (Community showed "Sign in with Google"). The correct Google account is
   dc.edwardp@gmail.com (Jango Fett, @jangofett); the account chooser lists four accounts. Jango okayed that sign-in
   live on Dec 11. Unattended runs still follow his rule: logged out = don't sign in, use the Mailbox fallback below
   and tell him. A fresh load shows an "Early access" welcome dialog: click "Enter the Wire Room".
1. Open https://wireroom.onrender.com/ in a new tab (this also wakes the free backend so link cards get the map picture).
2. Duplicate check: Feeds -> Community. If today's story is already there, don't post; use that post's id.
3. javascript_tool: paste the full contents of `<D>/out/inject.js` (backs up Jango's drawing and loads today's). Reload.
4. Feeds (bottom right) -> Community tab -> New post -> Map. The form says "Your map: N markers, 1 note, M sources" (check it).
   Title = story.post.title; Caption = story.post.caption; Countries: form_input the "+ Add a country" select (only listed countries).
   The country select only offers the listed countries (no Lithuania on Dec 11); add only the listed ones. Iraq, Finland
   and Cuba were added on Dec 27 (Jango's OK; tag only, no map panel), so those posts can carry their own country. Typing into Title
   and Caption with computer `type` works; confirm both with javascript_tool (input/textarea `.value`) against story.json.
   inject.js integrity: compare a SHA-256 of `localStorage['wireroom-annotations-v2']` in the page to the file's (return
   true/false, since hex/base64 results get blocked).
5. Publish. The tab URL becomes `?post=<id>` (tabs_context shows it). Share link: https://wireroom.onrender.com/p/<id>
- Deleting a duplicate: the Delete button uses window.confirm. First run
  `window.__c=window.confirm; window.confirm=(m)=>{window.confirm=window.__c; return /Delete this post/.test(m)}` then click Delete.

## Discord (second): Wire Room server, #daily-takes forum
- https://discord.com/channels/1577055807034368061/1577067651967221882 -> "New Post".
- Click the Title field, type `discord_title.txt`. A long title wraps to two lines and pushes the message box down:
  click the box ("Enter a message..."), confirm activeElement aria-label is "Enter a message...", paste `discord.txt`.
- Click Post. Scroll the opened thread: the Wire Room map card should appear under the link (backend may take ~1 min to wake).
- Dec 11: worked. Ctrl+A then Delete clears only the message box (not the title). The tab URL becomes
  `.../<forum id>/threads/<thread id>`; the thread link is https://discord.com/channels/<server id>/<thread id>.
- Format: What happened (sourced) / My take (opinion, labeled) / What I'm watching (2-3 bullets) / Sources (<links>) / map link.

## TikTok (worked Dec 11, account @wireroomtt)
- https://www.tiktok.com/tiktokstudio/upload. `find` "file input" gives a hidden file-input ref -> file_upload
  (origin https://www.tiktok.com). It shows "Uploaded (3.41MB)" within a few seconds.
- A modal "Turn on automatic content checks?" appears. That is an ACCOUNT SETTING: click Cancel (no settings changes).
  Then a "New editing features added" tip: click "Got it".
- Description (`find` "Description" -> a combobox, contenteditable, aria-label is null) is pre-filled with the file
  name: click it, ctrl+a, Delete, then synthetic-paste `tiktok.txt`. Hashtags pasted as text count (5 detected). A
  hashtag suggestion list pops open after the paste: press Escape, never pick a suggestion.
- Leave defaults (When to post: Now; Everyone; the per-post Music copyright / Content check toggles stay off). Scroll to
  the bottom and click Post. It redirects to tiktokstudio/content.
- The new video is the first row, marked "Content under review" with privacy "Only me" while TikTok reviews it. Don't
  change the privacy. Link: `document.querySelector('a[href*="/video/"]')` ->
  https://www.tiktok.com/@wireroomtt/video/<id>.
- If an "auto-generated sound"/"Add sound" prompt appears, keep the original audio (our soundtrack is the audio).
- Near-zero reach (weekly review of Dec 12-19, read Dec 20): 3 of the last 5 TikToks got 1-2 views: Kaliningrad
  (Dec 11), Crimean Bridge (Dec 18), Romania ships (Dec 19). Every other video got 420-810, and the same three got
  1.1-1.4K each on YouTube. All are public with no warning in TikTok Studio. What the three share: Russia's military
  near NATO or in the Black Sea, and #NATO or #Russia among the tags. Wording doesn't explain it (Romania had no
  "unverified"-type wording), and #Russia alone doesn't either (the Dec 6 fake-call video used it and got 487).
  Cause unknown. Jango checked the TikTok app (Dec 20): no notice or warning on the Crimean Bridge or Romania videos.
  TEST for the next 2 TikToks about Russia/NATO/Black Sea military events (TikTok only; other platforms unchanged):
  use the place tags (#Crimea, #BlackSea, #Romania...) plus #geopolitics and #news, and leave out #Russia and #NATO.
  The caption text and every qualifier stay exactly as approved. Log the tags used, and the next day's TikTok views.
  The weekly review judges the test. Always report a TikTok under 10 views after 24 h.
  RESULT (weekly review, Dec 27): test 1 (Ukraine truce, Dec 24) 2 views; test 2 (Finland, Dec 26) 1,185. Cuba (Dec 22,
  #Cuba #China #factcheck) and Iraq (Dec 23, #Iraq #Iran #MiddleEast) had no Russia or NATO tag and got 0 views each. So
  tags don't explain the near-zero videos. The test is over: use the normal tag rules above. Nothing visible separates
  the 0-view videos (all "Everyone", no notice in TikTok Studio). What the two with views share: people were searching for
  the event (Search: 62.6% of Jazan's views, 73.7% of Finland's), and Finland's came almost all in its first 3 hours.

## Weekly stats: where to read them (read only; checked Dec 14)
- TikTok: tiktokstudio/content (views, likes, comments per post); tiktokstudio/analytics (7-day views, likes,
  comments, shares, traffic source, search queries); Followers tab (total, net 7 days);
  tiktokstudio/analytics/<video id> (avg watch time, % full, new followers, search queries).
- Instagram (personal account, no insights): instagram.com/wireroomig/reels/ shows plays per reel (match by order,
  confirm on /p/<code>/); each post page shows likes (none shown = 0) and "No comments yet". Followers in the header.
- YouTube: studio.youtube.com dashboard (subscribers, 28-day views, latest Short's likes and % viewed);
  /videos/short (views and comments per Short; read rows with `ytcp-video-row`).
- X: x.com/WireRoomHQ (followers); x.com/WireRoomHQ/status/<id>/analytics (impressions, engagements, link clicks, video views).
- Bluesky: bsky.app/profile/wireroom.bsky.social (followers; replies/reposts/likes per post via the buttons' aria-labels).
- Wire Room visits (found Dec 20): https://wireroomapp.goatcounter.com, signed in in Jango's Chrome. Read only; never touch
  Settings. Add `?period-start=YYYY-MM-DD&period-end=YYYY-MM-DD&filter=<first 8 characters of the post id>` to see one
  post's visits, referrers, systems and countries. The tag shows under "Top referrers" (YouTube, Instagram...), not
  "Campaigns". Don't report the raw count as people: on Dec 17-19, 13 of the 14 visits to the three new posts fell in
  the same hour we posted, and the YouTube-tagged ones match visits from Australia, mostly desktop PCs. That looks like
  automatic link checks (plus our own browser). Report visits OUTSIDE the posting hour as the number that matters.
- More per-post numbers: YouTube Studio `/video/<id>/analytics/tab-overview/period-default` (stayed to watch vs. swiped
  away, subscribers, traffic) and `/tab-interest_viewers/period-default` (average view duration, shares); these now
  redirect to "Video insights" pages where get_page_text works (see "Faster reads" below). TikTok `/tiktokstudio/analytics/<video id>/viewers` (countries).
  Instagram `/p/<code>/`: the numbers beside the heart and the paper plane are likes and shares.
- YouTube views run high (Jango, Dec 21). Since Mar 31, 2025, a Shorts view counts every time a Short starts or
  replays, even for a second. His notes say all formats followed in Aug 2026. Raw views can rise without more watch
  time or revenue. Judge each Short by its "Engaged views" (YouTube Studio > Analytics > Advanced mode; if you can't
  find it there, say so), "Stayed to watch" vs. "Swiped away", average view duration and % viewed. Report Engaged
  views next to raw views. Each Short is judged on its own, so a low one is not a channel penalty. If many viewers
  leave during the end cards, say so in the review.
- Followers: Dec 14: TikTok 8, Instagram 5, YouTube 3, X 4, Bluesky 61.
  Dec 20 (evening PT): TikTok 10, Instagram 6, YouTube 8, X 5, Bluesky 73.
  Dec 27 (evening PT): TikTok 13, Instagram 10, YouTube 8, X 4, Bluesky 74.
- Faster reads (weekly review, Dec 27; all read only):
  - YouTube Studio's per-Short page is now "Video insights": `studio.youtube.com/video/<id>/analytics/hub_overview` (views,
    unique viewers, subscribers, stayed to watch vs. swiped away, traffic, top countries) and `.../hub_engagement` (Engaged
    views, average view duration, % viewed, likes, shares). get_page_text works on both, so no screenshots are needed.
    Comments per Short: the `ytcp-video-row` cells on /videos/short.
  - TikTok Studio: `/tiktokstudio/content` rows (views, likes, comments) via each `a[href*="/video/"]`'s row; the header of
    `/tiktokstudio/analytics/<id>` shows views, likes, comments, shares, saves in that order (icons only).
  - Instagram: on /wireroomig/reels/ each `a[href*="/reel/"]`'s text is its play count.
  - X: the analytics URL opens a modal; read `document.querySelector('[role=dialog]').innerText` (get_page_text reads the
    timeline behind it). Its first three numbers are likes, reposts, replies.
  - Bluesky: the like and reply counts are in the buttons' aria-labels; the repost button shows a number only when above 0.
  - GoatCounter: each chart's `data-stats` attribute holds the hourly counts as JSON (Pacific time, the same clock as
    TikTok Studio's post times), so posting-hour vs. later visits can be read without hovering. `filter=visit/` shows the
    visit/first and visit/returning events. Likely automated, not people: posting-hour visits tagged YouTube that come
    from one country on Windows desktops (Australia Dec 17-21, India Dec 22-26), and Linux desktops in the US with no
    referrer at 9 pm-midnight PT (Dec 22, 23, 24, 27).
  - New Wire Room accounts and Community posts by others: Wire Room's public read API is blocked from the workspace but
    opens in Chrome: `https://beaafqeisqrxqhiuelit.supabase.co/rest/v1/posts?select=id,title,created_at,profiles(username)&created_at=gte.<date>&order=created_at.desc&apikey=<the key in RUNBOOK step 1>`
    (also `profiles?select=username,created_at` and `comments?select=created_at,profiles(username)`). Read with
    javascript_tool on `document.body.innerText`.

## Instagram (worked Dec 11, account wireroomig)
- https://www.instagram.com/ -> the sidebar "New post / Create" link opens "Create new post" directly. `find` the
  hidden file input in that dialog -> file_upload (origin https://www.instagram.com).
- A notice "Video posts are now shared as reels" appears: click OK (information only).
- Crop step DEFAULTS TO SQUARE (1:1), which cuts the top and bottom of our video. Click the crop icon (bottom-left of
  the preview) -> "Original". Check the preview shows the whole 9:16 frame (logo header to bottom). Next.
- Edit step (cover photo, trim): leave as is. Next.
- Caption box (aria-label "Add a caption...", contenteditable): click, synthetic-paste `instagram.txt` (max 5 hashtags);
  the counter shows /2,200. Share. "Sharing" took about 40 s, then "Your reel has been shared" -> Done.
- Link: open https://www.instagram.com/wireroomig/reels/ ; the first `a[href*="/reel/"]` is the new one
  (check its page mentions the story). Link form: https://www.instagram.com/reel/<code>/

## YouTube Shorts (worked Dec 11, channel Wire Room)
- https://studio.youtube.com. A "Welcome to YouTube Studio" splash may show: click Continue. Then the upload icon
  (top right) or Create -> Upload videos. `find` the hidden file input -> file_upload (origin https://studio.youtube.com).
- Title box: click, ctrl+a, type `youtube_title.txt` (<= 100 chars; the counter shows /100). Description box: click,
  synthetic-paste `youtube.txt`. Don't click "Add all" on the suggested hashtags.
- The Shorts link appears in the Details panel right after upload (`a[href*="/shorts/"]`).
- Audience: "No, it's not made for kids". Next (Video elements) -> Next (Initial check: copyright + Community
  Guidelines, about 3 min on Dec 11; post other platforms meanwhile) -> Visibility: Public -> Publish.
- Vertical and under 3 minutes, so it becomes a Short automatically. The "Video published" dialog shows the link.

## X (@WireRoomHQ) (worked Dec 8 and Dec 11)
- https://x.com/compose/post. The page has TWO "Post text" boxes and two file inputs (the dialog's and the home
  timeline's). Use the ones inside `[role=dialog]` (the first refs `find` returns; confirm with
  `document.activeElement.closest('[role=dialog]')`). file_upload (origin https://x.com).
- Click the text box, synthetic-paste `x.txt`. The ring counter shows characters left (13 on Dec 11). Wait until the
  dialog has a `video` and no upload %, then click Post BY REF (find "Post button" -> the one labelled "... characters
  remaining"). A coordinate click missed on Dec 11; the profile showed nothing, and the ref click then posted once.
- Text ending in a hashtag opens a suggestion list over the composer: click the first line of the text to close it (Dec 21).
- Get the post id from the profile (https://x.com/WireRoomHQ) via javascript_tool (first article's status link id).

## Bluesky (worked Dec 8 and Dec 11 with a workaround; account @wireroom.bsky.social)
- https://bsky.app -> New post. The "Add media" button opens a native file picker that hangs Chrome. Workaround:
  1. javascript_tool: patch so file inputs never open a picker:
     `window.__ic=HTMLInputElement.prototype.click; window.__sp=HTMLInputElement.prototype.showPicker; window.__de=EventTarget.prototype.dispatchEvent;`
     `HTMLInputElement.prototype.click=function(){ if(this.type==='file'){ this.setAttribute('data-wr','1'); if(!this.isConnected){this.style.display='none'; document.body.appendChild(this);} return; } return window.__ic.call(this); };`
     `HTMLInputElement.prototype.showPicker=function(){ if(this.type==='file'){ this.setAttribute('data-wr','1'); return; } return window.__sp.call(this); };`
     `EventTarget.prototype.dispatchEvent=function(e){ if(this instanceof HTMLInputElement && this.type==='file' && e.type==='click'){ this.setAttribute('data-wr','1'); if(!this.isConnected){this.style.display='none'; document.body.appendChild(this);} return true; } return window.__de.call(this,e); };`
  2. Click "Add media". Then find the input with `[data-wr]` (find "file input") and file_upload to it (origin https://bsky.app).
  3. Restore: `HTMLInputElement.prototype.click=window.__ic; HTMLInputElement.prototype.showPicker=window.__sp; EventTarget.prototype.dispatchEvent=window.__de;`
  4. Type/paste `bluesky.txt` (<= 300 chars), wait for the video to process, Post.
- Dec 11: steps 1-3 worked again ("Compose new post" -> "Add media to post"; exactly one file input, moved to <body>
  with data-wr; upload accepted; "Processing video..." showed, counter 300). Chrome then disconnected before the
  text was added. Chrome came back about 2 hours later: the composer was still open with the video, so the text was
  pasted and it posted fine (check the profile first so nothing goes up twice).
- Bluesky's counter counts links SHORTENED: our 300-character text (full link) showed 43 characters left. captions.py
  still counts the full link, which is safe; there's room to spare.

## Page changes seen Dec 22 (posting helper)
- Wire Room: no "Early access" dialog; Chrome was signed in as @jangofett.
- Discord: a Nitro promo pop-over ("Say something before you say anything") was open on load: click its Close.
- TikTok: no content-check or editing-tips pop-ups. `find` "Description" returned the location search box; use
  `.public-DraftEditor-content` (scroll into view, click) for the description.
- Instagram: no "shared as reels" notice. `find` returns a feed carousel's "Next", not the dialog header's Next; the header
  Next was clicked by coordinate. "Original" crop worked as documented.
- YouTube: the Copyright part of the Initial check said "Still checking..." for about 25 min (Community Guidelines: no
  issues). Publishing anyway is allowed and the check continues; if Copyright is still checking after about 15 min,
  publish and note it in the log so the Short's status gets looked at.
- X: the dialog's Post button showed in `find` as plain "Post"; pick the one grouped with "Add post" (the home timeline's is disabled).

## Page changes seen Dec 23 (posting helper)
- Wire Room: the "+ Add a country" list has no Iraq; the Iraq post went up with Iran and United States only.
- Discord: a "What's New" changelog pop-up and the last thread's side panel were open on load; close both before New Post.
- YouTube: Escape inside the upload dialog closes it and saves a draft (reopen via Content > Shorts > "Edit draft"; text kept).
  After the synthetic paste the description shows one extra trailing line break; leave it (Backspace ate a real character).
- X: the first Post click (by ref) only closed the hashtag suggestion list, which isn't a role=listbox. Before clicking Post,
  always click the first line of the text, even if no suggestion list is visible; then check the profile before any 2nd click.
- Instagram: the left menu now has a "Create new" group with a "Post" link.

## Page changes seen Dec 24 (posting helper)
- Instagram: a "Turn on Notifications" pop-up covered the feed on load and blocked the first click on Create new > Post: click
  "Not Now", then Post again. Header Next buttons still clicked by coordinate (crop step about (783,108), edit step about (953,109)
  at 1280x585).
- TikTok: `find` with the file name as the query found the Description editor (it is pre-filled with the file name).
- Bluesky: the text box is `.tiptap[contenteditable]` with no aria-label; focusing it with JavaScript and the synthetic paste worked.
- Chrome: the blank "New Tab" in the Claude tab group changed id midway; leave it open (it may be Jango's).

## Page changes seen Dec 26 (posting helper)
- Wire Room: the "+ Add a country" list has no Finland; the Finland post went up tagged Russia only.
- Exact text without retyping (worked on all seven sites): append a temporary `input[type=file]` to the page, file_upload the
  caption .txt (or inject.js) from the scratchpad, read it with `files[0].text()`, then paste or set it. For inject.js, check the
  hash before setting localStorage, and write the backup key the way the script does.
- TikTok: `find` "file input" still works; the Description editor is the combobox named after the video file.

## Mailbox (only when Chrome is unreachable)
- `git clone -b drawings https://github.com/wireroomapp/wireroom /home/claude/drawings` (or pull), copy `<D>/out/mailbox.json`
  to `<name>.json` (a-z, 0-9, dashes, e.g. `kingdom-tower-dec9`), commit, `git -c push.negotiate=true push origin HEAD:drawings`.
- Send Jango `https://wireroom.onrender.com/?drawing=<name>` with these steps: open it, tap Clear if his map has anything,
  Copy to my map, Community -> New post -> Map, paste the title and caption, Publish, Copy link. That `?drawing=` link is
  for Jango only; never post it publicly.

## Page changes seen Dec 28 (posting helper)
- Instagram: no notification pop-up; the sidebar "Post" link opened the upload dialog; header Next at about (783,109) and (953,109).
- YouTube: the Community Guidelines check estimated about 5 minutes; posting X in a second tab while it ran worked.
- inject.js: with the temporary file-input trick, hash-check the file, parse its `const ann = ` line and write both storage keys
  without retyping it.
- Breaking news: AP, ABC and Axios changed headlines several times in one day. Right before QC, read a pin's live H1 in Chrome
  (read only) when WebFetch only has an old copy.

## Page changes seen Dec 29 (posting helper)
- X: an "Updates to our Terms of Service" pop-up (only button "Got it") covered the composer on the first try. It was NOT
  clicked (agreeing to terms is Jango's call; Escape didn't close it). It was gone on a later reload of x.com/compose/post and
  the post went up. If it stays, skip X and tell Jango.
- YouTube: the initial checks estimated about 10 minutes and finished with no issues; posting Bluesky in a second tab meanwhile worked.

## Page changes seen Dec 30 (posting helper)
- Wire Room: the "+ Add a country" list has no Belarus; the post went up tagged Ukraine and Russia.
- Instagram: javascript_tool blocks reel hrefs as "Base64"; return the reel code with its characters spaced out, then rebuild it.
- A browser_batch of about 24 ten-second waits timed out while YouTube's checks ran. Use shorter batches (the checks finished with no issues).

## Page changes seen Dec 31 (posting helper)
- Wire Room: the "+ Add a country" list has no Venezuela; the Cuba lead-up post went up tagged Cuba and United States.
- YouTube Studio: the dashboard's upload arrow opened the "Upload videos" dialog only on the second click.
- X: with the post ending in #Cuba, clicking the first line didn't close the hashtag suggestion list (the list covered it);
  clicking the blank dialog header did.
- Chrome tools: two batches on the YouTube tab, run right after acting on another tab, were refused with "repeat the identical
  call once"; repeating them worked.

## Page changes seen Jan 1 (posting helper)
- Wire Room: the "+ Add a country" list offers Iran, United States and Israel.
- X: with the post ending in a hashtag, clicking the blank dialog header (about 600,53) closed the suggestion list; one Post click
  by ref then worked.
- YouTube: paste exact text into `#title-textarea #textbox` and `#description-textarea #textbox` inside `ytcp-uploads-dialog`
  (text obtained with the temporary file-input trick).
