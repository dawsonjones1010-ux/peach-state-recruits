#!/usr/bin/env python3
"""SEO batch 2 guides (Dec 23), built on the batch 1 guide shell:

  baseball-recruiting-email-templates.html     subject formula, 5 templates with Copy, PBR signature list
  college-baseball-recruiting-standards.html   exit velo, 60, IF/OF velo and pop time by position and level,
                                               read from Find My Level's own engine so the two always match
  middle-school-baseball-recruiting.html       contact rules by division, grade by grade, MS vs HS

The head, header and footer come from college-baseball-pitching-velocity.html (batch 1), so the nav, styles
and scripts stay the same as the other guides. Answer first, then the details, then FAQ (with FAQPage
JSON-LD built from the same questions). Every link a reader acts on carries guide_click "<page>.<target>".

Run: python3 tools/build_guides.py   (needs node for the standards tables)
"""
import datetime as dt
import html
import json
import os
import re
import subprocess
from zoneinfo import ZoneInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://peachstaterecruits.com"
SHELL = "college-baseball-pitching-velocity.html"
BASIC = "https://buy.stripe.com/28E5kvbo47GKdqq7EYf7i00"
TODAY = dt.datetime.now(ZoneInfo("America/New_York")).date().isoformat()
e = lambda t: html.escape(str(t), quote=True)
strip = lambda s: re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", s))).strip()

NCSA_RULES = ("https://www.ncsasports.org/baseball/recruiting-rules-calendar", "NCSA, 2026–27 NCAA Baseball Recruiting Rules and Calendar")
NCAA_D1 = ("https://web3.ncaa.org/lsdbi/reports/getReport/90008", "NCAA Division I Manual")
NCAA_D2 = ("https://web3.ncaa.org/lsdbi/reports/getReport/90010", "NCAA Division II Manual")
NCAA_CORE = ("https://www.ncaa.org/sports/2014/10/6/core-courses", "NCAA, Core courses")
PBR_EMAIL = ("https://www.prepbaseballreport.com/news/PBR/Recruiting-Essentials-Making-Contact-with-Email-2061389457",
             "Prep Baseball Report, Recruiting Essentials: contact rules and drafting professional emails to coaches")


def src(*links):
    return ", ".join(f'<a href="{u}" target="_blank" rel="noopener">{e(t)}</a>' for u, t in links)


def feature_line(where):
    return (f'<p class="guide-feature">Want your film seen? <a href="{BASIC}" data-pkg="basic" data-buy-src="{where}" '
            f'rel="noopener">Get featured on @peachstaterecruits, $25 once</a>. You pay, send your clips, and approve it before it posts.</p>')


def faq_html(faq):
    return '\n  <h2 id="faq">Common questions</h2>\n' + "\n".join(f"  <h3>{q}</h3>\n  <p>{a}</p>" for q, a in faq)


def page(path, title, desc, h1, crumb, intro, body, faq, script=""):
    """Write one guide: the batch 1 shell with this page's head, breadcrumb, main and FAQ."""
    assert len(desc) <= 158, (path, len(desc))
    s = open(os.path.join(ROOT, SHELL), encoding="utf-8").read()
    s = re.sub(r'<script type="application/ld\+json" id="ld-article">.*?</script>\n?', "", s, flags=re.S)  # the shell's own Article block
    url = f"{SITE}/{path}"
    ld = [
        {"@context": "https://schema.org", "@type": "WebPage", "name": strip(h1), "url": url, "description": desc,
         "dateModified": TODAY, "publisher": {"@type": "Organization", "name": "Peach State Recruits", "url": SITE + "/"}},
        {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": strip(q), "acceptedAnswer": {"@type": "Answer", "text": strip(a)}} for q, a in faq]},
        {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": "Start Here", "item": f"{SITE}/recruiting-roadmap.html"},
            {"@type": "ListItem", "position": 3, "name": crumb, "item": url}]}]
    head_meta = (
        f'<title>{e(title)}</title>\n<meta name="description" content="{e(desc)}">\n'
        f'<link rel="canonical" href="{url}">\n<meta property="og:url" content="{url}">\n'
        f'<meta property="og:type" content="article">\n<meta property="og:title" content="{e(title)}">\n'
        f'<meta property="og:description" content="{e(desc)}">\n')
    s = re.sub(r"<title>.*?(?=<meta property=\"og:image\")", lambda m: head_meta, s, count=1, flags=re.S)
    s = re.sub(r'(<script type="application/ld\+json">.*?</script>\n)+',
               lambda m: "".join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>\n' for x in ld), s, count=1, flags=re.S)
    s = re.sub(r'<meta name="twitter:title" content="[^"]*">', f'<meta name="twitter:title" content="{e(title)}">', s)
    s = re.sub(r'<meta name="twitter:description" content="[^"]*">', f'<meta name="twitter:description" content="{e(desc)}">', s)
    main = (f'<main id="main">\n<section class="rc-intro">\n  <div class="rc-wrap">\n'
            f'    <nav class="pf-crumbs lp-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="recruiting-roadmap.html">Start Here</a> / <span>{e(crumb)}</span></nav>\n'
            f'    <h1>{h1}</h1>\n    <p>{intro}</p>\n  </div>\n</section>\n<div class="rc-wrap rc-body">\n{body.strip()}\n{faq_html(faq)}\n</div>\n</main>')
    s = re.sub(r"<main id=\"main\">.*?</main>", lambda m: main, s, count=1, flags=re.S)
    if script:
        s = s.replace("</body>", f"<script>{script}</script>\n</body>", 1)
    for x in (title, desc, url):
        assert x in s or e(x) in s, x
    open(os.path.join(ROOT, path), "w", encoding="utf-8").write(s)
    import build_article_ld  # Article JSON-LD: headline from the H1, first-commit and content dates
    build_article_ld.update([path])
    return open(os.path.join(ROOT, path), encoding="utf-8").read()


# ------------------------------------------------------------------ 1. email templates
FILM = "peachstaterecruits.com/player/[your-name]/"
SIG = f"""[Full name]
[Grad year] [Position] | [High school], [City, State]
[Summer or fall team]
[Email] | [Phone]
Film: {FILM}"""

TEMPLATES = [
    ("first", "First email to a coach", "Send it to the recruiting coordinator or the coach who works with your position.",
     f"""Subject: [Grad year] [Position] | [Full name] | [Best number] | [High school], [State]

Coach [Last name],

My name is [Full name], a [grad year] [position] at [High school] in [City, State]. I play summer ball for [Team].

I'm interested in [College] because [one specific reason: your major, the program, how they use players like you].

[Best numbers, with where and when they were measured, for example: FB 84 mph, Rapsodo, Nov 2026]. GPA [x.x].

Film: {FILM}

My coach, [Coach name], can tell you more at [coach email or phone]. Thank you for your time.

{SIG}"""),
    ("camp", "After a camp", "Send it within a day or two, while the coach still remembers you.",
     f"""Subject: Thank you, [Camp name] | [Grad year] [Position] | [Full name]

Coach [Last name],

Thank you for running [Camp name] on [date]. I was the [position] in [group, jersey number or shirt color].

I'm working on [one piece of feedback a coach gave you] and I'll keep you updated.

At camp I [what you did, for example: threw two innings, sat 82 to 84].

Film, including new clips: {FILM}

I'm still very interested in [College]. Is there anything you'd like to see from me next?

{SIG}"""),
    ("update", "New film or a new number", "Send it when something real changes, not just to check in.",
     f"""Subject: New film | [Grad year] [Position] | [Full name] | [New number]

Coach [Last name],

I emailed you in [month] about [College]. Here's what's new:

- [New number, with where and when it was measured]
- [New stat, award or team]
- [Grades update]

New film: {FILM}

I'll be at [event, date, city] if you or your staff are there. Thank you.

{SIG}"""),
    ("reply", "Reply to a coach", "Reply in the same thread within a day, and answer every question the coach asked.",
     f"""Subject: (reply in the same thread and keep the coach's subject)

Coach [Last name],

Thank you for reaching out. I'm very interested in [College].

[Answer each question the coach asked, in the order asked.]

My next events: [event, date, city]; [event, date, city].

[If the coach asked for a call:] I'm free [two or three times]. My [parent or guardian], [name], can join at [phone].

Film: {FILM}

I look forward to hearing from you.

{SIG}"""),
    ("thanks", "Thank-you after a call or visit", "Send it the same day.",
     f"""Subject: Thank you | [Grad year] [Position] | [Full name]

Coach [Last name],

Thank you for [the call / showing me campus / watching me play] on [day]. I enjoyed [one specific thing: meeting the team, seeing the facility, hearing your plan for the program].

[One sentence on why it made you more interested in [College].]

I'll keep you updated. My next event is [event, date, city].

Thank you again.

{SIG}"""),
]


def words(t):
    return len(re.findall(r"[A-Za-z0-9\[\]'’]+", t))


def build_templates():
    blocks = []
    for key, name, when, text in TEMPLATES:
        assert words(text) < 150, (key, words(text))
        blocks.append(
            f'  <h3 id="tpl-{key}">{e(name)}</h3>\n  <p>{e(when)}</p>\n'
            f'  <div class="tpl"><pre class="tpl-text" id="tpl-{key}-text">{e(text)}</pre>'
            f'<button class="btn btn-ghost tpl-copy" type="button" data-copy="tpl-{key}-text" data-track="guide_click" data-track-detail="templates.copy_{key}">Copy</button></div>')
    body = f"""
  <h2>The subject line formula</h2>
  <p class="tpl-formula"><b>[Grad year] [Position] | [Full name] | [Best number] | [High school], [State]</b></p>
  <p>Example, for a made-up player: <b>2029 RHP | Jake Miller | 84 FB | Example HS, GA</b></p>
  <ul>
    <li><b>Use the best number you can back up.</b> Fastball velocity for pitchers; exit velo, 60 time or pop time for position players. Leave it out if you don't have one yet.</li>
    <li><b>Keep the same format every time,</b> so a coach can search their inbox for you.</li>
  </ul>

  <h2>When coaches can write back</h2>
  <p>You can email a college coach any time. NCSA reports that Division I baseball coaches can't communicate with recruits about recruiting until <b>August 1 before junior year</b>, so a D1 coach may not answer before then. That silence isn't a no. Division II coaches may communicate with you at any time. See <a href="recruiting-roadmap.html#timeline" data-track="guide_click" data-track-detail="templates.timeline">the recruiting timeline by grade</a> for each level.</p>
  <p class="guide-src">Sources: {src(NCSA_RULES, NCAA_D1, NCAA_D2)}. Rules change, so confirm with the NCAA or the school's compliance office.</p>

  <h2>5 templates to copy</h2>
  <p>Fill in every bracket, delete what doesn't apply, and send each email to one coach. The film link is your Peach State Recruits profile; if you don't have one, use any link a coach can open without signing in.</p>
{chr(10).join(blocks)}

  <h2>What to put in your signature</h2>
  <p>Prep Baseball Report (PBR) suggests ending every email with a signature that has your:</p>
  <ul class="guide-check">
    <li>Name</li>
    <li>High school</li>
    <li>Grad year</li>
    <li>Email address</li>
    <li>Phone number</li>
    <li>If you like, a social media link and your summer or fall team</li>
  </ul>
  <p>It keeps the details a coach saves about you correct. The templates above also add your position and film link.</p>
  <p class="guide-src">Source: {src(PBR_EMAIL)}.</p>

  <h2>Before you hit send</h2>
  <ul>
    <li><b>Write it yourself, to one coach.</b> Change the school, the reason and the coach's name every time.</li>
    <li><b>Find the right coach.</b> <a href="colleges.html" data-track="guide_click" data-track-detail="templates.colleges_tip">College Finder</a> links to each program's official athletics site, where the staff is listed.</li>
    <li><b>Have a parent or guardian read it</b> before it goes out.</li>
    <li><b>Check your film link</b> on a phone, signed out.</li>
  </ul>

  <h2>Next steps</h2>
  <ul>
    <li><a href="email-coach.html" data-track="guide_click" data-track-detail="templates.email_coach">Email Coach</a>: write a short, personal email with your numbers and film link, free.</li>
    <li><a href="colleges.html" data-track="guide_click" data-track-detail="templates.colleges">College Finder</a>: search programs by level and state.</li>
    <li><a href="college-baseball-recruiting-standards.html" data-track="guide_click" data-track-detail="templates.standards">Recruiting standards by position</a>: which numbers to put in your subject line.</li>
  </ul>
  <p class="guide-cta"><a class="btn btn-peach" href="email-coach.html" data-track="guide_click" data-track-detail="templates.email_coach_btn">Write my email free</a></p>
  {feature_line("templates")}
"""
    faq = [
        ("What should the subject line of a recruiting email say?",
         "Your grad year and position, your name, your best number and your high school and state, for example: 2029 RHP | Jake Miller | 84 FB | Example HS, GA (a made-up player)."),
        ("How long should an email to a college baseball coach be?",
         "Short. Each template on this page is under 150 words: who you are, why that school, your best numbers, a film link and how to reach your coach."),
        ("When can college baseball coaches email you back?",
         "You can email any time. NCSA reports that Division I baseball coaches can't communicate with recruits about recruiting until August 1 before junior year. Division II coaches may communicate at any time. Confirm with the NCAA or the school, since rules change."),
        ("What should a recruiting email signature include?",
         "Prep Baseball Report suggests your name, high school, grad year, email address and phone number, plus, if you like, a social media link and your summer or fall team."),
        ("Should I send the same email to every coach?",
         "No. Change the coach's name, the school and your reason for that school every time, and send each email to one coach."),
    ]
    script = ("document.querySelectorAll('.tpl-copy').forEach(function(b){b.addEventListener('click',function(){"
              "var t=document.getElementById(b.dataset.copy).textContent;var done=function(){b.textContent='Copied';setTimeout(function(){b.textContent='Copy';},2000);};"
              "if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).then(done,function(){sel(b);});}else{sel(b);}"
              "});});function sel(b){var p=document.getElementById(b.dataset.copy),r=document.createRange();r.selectNodeContents(p);var s=getSelection();s.removeAllRanges();s.addRange(r);b.textContent='Selected: copy it';}")
    return page("baseball-recruiting-email-templates.html",
                "College Baseball Recruiting Email Templates (Copy and Paste)",
                "Copy-and-paste emails to college baseball coaches: a subject line formula, 5 templates under 150 words, what goes in a signature and when coaches can reply.",
                "College baseball recruiting email templates", "Recruiting email templates",
                "Copy a template, fill in the brackets and send it yourself, one coach at a time. Start the subject line with your <b>grad year, position, name, best number and school</b>, keep the email <b>under 150 words</b>, and link film a coach can open in one tap.",
                body, faq, script)


# ------------------------------------------------------------------ 2. standards by position
LEVELS = [("p4", "Power 4 D1"), ("mid", "Mid-major D1"), ("low", "Lower D1"), ("d2", "D2"), ("d3", "D3"), ("naia", "NAIA"), ("juco", "JUCO")]
GROUPS = {"C": ["C"], "1B": ["1B"], "3B": ["3B"], "1B/3B": ["1B", "3B"], "2B/SS": ["2B", "SS"], "OF": ["LF", "CF", "RF"]}
CALIBRATION = [("https://www.prepbaseballreport.com/news/IN/data-dive---new-age--early-recruiting", "Prep Baseball (PBR) Indiana, Data Dive: 'New Age' Early Recruiting"),
               ("https://www.prepbaseballreport.com/news/WI/new-age-recruiting-round-up", "Prep Baseball (PBR) Wisconsin, New Age Recruiting Round-up")]


def fml_marks():
    out = subprocess.run(["node", os.path.join(ROOT, "tools", "fml_thresholds.js")], capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def source_list(ids):
    """{id: (url, title)} for the benchmark sources the shown cells use, from the data files themselves."""
    meta = {}
    for f in ("level-benchmarks-v1.0.json", "level-benchmarks-v1.2-fills.json", "level-benchmarks-v1.3-nc2026.json"):
        for s in json.load(open(os.path.join(ROOT, "data", f), encoding="utf-8")).get("sources", []):
            meta.setdefault(s["id"], s)
    names = {"NC26": "NextCommit, How to get recruited for college baseball (October 2026)",
             "NC": "NextCommit, College baseball recruiting standards by division (March 2026)",
             "UU": "Uncommitted University, 60-yard dash benchmarks by level"}
    return [(meta[i]["url"], names.get(i, meta[i].get("title") or meta[i]["publisher"])) for i in ["NC26", "NC", "UU", "NCC", "GB", "TP"] if i in ids and i in meta]


def fmt(v, unit):
    return f"{v:.2f}" if unit == "seconds" else (f"{v:g}+")


def grid(marks, caption, cols, used, note):
    """cols: [(header, group, tool)]. A group whose positions differ would be split; the builder asserts they match."""
    cells = {}
    for head, grp, tool in cols:
        for lv, _ in LEVELS:
            vals = {(marks[p][lv][tool]["thr"], marks[p][lv][tool]["unit"]) for p in GROUPS[grp]}
            assert len(vals) == 1, (grp, lv, tool, vals)
            t = marks[GROUPS[grp][0]][lv][tool]
            cells[(head, lv)] = t
            used.add(t["source"])
    same = all(cells[(h, "d3")]["thr"] == cells[(h, "naia")]["thr"] for h, _, _ in cols)
    rows = []
    for lv, name in LEVELS:
        if same and lv == "naia":
            continue
        label = "D3 / NAIA" if same and lv == "d3" else name
        if any(cells[(h, lv)]["est"] for h, _, _ in cols):
            label += " (est.)"
        rows.append(f'<tr><th scope="row">{e(label)}</th>' + "".join(f'<td>{fmt(cells[(h, lv)]["thr"], cells[(h, lv)]["unit"])}</td>' for h, _, _ in cols) + "</tr>")
    head = '<tr><th scope="col">Level</th>' + "".join(f'<th scope="col">{h}</th>' for h, _, _ in cols) + "</tr>"
    return (f'  <div class="guide-scroll" tabindex="0" role="region" aria-label="{e(caption)}"><table class="guide-table guide-table--grid">\n'
            f'    <caption>{e(caption)}</caption>\n    <thead>{head}</thead>\n    <tbody>\n      ' + "\n      ".join(rows) + "\n    </tbody>\n  </table></div>\n"
            f'  <p class="guide-src">{note}</p>'), cells


def build_standards():
    m = fml_marks()
    used = set()
    ev, evc = grid(m, "Exit velocity, mph and up", [("C", "C", "hitting"), ("1B/3B", "1B/3B", "hitting"), ("2B/SS", "2B/SS", "hitting"), ("OF", "OF", "hitting")], used,
                   "Top exit velocity off the bat, in mph. A plus sign means that number or higher.")
    run, runc = grid(m, "60-yard dash, seconds or faster", [("C", "C", "running"), ("1B", "1B", "running"), ("3B", "3B", "running"), ("2B/SS", "2B/SS", "running"), ("OF", "OF", "running")], used,
                     "Electronic or laser timing is the fairest comparison. Hand times usually read faster.")
    arm, armc = grid(m, "Arm strength: position velo (mph and up) and catcher pop time (seconds or faster)",
                     [("1B/3B IF velo", "1B/3B", "throwing"), ("2B/SS IF velo", "2B/SS", "throwing"), ("OF velo", "OF", "throwing"), ("C pop time", "C", "throwing")], used,
                     "Infield and outfield velo is the speed of a throw across the field, in mph. Pop time is glove to glove on a throw to second base.")
    v = lambda c, h, lv: c[(h, lv)]["thr"]
    intro = (f"For Power 4 Division I, Find My Level looks for about <b>{v(evc, '2B/SS', 'p4'):g}+ mph exit velo</b> ({v(evc, '1B/3B', 'p4'):g}+ at first and third base), "
             f"a <b>{v(runc, '2B/SS', 'p4'):.2f} 60-yard dash</b> for middle infielders and outfielders, and a <b>{v(armc, 'C pop time', 'p4'):.2f} pop time</b> for catchers. "
             f"At D3 and NAIA the marks are about {v(evc, '2B/SS', 'd3'):g} to {v(evc, '1B/3B', 'd3'):g} mph, a {v(runc, '2B/SS', 'd3'):.1f} to {v(runc, 'OF', 'd3'):.1f} 60 and a {v(armc, 'C pop time', 'd3'):.2f} pop. "
             "These are guidelines, not requirements.")
    srcs = source_list(used)
    body = f"""
  <p class="guide-cta"><a class="btn btn-peach" href="find-my-level.html" data-track="guide_click" data-track-detail="standards.fml">Compare your numbers free</a></p>

  <h2>Exit velocity by position</h2>
{ev}

  <h2>60-yard dash by position</h2>
{run}

  <h2>Arm strength and pop time</h2>
{arm}
  <p>Pitchers: see <a href="college-baseball-pitching-velocity.html" data-track="guide_click" data-track-detail="standards.velocity">how hard you need to throw to pitch in college</a>.</p>

  <h2>How these numbers work</h2>
  <ul>
    <li><b>They are the same marks Find My Level uses.</b> Each is the low end of a published range for that level and position, so a player at the mark is inside the range where that level's recruits land.</li>
    <li><b>They were checked against real commits.</b> Prep Baseball (PBR) published averages for groups of early commits. Where the average commit at a level missed a published range edge, the mark was moved to that average.</li>
    <li><b>Est. means estimated.</b> Lower D1 is set halfway between mid-major D1 and D2. JUCO is set equal to D3/NAIA where no JUCO number is published.</li>
    <li><b>No single number decides it.</b> Coaches weigh every tool, your film, your size, grades and how you compete. Nothing here guarantees a roster spot, an offer or a scholarship.</li>
  </ul>
  <p class="guide-src">Sources: {src(*srcs)}. Checked against {src(*CALIBRATION)}. Checked December 2026.</p>

  <h2>Next steps</h2>
  <ul>
    <li><a href="find-my-level.html" data-track="guide_click" data-track-detail="standards.fml_list">Find My Level</a>: enter your numbers and see which levels they fit, free.</li>
    <li><a href="colleges.html" data-track="guide_click" data-track-detail="standards.colleges">College Finder</a>: search programs by level and state.</li>
    <li><a href="baseball-recruiting-email-templates.html" data-track="guide_click" data-track-detail="standards.templates">Recruiting email templates</a>: put your best number in the subject line.</li>
  </ul>
  {feature_line("standards")}
"""
    faq = [
        ("What exit velocity do you need to play Division I baseball?",
         f"Find My Level's marks are {v(evc, '2B/SS', 'p4'):g}+ mph for Power 4 middle infielders, outfielders and catchers and {v(evc, '1B/3B', 'p4'):g}+ mph at first and third base; "
         f"{v(evc, '2B/SS', 'mid'):g} to {v(evc, '1B/3B', 'mid'):g} mph for mid-major Division I. They are guidelines, not requirements."),
        ("What is a good 60-yard dash time for college baseball?",
         f"For middle infielders, Find My Level's marks are {v(runc, '2B/SS', 'p4'):.2f} for Power 4, {v(runc, '2B/SS', 'mid'):.2f} for mid-major Division I, "
         f"{v(runc, '2B/SS', 'd2'):.2f} for D2 and {v(runc, '2B/SS', 'd3'):.2f} for D3 and NAIA. Outfield marks are the same or a little slower, and first base, third base and catcher marks are slower."),
        ("What pop time do college catchers need?",
         f"Find My Level's marks are {v(armc, 'C pop time', 'p4'):.2f} seconds for Power 4, {v(armc, 'C pop time', 'mid'):.2f} for mid-major Division I, "
         f"{v(armc, 'C pop time', 'd2'):.2f} for D2 and {v(armc, 'C pop time', 'd3'):.2f} for D3 and NAIA, glove to glove on a throw to second base."),
        ("Are these recruiting standards requirements?",
         "No. They come from published recruiting guidelines, not NCAA, NAIA or NJCAA rules. Each coach decides what a player needs, and film, size, grades and how you compete count too."),
        ("Do these numbers match Find My Level?",
         "Yes. The tables on this page are built from the same data Find My Level uses, so the marks are the same. Find My Level also weighs all your numbers together and asks how each was measured."),
    ]
    desc = "Exit velo, 60 time, arm strength and pop time by position for Power 4, mid-major D1, D2, D3, NAIA and JUCO. The same marks Find My Level uses."
    return page("college-baseball-recruiting-standards.html",
                "College Baseball Recruiting Standards by Position: Exit Velo, 60 Time, Pop Time", desc,
                "College baseball recruiting standards by position", "Recruiting standards by position", intro, body, faq)


# ------------------------------------------------------------------ 3. middle school
NCSA_HOW = ("https://www.ncsasports.org/baseball/how-to-get-recruited", "NCSA, How to get recruited for college baseball")
PITCH_SMART = ("https://www.mlb.com/pitch-smart", "MLB and USA Baseball, Pitch Smart")


def build_middle():
    contact = [
        ("NCAA Division I", "August 1 before junior year", "September 1 of junior year"),
        ("NCAA Division II", "Any time", "June 15 after sophomore year"),
        ("NCAA Division III", "No date limit", "After sophomore year"),
        ("NAIA", "No date limit", "No date limit"),
        ("Junior college", "No set calendar", "No set calendar"),
    ]
    compare = [
        ("College coach contact", "Very little. Division I coaches can't recruit you yet.", "Opens up by level. Division I starts August 1 before junior year."),
        ("Grades", "Build habits. Only a high school course on your high school transcript can count.", "NCAA core courses count from 9th grade."),
        ("Film", "Practice filming good clips.", "A short highlight video a coach can open in one tap."),
        ("Numbers", "Track your own progress.", 'Compare with <a href="college-baseball-recruiting-standards.html" data-track="guide_click" data-track-detail="middle.standards">college standards by position</a>.'),
        ("Emailing coaches", "Not needed yet.", 'Short, personal emails to schools on your list (<a href="baseball-recruiting-email-templates.html" data-track="guide_click" data-track-detail="middle.templates">templates</a>).'),
    ]
    rows1 = "\n      ".join(f'<tr><th scope="row">{a}</th><td>{b}</td><td>{c}</td></tr>' for a, b, c in contact)
    rows2 = "\n      ".join(f'<tr><th scope="row">{a}</th><td>{b}</td><td>{c}</td></tr>' for a, b, c in compare)
    body = f"""
  <p class="guide-cta"><a class="btn btn-peach" href="recruiting-roadmap.html" data-track="guide_click" data-track-detail="middle.roadmap">See the recruiting roadmap</a></p>

  <h2>When college coaches can contact you</h2>
  <div class="guide-scroll" tabindex="0" role="region" aria-label="When college coaches can contact you"><table class="guide-table">
    <caption>When college baseball coaches can contact you, by level</caption>
    <thead><tr><th scope="col">Level</th><th scope="col">Calls, texts and emails from coaches</th><th scope="col">In person, off campus</th></tr></thead>
    <tbody>
      {rows1}
    </tbody>
  </table></div>
  <p class="guide-src">Sources: {src(NCSA_RULES, NCAA_D1, NCAA_D2)}. Rules change, so confirm with the NCAA, the NAIA, the NJCAA or the school's compliance office.</p>
  <p>Even where the rules allow contact, NCSA says college baseball coaches mainly start evaluating players in their sophomore and junior years of high school. You can email a coach at any time, but there's no rush in middle school.</p>
  <p class="guide-src">Source: {src(NCSA_HOW)}.</p>

  <h2>What to do, grade by grade</h2>
  <h3>6th and 7th grade</h3>
  <ul>
    <li><b>Play a lot, at more than one position.</b> Learn sound throwing and hitting mechanics before chasing velocity.</li>
    <li><b>Protect your arm.</b> Follow the pitch counts and rest days in {src(PITCH_SMART)}.</li>
    <li><b>Build school habits.</b> The math and English you take now set up the high school classes colleges look at.</li>
  </ul>
  <h3>8th grade</h3>
  <ul>
    <li><b>Ask your school counselor about high school courses,</b> like Algebra I. The NCAA counts a course taken before 9th grade only if your high school lists it as an approved core course and it's on your high school transcript with a grade and credit.</li>
    <li><b>Start tracking your numbers</b> at practice or a training facility, so you can see progress. A showcase isn't needed yet.</li>
    <li><b>Learn to film.</b> See <a href="baseball-recruiting-video.html" data-track="guide_click" data-track-detail="middle.video">how to make a baseball recruiting video</a>.</li>
  </ul>
  <h3>Summer before 9th grade</h3>
  <ul>
    <li><b>Pick 9th grade classes from your high school's list of NCAA-approved core courses.</b> Core courses start counting in 9th grade.</li>
    <li><b>Plan summer and fall baseball with your family:</b> high school tryouts and a team that fits your level.</li>
    <li><b>Get stronger and stay healthy</b> for your first high school season.</li>
    <li><b>Read the <a href="recruiting-roadmap.html" data-track="guide_click" data-track-detail="middle.roadmap_list">recruiting roadmap</a></b> so you know what's coming in 9th and 10th grade.</li>
  </ul>
  <p class="guide-src">Source: {src(NCAA_CORE)}.</p>

  <h2>Middle school vs. high school</h2>
  <div class="guide-scroll" tabindex="0" role="region" aria-label="Middle school vs. high school"><table class="guide-table guide-table--2">
    <caption>What changes when you start high school</caption>
    <thead><tr><th scope="col"></th><th scope="col">Middle school</th><th scope="col">High school</th></tr></thead>
    <tbody>
      {rows2}
    </tbody>
  </table></div>

  <h2>Next: high school</h2>
  <p>When 9th grade starts, switch to the <a href="recruiting-roadmap.html" data-track="guide_click" data-track-detail="middle.roadmap_next">recruiting roadmap</a>: a plan by class year with the dates that matter. To see where your numbers are today, try <a href="find-my-level.html" data-track="guide_click" data-track-detail="middle.fml_list">Find My Level</a>, free.</p>
  <p class="guide-cta"><a class="btn btn-peach" href="find-my-level.html" data-track="guide_click" data-track-detail="middle.fml">Check your numbers free</a></p>
  {feature_line("middle_school")}
"""
    faq = [
        ("Can college coaches recruit middle school baseball players?",
         "Not really. Division I baseball coaches can't start recruiting calls, texts or emails until August 1 before junior year, and NCSA says college baseball coaches mainly start evaluating players in their sophomore and junior years of high school. A player can email a coach at any time."),
        ("Do middle school grades count for NCAA eligibility?",
         "Generally no. NCAA core courses count from 9th grade. A high school course taken in 8th grade, like Algebra I, can count only if the high school lists it as an approved core course and it's on the high school transcript with a grade and credit."),
        ("When should a baseball player start the recruiting process?",
         "Get ready in middle school with skills, arm care and grades. The recruiting steps, like film, a school list and emails to coaches, start in high school, and the recruiting roadmap lays them out by class."),
        ("What should a player do the summer before 9th grade?",
         "Pick 9th grade classes from the high school's list of NCAA-approved core courses, plan summer and fall baseball, get stronger and read the recruiting roadmap."),
    ]
    return page("middle-school-baseball-recruiting.html",
                "Middle School Baseball Recruiting: What to Do Before High School",
                "College coaches can't really recruit middle schoolers. What to do in 6th and 7th grade, 8th grade and the summer before 9th, and when grades start to count.",
                "Middle school baseball recruiting: what to do before high school", "Middle school recruiting",
                "College coaches can't really recruit middle schoolers. Division I baseball coaches can't start recruiting calls, texts or emails until <b>August 1 before junior year</b>, and most evaluation happens in high school. Use middle school to build skills, stay healthy and get ready for <b>9th grade, when NCAA core courses start to count</b>.",
                body, faq)


if __name__ == "__main__":
    import sys
    which = sys.argv[1:] or ["templates", "standards", "middle"]
    if "middle" in which:
        build_middle(); print("wrote middle-school-baseball-recruiting.html")
    if "templates" in which:
        build_templates(); print("wrote baseball-recruiting-email-templates.html")
    if "standards" in which:
        build_standards(); print("wrote college-baseball-recruiting-standards.html")
