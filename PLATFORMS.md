# Posting in Jango's Chrome (Claude in Chrome)

General
- Load the Chrome tools in ONE ToolSearch call (tabs_context_mcp, tabs_create_mcp, navigate, computer, find,
  read_page, javascript_tool, form_input, file_upload, browser_batch, tabs_close_mcp). Call tabs_context_mcp first,
  work in a NEW tab, close your tabs at the end.
- Upload `<D>/out/wireroom-<slug>-<date>-upload.mp4` (under 3.8 MB; must live under /home/claude). Never click a file
  button: it opens a native picker that hangs Chrome. Find the `input[type=file]` (find/read_page ref) and use file_upload.
- javascript_tool results can't contain query strings (they get blocked): return booleans, counts or ids, not URLs.
- Rich text boxes (Discord, TikTok, Instagram, YouTube, X, Bluesky): typing works for short single-line text; for
  multi-line captions focus the box, then paste with a synthetic event:
  `const el=document.activeElement; const dt=new DataTransfer(); dt.setData('text/plain', TEXT); el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));`
  Check `document.activeElement.getAttribute('aria-label')` first, so you paste into the right box.
- Never trigger alert/confirm dialogs without a one-shot override; never type passwords or codes. Logged out = skip + report.
- Take a screenshot before every final Post/Publish click and check the caption, the video and the account.
- After posting, record the post's URL/id for the report and log.

## Hashtags and limits (checked Dec 9, 2026; captions.py enforces these)
- Instagram: hard cap of 5 hashtags per post/Reel since Dec 2025 (more get the caption rejected or suppressed). Use 5.
- TikTok: caption <= 2,200 chars. Use 3-5 focused hashtags (reports say only the first five count).
- YouTube: if a video has more than 60 hashtags YouTube ignores all of them; the first 3 show above the title.
  Use 3-5 including #Shorts.
- X: 280 chars (links count 23). 0-2 hashtags. Bluesky: 300 chars. 0-2 hashtags.
- Picking tags: 1-2 broad discovery tags (#geopolitics, #news, #worldnews), 2-3 story tags people actually search
  (the country, the group/leader, the city: #Houthis #SaudiArabia #Riyadh), optionally one niche community tag
  (#OSINT) when the post is about verification. Never unrelated trending tags (YouTube can remove videos with
  misleading hashtags).

## Wire Room (always first)
1. Open https://wireroom.onrender.com/ in a new tab (this also wakes the free backend so link cards get the map picture).
2. Duplicate check: Feeds -> Community. If today's story is already there, don't post; use that post's id.
3. javascript_tool: paste the full contents of `<D>/out/inject.js` (backs up Jango's drawing and loads today's). Reload.
4. Feeds (bottom right) -> Community tab -> New post -> Map. The form says "Your map: N markers, 1 note, M sources" (check it).
   Title = story.post.title; Caption = story.post.caption; Countries: form_input the "+ Add a country" select (only listed countries).
5. Publish. The tab URL becomes `?post=<id>` (tabs_context shows it). Share link: https://wireroom.onrender.com/p/<id>
- Deleting a duplicate: the Delete button uses window.confirm. First run
  `window.__c=window.confirm; window.confirm=(m)=>{window.confirm=window.__c; return /Delete this post/.test(m)}` then click Delete.

## Discord (second): Wire Room server, #daily-takes forum
- https://discord.com/channels/1577055807034368061/1577067651967221882 -> "New Post".
- Click the Title field, type `discord_title.txt`. A long title wraps to two lines and pushes the message box down:
  click the box ("Enter a message..."), confirm activeElement aria-label is "Enter a message...", paste `discord.txt`.
- Click Post. Scroll the opened thread: the Wire Room map card should appear under the link (backend may take ~1 min to wake).
- Format: What happened (sourced) / My take (opinion, labeled) / What I'm watching (2-3 bullets) / Sources (<links>) / map link.

## TikTok (untested as of Dec 9: go slowly, screenshot each step)
- https://www.tiktok.com/tiktokstudio/upload (or https://www.tiktok.com/upload). Find the `input[type=file]` -> file_upload
  (origin https://www.tiktok.com). Wait for the upload to finish (progress shows 100%/"Uploaded").
- Caption box (Description, a rich text editor) is pre-filled with the file name: select all (ctrl+a) and delete, then paste `tiktok.txt`.
  Hashtags pasted as text are fine.
- Leave defaults (Everyone can view; comments on). Click Post. If TikTok asks to confirm content checks, wait for them.
- If an "auto-generated sound"/"Add sound" prompt appears, keep the original audio (our soundtrack is the audio).

## Instagram (untested as of Dec 9)
- https://www.instagram.com/ -> Create (+) -> Post. Find `input[type=file]` -> file_upload (origin https://www.instagram.com).
- Crop step: pick the original/9:16 ratio (not square). Next -> (filters) Next.
- Caption box ("Write a caption..."): paste `instagram.txt` (max 5 hashtags). Share. Videos post as Reels.

## YouTube Shorts (untested as of Dec 9)
- https://studio.youtube.com -> Create -> Upload videos. Find `input[type=file]` -> file_upload (origin https://studio.youtube.com).
- Title box: select all, type `youtube_title.txt` (<= 100 chars). Description box: paste `youtube.txt`.
- Audience: "No, it's not made for kids". Next (Video elements) -> Next (Checks: wait) -> Visibility: Public -> Publish.
- Vertical and under 3 minutes, so it becomes a Short automatically. Record the video link from the final dialog.

## X (@WireRoomHQ) (worked Dec 8)
- https://x.com/compose/post. In the dialog find the `input[type=file]` -> file_upload (origin https://x.com).
- Click the text box, type or paste `x.txt`. Wait for the video to finish processing, then Post.
- Get the post id from the profile (https://x.com/WireRoomHQ) via javascript_tool (first article's status link id).

## Bluesky (worked Dec 8 with a workaround)
- https://bsky.app -> New post. The "Add media" button opens a native file picker that hangs Chrome. Workaround:
  1. javascript_tool: patch so file inputs never open a picker:
     `window.__ic=HTMLInputElement.prototype.click; window.__sp=HTMLInputElement.prototype.showPicker; window.__de=EventTarget.prototype.dispatchEvent;`
     `HTMLInputElement.prototype.click=function(){ if(this.type==='file'){ this.setAttribute('data-wr','1'); if(!this.isConnected){this.style.display='none'; document.body.appendChild(this);} return; } return window.__ic.call(this); };`
     `HTMLInputElement.prototype.showPicker=function(){ if(this.type==='file'){ this.setAttribute('data-wr','1'); return; } return window.__sp.call(this); };`
     `EventTarget.prototype.dispatchEvent=function(e){ if(this instanceof HTMLInputElement && this.type==='file' && e.type==='click'){ this.setAttribute('data-wr','1'); if(!this.isConnected){this.style.display='none'; document.body.appendChild(this);} return true; } return window.__de.call(this,e); };`
  2. Click "Add media". Then find the input with `[data-wr]` (find "file input") and file_upload to it (origin https://bsky.app).
  3. Restore: `HTMLInputElement.prototype.click=window.__ic; HTMLInputElement.prototype.showPicker=window.__sp; EventTarget.prototype.dispatchEvent=window.__de;`
  4. Type/paste `bluesky.txt` (<= 300 chars), wait for the video to process, Post.

## Mailbox (only when Chrome is unreachable)
- `git clone -b drawings https://github.com/wireroomapp/wireroom /home/claude/drawings` (or pull), copy `<D>/out/mailbox.json`
  to `<name>.json` (a-z, 0-9, dashes, e.g. `kingdom-tower-dec9`), commit, `git -c push.negotiate=true push origin HEAD:drawings`.
- Send Jango `https://wireroom.onrender.com/?drawing=<name>` with these steps: open it, tap Clear if his map has anything,
  Copy to my map, Community -> New post -> Map, paste the title and caption, Publish, Copy link. That `?drawing=` link is
  for Jango only; never post it publicly.
