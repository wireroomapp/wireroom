"""Write every platform's text from STORY_DIR/story.json once the Wire Room post exists, and check limits.

Usage: python3 captions.py STORY_DIR POST_ID
Writes STORY_DIR/out/captions/{tiktok,instagram,youtube_title,youtube,x,bluesky,discord_title,discord}.txt and
STORY_DIR/out/package.md. Exits non-zero if any platform limit is broken.

Limits enforced (checked Dec 9, 2026; see PLATFORMS.md):
  TikTok      caption <= 2,200 chars; 3-5 hashtags (TikTok is reported to count only the first five)
  Instagram   max 5 hashtags per post/Reel (hard cap since Dec 2025); caption <= 2,200
  YouTube     title <= 100; 3-5 hashtags incl. #Shorts (YouTube ignores ALL hashtags past 60; first 3 show above the title)
  X           280 weighted chars (every link counts 23); 0-2 hashtags
  Bluesky     300 chars, counting the full link; 0-2 hashtags
  Discord     forum title <= 100; body < 2,000
  All         exactly ONE link per platform text, and it is the /p/<post id>?ref=<platform> link (Jango's one-link rule;
              added by the Dec 14 weekly review after raw source URLs reached Discord on Dec 11 and failed QC on Dec 12)

If POST_ID is not a real post id (POST-ID-HERE, or the all-zero id used for the pre-QC limit check), package.md starts
with a warning that the captions are NOT ready to post: on Dec 10 a held package was posted by hand with POST-ID-HERE
still in it, so the link was dead on TikTok, Instagram, X and Bluesky.
"""
import json, re, sys, pathlib

BASE = "https://wireroom.onrender.com/p/"
UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
URL = re.compile(r"(?:https?://|www\.)\S+|\b[\w-]+\.(?:com|org|net|news|app|io|co\.uk|ua|ru|gov)/\S*", re.I)

def is_real_id(post_id): return bool(UUID.match(post_id)) and set(post_id) != {"0", "-"}
NOT_READY = ("> **NOT READY TO POST.** Every caption below links to `{pid}`, which is a placeholder, so the link is dead.\n"
             "> Publish the Wire Room map first, then send Claude the post link (reply in this chat) to get finished\n"
             "> captions, or replace `{pid}` with your post id (the part after `/p/` in Copy link) in EVERY caption.\n")

def link(post_id, ref): return f"{BASE}{post_id}?ref={ref}"
def tags(lst): return " ".join(lst)
def ntags(s): return len(re.findall(r"(?<!\w)#\w+", s))

def main(story_dir, post_id):
    d = pathlib.Path(story_dir); S = json.load(open(d / "story.json")); K = S["captions"]; HT = K["hashtags"]
    out = d / "out" / "captions"; out.mkdir(parents=True, exist_ok=True)
    # The site address goes right under the first line (Jango, Dec 20: optimize for Wire Room traffic). TikTok and
    # Instagram show only the first lines before "more", and the link can't be tapped there, so it has to be seen early.
    rest = "\n".join(K["timeline"]) + ("\n\n" + K["closing"] if K.get("closing") else "")
    def body(line): return f"{K['hook']}\n\n{line}\n\n{rest}"
    T = {}
    T["tiktok"] = body(f"Every claim and its source, on one map: {link(post_id, 'tiktok')}") + f"\n\n{tags(HT['tiktok'])}"
    T["instagram"] = body(f"The map, with every source: {link(post_id, 'instagram')} (link in bio too)") + f"\n\n{tags(HT['instagram'])}"
    T["youtube_title"] = K["youtube_title"]
    # One link per platform (Jango's rule): the sources live on the map, not as raw URLs here (QC, Dec 11).
    T["youtube"] = body(f"Every claim and its source, on one map: {link(post_id, 'youtube')}") + f"\n\n{tags(HT['youtube'])}"
    T["x"] = K["x"].replace("{LINK}", link(post_id, "x")) + (("\n\n" + tags(HT["x"])) if HT.get("x") else "")
    T["bluesky"] = K["bluesky"].replace("{LINK}", link(post_id, "bluesky")) + (("\n\n" + tags(HT["bluesky"])) if HT.get("bluesky") else "")
    T["discord_title"] = S["discord"]["title"]
    T["discord"] = S["discord"]["body"].replace("{LINK}", link(post_id, "discord"))
    errs = []
    def chk(ok, msg):
        if not ok: errs.append(msg)
    chk(len(T["tiktok"]) <= 2200, f"TikTok caption {len(T['tiktok'])} > 2200")
    chk(3 <= ntags(T["tiktok"]) <= 5, f"TikTok hashtags {ntags(T['tiktok'])} (want 3-5)")
    chk(len(T["instagram"]) <= 2200, f"Instagram caption {len(T['instagram'])} > 2200")
    chk(ntags(T["instagram"]) <= 5, f"Instagram hashtags {ntags(T['instagram'])} > 5 (hard cap)")
    chk(len(T["youtube_title"]) <= 100, f"YouTube title {len(T['youtube_title'])} > 100")
    chk("#Shorts" in T["youtube"] and 3 <= ntags(T["youtube"]) <= 5, f"YouTube hashtags {ntags(T['youtube'])} (want 3-5 incl #Shorts)")
    chk(len(T["youtube"]) <= 5000, "YouTube description > 5000")
    xw = len(re.sub(r"https?://\S+", "x" * 23, T["x"]))
    chk(xw <= 280, f"X weighted length {xw} > 280")
    chk(ntags(T["x"]) <= 2, "X: more than 2 hashtags")
    chk(len(T["bluesky"]) <= 300, f"Bluesky {len(T['bluesky'])} > 300")
    chk(ntags(T["bluesky"]) <= 2, "Bluesky: more than 2 hashtags")
    chk(len(T["discord_title"]) <= 100, f"Discord title {len(T['discord_title'])} > 100")
    chk(len(T["discord"]) < 2000, f"Discord body {len(T['discord'])} >= 2000")
    for k in ["tiktok", "instagram", "youtube", "x", "bluesky", "discord"]:
        urls = URL.findall(T[k])
        chk(len(urls) == 1 and urls[0].startswith(BASE),
            f"{k}: {len(urls)} links ({', '.join(u[:40] for u in urls)}); one-link rule: only the /p/ link (name outlets, no URLs)")
    for k in ["youtube_title", "discord_title"]:
        chk(not URL.findall(T[k]), f"{k} contains a link")
    for k, v in T.items(): (out / f"{k}.txt").write_text(v)
    md = [f"# {S['post']['title']} ({S['date']})", ""]
    if not is_real_id(post_id):
        md += [NOT_READY.format(pid=post_id), ""]
        print(f"NOTE: {post_id} is a placeholder; package.md is marked NOT READY TO POST (fine for the pre-QC limit check)")
    md += [f"Wire Room post: {BASE}{post_id}", ""]
    for k in ["tiktok", "instagram", "youtube_title", "youtube", "x", "bluesky", "discord_title", "discord"]:
        md += [f"## {k}", "```", T[k], "```", ""]
    (d / "out" / "package.md").write_text("\n".join(md))
    print(f"lengths: tiktok {len(T['tiktok'])}, instagram {len(T['instagram'])}, youtube title {len(T['youtube_title'])}, "
          f"x {xw} weighted, bluesky {len(T['bluesky'])}, discord {len(T['discord'])}")
    for e in errs: print("ERROR:", e)
    if errs: sys.exit(1)

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
