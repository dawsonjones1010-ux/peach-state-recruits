#!/usr/bin/env python3
"""Writes llms.txt, the plain-language guide to the site for AI assistants (https://llmstxt.org).

Packages and prices come from config.js and the player list from the same source as the player pages,
so the file stays current. tools/build_stubs.py calls build() every time player pages are built.
Run on its own from the repo root:  python3 tools/build_llms.py

Only facts the site itself states go in here. Never add metrics, results or promises that aren't on the site.
"""
import html
import json
import os
import re

SITE = "https://peachstaterecruits.com"


def _packages():
    js = open("config.js", encoding="utf-8").read()
    block = js[js.index("packages:"):js.index("profileAddon")]
    out = []
    for chunk in re.split(r"\n    \{", block)[1:]:
        get = lambda k: (re.search(rf'{k}:\s*"([^"]*)"', chunk) or [None, ""])[1]
        price = re.search(r"price:\s*([\d.]+)", chunk)
        feats = re.search(r"features:\s*\[(.*?)\]", chunk, re.S)
        out.append({
            "name": get("name"), "price": float(price.group(1)) if price else None, "tagline": get("tagline"),
            "clips": get("clips"), "features": re.findall(r'"([^"]*)"', feats.group(1)) if feats else [],
        })
    renew = re.search(r'renewal:\s*"([^"]*)"', js)
    turnaround = re.search(r'clock:\s*"([^"]*)"', js)
    revisions = re.search(r'revisions:\s*"([^"]*)"', js)
    return out, (renew.group(1) if renew else ""), (turnaround.group(1) if turnaround else ""), (revisions.group(1) if revisions else "")


def _money(v):
    return f"${v:,.0f}" if v == int(v) else f"${v:,.2f}"


def _from_page(slug):
    """Name, class and position from a built player page title, for players the list didn't describe."""
    try:
        t = re.search(r"<title>(.*?)</title>", open(f"player/{slug}/index.html", encoding="utf-8").read(), re.S).group(1)
    except Exception:
        return {"slug": slug, "name": slug.replace("-", " ").title()}
    m = re.match(r"\s*(.*?)(?: Baseball)?, (\d{4}) ([^,|]+?)\s*[,|]", html.unescape(t))
    return {"slug": slug, "name": m.group(1), "gradYear": int(m.group(2)), "position": m.group(3)} if m else {"slug": slug, "name": slug.replace("-", " ").title()}


def _player_line(p):
    bits = [x for x in [p.get("position"), f"Class of {p['gradYear']}" if p.get("gradYear") else "", p.get("school")] if x]
    return f"- [{p.get('name') or p['slug']}]({SITE}/player/{p['slug']}/): " + ", ".join(bits)


def build(players=None):
    if players is None:
        players = json.load(open("players.json", encoding="utf-8"))
    seen, rows = set(), []
    for p in players:
        slug = p.get("slug")
        if not slug or slug in seen or p.get("active") is False or not os.path.isdir(f"player/{slug}"):
            continue
        seen.add(slug)
        rows.append(p if p.get("name") else _from_page(slug))
    for d in sorted(os.listdir("player")) if os.path.isdir("player") else []:
        if d not in seen and os.path.isfile(f"player/{d}/index.html") and "noindex" not in open(f"player/{d}/index.html", encoding="utf-8").read():
            seen.add(d)
            rows.append(_from_page(d))
    rows.sort(key=lambda p: (p.get("gradYear") or 9999, (p.get("name") or "").lower()))
    years = sorted({p["gradYear"] for p in rows if p.get("gradYear")})
    pkgs, renew, turnaround, revisions = _packages()
    low = min(p["price"] for p in pkgs if p["price"])

    L = []
    L.append("# Peach State Recruits\n")
    L.append(f"> Baseball recruiting media for high school and travel ball players across the United States. "
             f"We make Instagram player features, coach-ready highlight videos and public player profile pages, from {_money(low)}, "
             "and offer free recruiting tools: Find My Level, College Finder, Camp Finder and Email Coach. "
             "Home base is Instagram, @peachstaterecruits.\n")
    L.append("Key facts:\n")
    L.append("- Our features have 5M+ views, @peachstaterecruits has 12K+ followers, and we have featured 500+ players.")
    L.append("- The College Finder covers 1,600+ college baseball programs, from NCAA Division I to junior college.")
    L.append("- We are a media service, not a recruiting agency. We never guarantee offers, scholarships, commitments or contact from coaches.")
    L.append("- Players under 18 are featured with a parent's or guardian's approval. Profile pages never show a home address or phone number; contact goes through Instagram.")
    L.append("")

    L.append("## Packages\n")
    L.append("One-time prices in US dollars. Pay by card on the website (Stripe), or start by Instagram DM to @peachstaterecruits.\n")
    for p in pkgs:
        L.append(f"- **{p['name']}, {_money(p['price'])}**: {p['tagline']} {p['clips']}. Includes: " + "; ".join(p["features"]) + ".")
    extra = [x for x in [f"Turnaround: {turnaround[0].lower() + turnaround[1:]}." if turnaround else "",
                         f"{revisions}." if revisions else "", renew] if x]
    L.extend(f"- {x}" for x in extra)
    L.append(f"- Teams and clubs: bulk pricing, with every player featured individually and a team page. DM @peachstaterecruits for a quote. See [Team packages]({SITE}/teams/).")
    L.append("")

    L.append("## How a feature works\n")
    L.append(f"- [Baseball player features]({SITE}/baseball-player-features.html): what a feature includes, examples and prices")
    L.append(f"- [See Real Features]({SITE}/features/): completed Basic examples with highlight video, cover graphic, write-up and player profile")
    L.append(f"- [FAQ]({SITE}/faq/): packages, payment, what to send, timing, the profile page and how to ask for a change")
    L.append(f"- [About]({SITE}/about.html): what Peach State Recruits does and how a feature is made")
    L.append("")

    L.append("## Free recruiting tools\n")
    L.append("All free. Schools, email drafts and camps can be saved to My Recruiting.\n")
    L.append(f"- [Start Here: recruiting roadmap]({SITE}/recruiting-roadmap.html): how to get recruited for college baseball, step by step, with a timeline by grade")
    L.append(f"- [Find My Level]({SITE}/find-my-level.html): enter a player's metrics and compare them with published college baseball benchmarks, D1 to JUCO. About 2 minutes, no sign-up")
    L.append(f"- [College Finder]({SITE}/colleges.html): 1,600+ college baseball programs by level, state and conference, with official athletics links, College Scorecard academics and roster breakdowns by class and position for 250+ programs")
    L.append(f"- [Camp Finder]({SITE}/camps.html): upcoming college baseball prospect camps with dates, prices, eligible grades and registration links")
    L.append(f"- [Email Coach]({SITE}/email-coach.html): how to email a college baseball coach, and a free tool that drafts a personal email from the player's own details")
    L.append(f"- [My Recruiting]({SITE}/my-recruiting.html): a private workspace for next steps, saved schools, email drafts, a message tracker and saved camps")
    L.append("")

    L.append("## Guides\n")
    L.append(f"- [How to get my son seen by college baseball coaches]({SITE}/how-to-get-my-son-seen-by-college-baseball-coaches.html): a guide for parents: short film, honest numbers and a personal email")
    L.append(f"- [College pitching velocity by level]({SITE}/college-baseball-pitching-velocity.html): published fastball guidelines for D1, D2, D3, NAIA and JUCO (NCSA), with college averages (Rapsodo)")
    L.append(f"- [How to make a baseball recruiting video]({SITE}/baseball-recruiting-video.html): length, camera setup and what to film at each position, plus coach film vs a social feature")
    L.append(f"- [College baseball recruiting email templates]({SITE}/baseball-recruiting-email-templates.html): a subject line formula and 5 copy-and-paste emails to college coaches, each under 150 words, plus what goes in a signature (PBR)")
    L.append(f"- [College baseball recruiting standards by position]({SITE}/college-baseball-recruiting-standards.html): exit velocity, 60-yard dash, infield and outfield velocity and pop time by level, Power 4 to JUCO, the same marks Find My Level uses (NextCommit, checked against PBR commit data)")
    L.append(f"- [Middle school baseball recruiting]({SITE}/middle-school-baseball-recruiting.html): when college coaches can contact players by level, what to do in 6th to 8th grade and the summer before 9th, and when NCAA core courses start to count")
    L.append("")

    L.append("## Featured players\n")
    L.append(f"Every featured player has a public profile with film, metrics and a scouting write-up that coaches can open.\n")
    L.append(f"- [All featured players]({SITE}/players.html): search by name, school or position")
    L.append(f"- [Players by class and position]({SITE}/players/): " + ", ".join(f"[Class of {y}]({SITE}/players/class-of-{y}/)" for y in sorted(set(years) | {int(d[9:]) for d in os.listdir("players") if d.startswith("class-of-") and d[9:].isdigit()}) if os.path.isdir(f"players/class-of-{y}")))
    L.append(f"- By position: [Pitchers]({SITE}/players/pitchers/), [Catchers]({SITE}/players/catchers/), [Infielders]({SITE}/players/infielders/), [Outfielders]({SITE}/players/outfielders/)")
    for d in sorted(os.listdir("teams")) if os.path.isdir("teams") else []:
        page = f"teams/{d}/index.html"
        if os.path.isfile(page):
            t = re.search(r"<title>(.*?)</title>", open(page, encoding="utf-8").read(), re.S)
            name = html.unescape(t.group(1)).split("|")[0].strip() if t else d
            L.append(f"- [{name}]({SITE}/teams/{d}/)")
    L.append("")

    L.append(f"## Player profiles\n")
    L.append(f"{len(rows)} profiles, by graduation class.\n")
    L.extend(_player_line(p) for p in rows)
    L.append("")

    L.append("## Contact\n")
    L.append("- Instagram: [@peachstaterecruits](https://instagram.com/peachstaterecruits). Message us by DM for questions or orders.")
    L.append("- Email: peachstaterecruitshq@gmail.com")
    L.append("")

    L.append("## Optional\n")
    L.append(f"- [Privacy policy]({SITE}/privacy.html)")
    L.append(f"- [Terms]({SITE}/terms.html)")
    L.append(f"- [Sitemap]({SITE}/sitemap.xml)")

    text = "\n".join(L).rstrip() + "\n"
    open("llms.txt", "w", encoding="utf-8").write(text)
    return text


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    t = build()
    print(f"wrote llms.txt ({len(t.splitlines())} lines)")
