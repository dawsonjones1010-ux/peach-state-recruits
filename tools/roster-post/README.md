# Roster breakdown posts

One-page Instagram roster breakdowns (1080x1350) + College Finder roster check data.

Setup in a fresh workspace (scripts expect these paths):
    mkdir -p /home/claude/rpost /home/claude/batch/out
    cp tools/roster-post/*.py tools/roster-post/juco_names.txt /home/claude/rpost/
    cp tools/roster-post/one-page.js /home/claude/rpost/one3.js
    cp tools/roster-post/batch.py tools/roster-post/publish.py tools/roster-post/rebuild.py tools/roster-post/custom_one.py tools/roster-post/d1.json /home/claude/batch/
    (repo must be at /home/claude/live/repo; Playwright at NODE_PATH=/opt/npm-tools/node_modules)

Run:  cd /home/claude/batch && python3 -I batch.py d1.json slug1,slug2   -> out/report.jsonl, out/<slug>/post.png
Publish good ones: python3 -I publish.py slug1,slug2 ; then node tools/build_school_evidence.js, bump ?v= on
school-evidence-v1.json (recruiting/colleges.js, hub.js, email-ui.js) and the script versions, python3 tools/build_rosters.py
(one crawlable page per school at rosters/<slug>/ + sitemap), npm test, commit, push.

waiting.txt = D1 programs whose 2027 roster was not posted yet (re-check weekly).
Quality holds: no catchers, pitcher share outside 30-75%, no transfers found, missing logo -> do not publish.
