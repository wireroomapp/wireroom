# 2026-12-11 (extra, requested live by Jango): Is something brewing in Kaliningrad? (QC PASSED, in the mailbox for Jango to post)

## Why
Jango sent a viral @WarMonitor3 post (Dec 10, 268K views): "Incredibly heavy NATO air activity... amid reports Russia is beginning to heavily militarise the territory... Something is definitely brewing". He asked for a post on the activity near Russia's border. It is framed as confirmed vs. claimed, and the WarMonitor post itself is not cited.

## What the sources support
- Confirmed: Putin, Dec 10: "We will strengthen the military component for the defence of Kaliningrad" (Reuters).
- Claimed, unverified: Zelensky, Dec 10: Ukrainian intelligence shows Russia plans a new army of over 40,000 in Kaliningrad, where he says about 3,000 troops are now (AP: "could not be independently verified").
- Logged: US, UK and Swedish spy planes on NATO's eastern flank, Dec 9, with US jets near Kaliningrad (Itamilradar). TASS, citing an air-traffic source, says a US Artemis II flew around Kaliningrad 9 times in November (its busiest month this year) and 5 times in early December.
- Context: Lithuania said Dec 3 it had suspended its extra border troops ("The threat assessment for our region hasn't changed"). Russian state media spread the fake Macron-Burnham call (Dec 2). Russia's September warning: it is ready to use nuclear weapons if NATO tries to isolate Kaliningrad (AP).
- UNN (Dec 8) relayed Russian media reports of urgent troop transfers, "no independent confirmation". The viral post's "anti-submarine aircraft" was not found in any source and is left out.

## Build
- stories/2026-12-11-kaliningrad/story.json. Map: 3 markers (Kaliningrad city, Panemune border checkpoint, approximate spy-flight area at sea), 1 overview note in northern Poland, 14 pins. Phone view 21.941, 54.431, z6.02.
- Video 50.4 s, theme "briefing". Upload copy 3.6 MB.
- The tap capture was made with the note hidden, so the note doesn't show through the sources panel.
- The note box in the app is about 1,040 device px wide and starts about 35 px right of its badge. Its wording was adjusted until the widest line fit (measured with a pixel scan).

## QC
- Check 1: FAIL (2 blockers, 2 fixes, 4 nits). Lithuania was dated Dec 4 (it's Dec 3). The spy-plane step said "Dec 2-9" and put the British jet over the Baltic, which Itamilradar doesn't say. The nuclear warning was missing its condition. The note showed through the sources panel. All fixed.
- Check 2 (new agent): PASS with 5 nits. Applied: "flew around" instead of "circled", closing chip "CONFIRMED VS. CLAIMED", "UK PM Burnham", and the Discord take now says November was TASS's busiest month. Not applied: Lithuania's mixed messaging (Nauseda's Dec 1 pledge; LRT says the extra troops left at the end of November).

## Posting
- Claude in Chrome isn't available in this cloud session, so nothing was posted directly.
- Mailbox: drawings branch `kaliningrad-dec11.json`. Jango's link: https://wireroom.onrender.com/?drawing=kaliningrad-dec11 (never share publicly).
- Sent to Jango: the full video and the caption package (POST-ID-HERE placeholder).

## Posting (live test, Dec 11 afternoon, Jango present, Claude in Chrome on his computer)
| Platform | Result | Link / id |
|---|---|---|
| Wire Room | Posted (map: 3 markers, 1 note, 14 sources; countries Russia, Poland) | https://wireroom.onrender.com/p/3b0a49b0-4772-47c3-97ff-00518ee4803c (id 3b0a49b0-4772-47c3-97ff-00518ee4803c) |
| Discord #daily-takes | Posted | https://discord.com/channels/1577055807034368061/1581079998280900739 (thread 1581079998280900739) |
| TikTok @wireroomtt | Posted; "Content under review", privacy "Only me" until TikTok clears it | https://www.tiktok.com/@wireroomtt/video/7718182355235523854 |
| Instagram wireroomig | Posted (Reel, Original 9:16 crop) | https://www.instagram.com/reel/Dg019loBFZB/ |
| YouTube Shorts (Wire Room) | Posted, Public; checks found no issues | https://youtube.com/shorts/VHgydMHpf-A |
| X @WireRoomHQ | Posted (one post; checked on the profile) | https://x.com/WireRoomHQ/status/2131523320374071681 |
| Bluesky @wireroom.bsky.social | Posted at about 6:30 pm, after Chrome reconnected (the composer had kept the video) | https://bsky.app/profile/wireroom.bsky.social/post/3n4gugi2fos2w |

- Duplicate checks before posting: no Kaliningrad post on Wire Room Community, Discord #daily-takes or X.
- Wire Room was signed out in Chrome. Jango okayed Google sign-in and picked dc.edwardp@gmail.com (@jangofett).
- inject.js: Jango's local map was empty (0 items) before the inject; backup key wireroom-annotations-backup-2026-12-11.
  Map data in the page matched inject.js exactly (SHA-256).
- Limits: with the real post id, Discord was 2,021 chars (limit 2,000, no Nitro) and Bluesky 304 (limit 300).
  Jango: "be aware of all limits ... write everything accordingly". No checked sentence was changed: Discord dropped
  the 3rd raw Sources URL (Meduza; still credited in the Dec 3 line and pinned on the map) -> 1,905; Bluesky dropped
  three line-end periods and the blank line before the link -> 300. story.json updated to match what was posted.
- TikTok asked to turn on automatic content checks (an account setting): cancelled, no settings changed.
- X: the first Post click (by coordinates) did nothing; the profile was checked (no post) before a second click by ref.
- Every posted caption was read back from the page and matched the caption file (whitespace-normalized).
- Chrome disconnected for about 2 hours (computer/extension) between X and Bluesky. Profile checked before posting: no duplicate.
- Discord map card: confirmed showing under the link (checked at 6:30 pm).
- PLATFORMS.md updated (TikTok, Instagram, YouTube first runs; X and Bluesky notes; limits; where each app covers the
  video). RUNBOOK step 2 now checks caption limits at the real id length before QC.
