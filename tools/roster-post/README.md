# Roster breakdown posts

One-page Instagram roster breakdowns (1080x1350) + College Finder roster check data.

Setup in a fresh workspace (scripts expect these paths):
    mkdir -p /home/claude/rpost /home/claude/batch/out
    cp tools/roster-post/*.py tools/roster-post/juco_names.txt /home/claude/rpost/
    cp tools/roster-post/one-page.js /home/claude/rpost/one3.js
    cp tools/roster-post/carousel.js /home/claude/rpost/carousel.js
    cp tools/roster-post/batch.py tools/roster-post/publish.py tools/roster-post/rebuild.py tools/roster-post/custom_one.py tools/roster-post/d1.json /home/claude/batch/
    (repo must be at /home/claude/live/repo; Playwright at NODE_PATH=/opt/npm-tools/node_modules)

Run:  cd /home/claude/batch && python3 -I batch.py d1.json slug1,slug2   -> out/report.jsonl, out/<slug>/post.png
Publish good ones: python3 -I publish.py slug1,slug2 ; then node tools/build_school_evidence.js, bump ?v= on
school-evidence-v1.json (recruiting/colleges.js, hub.js, email-ui.js) and the script versions, npm test, commit, push.

waiting.txt = D1 programs whose 2027 roster was not posted yet (re-check weekly).
Quality holds: no catchers, pitcher share outside 30-75%, no transfers found, missing logo -> do not publish.

Field background (daily posts): find a photo of the school's own baseball field on its official athletics site
(stadium/facility page or a home-game photo gallery; a wide shot of the diamond, stands or outfield wall, not a
rendering or a crowd from another sport). Save it, then:
    python3 -I /home/claude/rpost/field_bg.py field-src.jpg out/<slug> <athletics site host> [focus_x] [focus_y]
    python3 -I rebuild.py <slug>
field_bg.py crops it to 1080x1350, saves out/<slug>/field.jpg (~150 KB) and adds "field" to meta.json; one-page.js
then puts it behind the post with a dark overlay and see-through cards, and credits it in the footer.
No usable photo: skip it; the post keeps the plain dark background.

Daily carousel (4 slides, 1080x1350, house style in tools/design/HOUSE-STYLE.md; Pillow only, no browser needed):
    PSR_LOGO=/home/claude/live/repo/images/logo.png node /home/claude/rpost/carousel.js out/<slug>/post.json out/<slug>/post.png out/<slug>/carousel
carousel.js is a thin wrapper that runs carousel.py from the repo (it finds it next to itself, via PSR_TOOLS, or next to PSR_LOGO's repo).
Same as: python3 -I tools/roster-post/carousel.py out/<slug>/post.json out/<slug>/carousel
-> slide-1.png cover (school + one hook from the data; field photo behind it as a navy duotone if post.json has "field"),
   slide-2.png "Who's on the roster" (players, from Georgia, size, how they got here, by position, home states),
   slide-3.png "Do freshmen play?" + class by position, slide-4.png "What it means for Georgia recruits" with the
   group-chat send ask and DM us LEVEL. post.png is no longer copied in as a slide. carousel.json lists the hook and the
   numbers used; any gapAboveFooter below 0 means a slide overflows. Optional "hook": {"big": "...", "line": "..."} in post.json overrides the cover.
