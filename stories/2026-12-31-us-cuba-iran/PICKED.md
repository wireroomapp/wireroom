# Jango's pick for Thu, Dec 31: the two US conflicts, Iran and Cuba, explained (up to 2 minutes)

Set live on Wed, Dec 30 (about 23:20 UTC) at Jango's request. There is NO story.json yet: today's run researches and builds the
whole story from scratch (RUNBOOK steps 2-4), then fact-checks and posts as usual. Every rule still applies: no post without a
QC PASS, three-check limit, hold on a third FAIL.

## Jango's request (his words, Dec 30)
"Tomorrow's post needs to track both the Cuban and Iranian conflict the united states has engaged in and provide a brief but
accurate description as to what led the united States into engaging into either conflict within Cuba and Iran and how this
affects Americans worldwide as well as the global economy and geopolitical Dynamics. Video should not last more than 2 minutes
it should be concise clear in the parent to mainly westerners Americans and Europeans South Americans as well but nothing more
than is what it's going to make that video last beyond that time scope"

## What that means for the build
- One explainer post, both conflicts. Four parts, in this order:
  1. Iran: how the US got in, then where it stands now.
  2. Cuba: how the US got in, then where it stands now.
  3. What it means for Americans abroad.
  4. The global economy and the wider geopolitics (allies, rivals, the UN).
- **Length: up to 120 s, and only as long as the facts need** (Jango: concise; "nothing more" than the time it takes).
  Aim for about 90-110 s. Set `"video": {"max_seconds": 120, ...}` in story.json. render.py allows this only for this story.
  The 3-words-per-second read-time rule still applies. 120 s holds roughly 300 words on screen, so pick facts hard: about 10-14
  short steps plus the hook and the end card. Everything else goes in the map note, the captions and Discord.
- RUNBOOK's 3-4 steps and 35-45 s targets don't apply to this post. Everything else in RUNBOOK and QC.md does.
- Audience (name it in the log): Americans, Europeans and South Americans who don't follow geopolitics closely. Use plain
  words, and say who every person or group is before naming them (the IRGC, Díaz-Canel, CENTCOM). Write in English, and avoid
  US-only shorthand.
- Hook: true and specific, and readable without sound in 2 seconds. Something like "The US is fighting Iran and has struck
  Cuba. How did it get here?", but only if the sources support each word. Check whether hostilities with Iran are active today
  or paused before saying "fighting". Never imply the two conflicts are linked unless outlets report the link, and then
  attribute it (e.g. Reuters on Trump being briefed about an alleged Iranian-supplied drone threat from Cuba).

## Accuracy rules special to this post (the checkers will be strict on these)
1. "What led the US in" = each government's STATED reasons, attributed ("Trump said...", "the White House said..."), next to
   what reporting shows happened (dates, events). Never write a stated reason as fact, and never add motives no outlet reports.
   Give the other side's account in the same breath (Iran's, Cuba's).
2. Contested aims (regime change, oil, nuclear weapons): attribute each one to who said it, or leave it out. Don't use
   Wikipedia as a source or pin. Use it only to find dates, then confirm each date in wire or major-outlet reporting.
3. Dates: confirm each key date in 2 outlets. For Iran: when US strikes began, the ceasefires, the talks, the collapse, and the
   current status. For Cuba: the build-up, the Dec 28 strike, Cuba cutting ties.
4. Numbers that move (oil price, US troop deaths, shipping volumes, tolls) get "as of <date>" and the newest figure, with
   attribution. Prefer numbers that stay true ("above $90", "at least N").
5. "Affects Americans worldwide" means only things outlets report: State Department travel advisories (e.g. Cuba raised to
   Level 3), US embassy security alerts, US service members killed or wounded, fuel prices, the Strategic Petroleum Reserve,
   evacuation or flight news. No predictions.
6. Economy and geopolitics: only reported facts and named reactions, such as oil and Brent price moves, Hormuz shipping,
   the UN Security Council meeting and the Secretary-General's words, the EU, the UK, France, Brazil, Mexico, Canada,
   Russia and China. Since South Americans are an audience, include how Latin American governments reacted to the Cuba strike.
7. Congress: the war-powers moves (Schumer, Jeffries) only as reported, attributed, with the date.
8. Same statement, same event, same meaning (RUNBOOK pre-QC item 10). Each quote stays tied to the event its source ties it to.
9. Opinion only in Discord's labeled "My take".

## Before anything else
1. Check Wire Room Community and the last 7 logs. Dec 28 posted the Havana strike and Dec 29 posted Taiwan. Today's post is a
   two-conflict explainer, so it is not a repeat, but it must not simply re-run Dec 28's wording (originality rule).
2. Fresh look at the news from Dec 30-31. Any new US strike on Iran or Cuba, a ceasefire, talks, or a big oil move becomes
   the opening fact or the latest step.
3. Map: markers in both theatres (Havana and the strike sites the reporting names; Iran and the Strait of Hormuz, plus other
   places only where reporting ties them to the US role). The phone view will be wide, so check every label on the phone
   capture. Use one overview note on land for the facts that have no place (advisories, economy, UN). Countries: United
   States, Iran, Cuba (all in Wire Room's list).
4. Video bases: earlier stories have ready base definitions to copy for structure (never their wording): Caribbean in
   stories/2026-12-28-havana-strike, Middle East and Gulf in stories/2026-12-23-iraq-drone-strike. A world or Atlantic base
   can link the two parts.
5. Upload copy: make_video.sh lowers the bitrate to fit 3.8 MB (tested, see below). Check one frame of the -upload.mp4 anyway.

## Exposure (Jango: "maximized for exposure to wireroom.onrender.com on all fronts")
- On screen: the wireroom.onrender.com tag sits on every map scene (render.py does it), so a 90-110 s video shows the address
  for most of its length, and the end card's pill closes it. Don't add an ad-style card or "tap the link" anywhere.
- First caption line (TikTok, Instagram, YouTube): the words people search, e.g. "US war with Iran and strikes on Cuba,
  explained". It must be true and carry its attribution. captions.py puts the link right under it.
- YouTube title: the same search words plus what the video answers (how it started, what it means), <= 100 characters.
- Tags: relevant terms people in all three regions search (#Iran #Cuba #USA plus #news or #geopolitics). One Spanish-language
  tag for Latin American viewers is fine where the limit allows and it is a real search term (e.g. #EEUU). No unrelated tags.
- X, Bluesky, Discord: lead with what the map lets readers check (each marker opens its sources).
- Length note: TikTok's Creator Rewards needs 1 min+ videos but also 10,000 followers, so it isn't a reason to stretch the video.
  Stop soon after the last fact so it loops.

## Tested on Dec 30
- render.py: `video.max_seconds` (up to 120) lifts the 45 s check for this story only; the stills readability check passed with a
  120 s test story.
- Soundtrack: all four themes rendered a 105.8 s, 14-scene track without errors.
- Upload copy: a 120 s video came out 3.6 MB at 720x1280 with legible text.

## If it can't be done well
If the facts can't be pinned down to 2 outlets within the run, or QC fails three times, hold as usual and send Jango the
package. Don't fall back to a different story without telling him why.
