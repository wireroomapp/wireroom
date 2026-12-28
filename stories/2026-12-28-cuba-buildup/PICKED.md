# Jango's pick for Mon, Dec 28: US military drills near Cuba, what's confirmed vs. only reported

Moved here live on Sat, Dec 26 at Jango's request. Neither the Dec 25 nor the Dec 26 scheduled run posted it: the Dec 25 run
left no log, and Jango chose to let the Dec 26 run (fired 21:48 UTC) post its own pick. He wants this story on Monday.
The story was built Dec 24 (see stories/2026-12-25-cuba-buildup/PICKED.md for the validation and build notes). This
folder's story.json is the same file with "date" 2026-12-28 and the video date DEC 28, 2026. No fact-check has run yet.

## Before anything else
1. Read log/2026-12-26.md. If that run posted the Cuba drills (or anything about US forces near Cuba), this pick is a repeat:
   don't post it, do a normal pick, and tell Jango in the report.
2. Check Wire Room Community for a Cuba post since Dec 24 (one post per story).

## Re-checks (the story's facts are from Dec 15-23, so they are 5+ days old by Monday)
1. Any US military action against Cuba, or an order for one, since Dec 23? If yes, this version is overtaken: rebuild around the
   new event or do a normal pick, and tell Jango why.
2. Southern Command's Caribbean training: ended, extended or expanded? Marines' arrival at Guantánamo confirmed, with numbers?
3. New statements Dec 23-28 from Trump, Hegseth, Rubio or Havana.
4. Re-fetch every pin (WebFetch can serve stale copies). NBC blocks fetching; Al Jazeera's Dec 16 story covers its report.
5. Update story.json only by attributing what's new or deleting what changed (RUNBOOK step 1.0). If the drills have ended, the
   text must say so; never present Dec 21-22 events as current. Captions name dates, never "today" or "yesterday".
6. If the story has gone quiet and would read as stale, say so in the report; Jango still chose it, so post it if it passes QC,
   with dates making clear what is from which day.

## Build notes (from the Dec 24 build)
- Phone view `--view=-75.0,21.9,4.1` (keep the `=`). Tap: `--tap=-75.15,19.9`. Note uses `\n` line breaks.
- Guantánamo video labels use "dy": -70 so they clear the wireroom.onrender.com tag.
- Countries: United States and Cuba (Cuba was added to Wire Room's list on Dec 27, live the same evening; story.json updated).
- out/ files are not in git: rebuild with RUNBOOK step 2's commands, then run the fact-check as usual.
