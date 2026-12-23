#!/usr/bin/env python3
"""Writes faq/index.html. The visible questions and the FAQPage JSON-LD come from the same list,
so they always match. Header and footer are copied from baseball-player-features.html.
Run:  python3 tools/build_faq.py
"""
import html, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "https://peachstaterecruits.com/faq/"
IG = "https://ig.me/m/peachstaterecruits"

# (question, answer html). Plain text for JSON-LD is the answer with tags removed.
QA = [
 ("How do I get started?",
  f'Send a direct message to <a href="{IG}" target="_blank" rel="noopener">@peachstaterecruits</a> on Instagram, or choose a package and check out on the <a href="/#packages">Packages</a> section of this site. After that, you send us the photo and clips.'),
 ("What packages do you offer?",
  'There are three one-time packages, with no contracts or subscriptions: Basic for $25, Pro for $49.99 and Elite for $99.99. Every package includes one free remake. <a href="/#packages">See the full package details</a>.'),
 ("What does the Basic package include?",
  'Basic is $25. It includes a custom cover graphic, a 3-clip highlight edit, a scouting-style write-up, an Instagram collab post and a player profile page on our site, with up to 3 clips.'),
 ("What does the Pro package include?",
  'Pro is $49.99. It includes everything in Basic, plus a 60 to 90 second coach-ready highlight video (horizontal, no music), a player stat card graphic and files delivered to you in HD, with up to 8 clips.'),
 ("What does the Elite package include?",
  'Elite is $99.99. It includes everything in Pro, plus a one-page recruiting PDF with your video link, metrics, stats, grades and contact info, a coach intro email written for your position and grad year, a schedule graphic of your upcoming tournaments, showcases and camps, and priority turnaround, with unlimited clips.'),
 ("How do I pay?",
  f'Pay by card, Apple Pay or Google Pay at the secure checkout on this site. If you would rather not check out on the site, message <a href="{IG}" target="_blank" rel="noopener">@peachstaterecruits</a> on Instagram with the package you want and we will reply with how to pay. We never see or store your card number.'),
 ("What do I need to send?",
  'Your 3 best clips and one cover photo. A clear vertical action photo or portrait works well. We also ask for the player\'s name, position or positions, class (graduation year), school and Instagram handle so we can tag it. There is an optional additional information box if you want to tell us anything else, such as stats, highlights or your travel team.'),
 ("How do I send my clips and photo?",
  'Use our <a href="/upload/">upload page</a>. Upload the original files straight from your phone so the quality stays full. Instagram shrinks videos that are sent in a message, so a clip saved from a message or app will look worse than the original.'),
 ("How long does it take?",
  'Within an hour of receiving your clips. We send it to you to approve before it posts, and Elite orders are handled first.'),
 ("Where will my feature post?",
  'On <a href="https://www.instagram.com/peachstaterecruits/" target="_blank" rel="noopener">@peachstaterecruits</a> as an Instagram collab post, so it is also shared to your own followers.'),
 ("What is on my player profile page?",
  'Your own page on peachstaterecruits.com with your feature cover, film, metrics, school or team, hometown and a short coach summary. You can send the link to coaches. The contact button goes to an email your family approves. Until a family adds one, it goes to Peach State Recruits on Instagram and we pass messages along. We never show a home address or phone number. For players under 18, a parent or guardian approves anything that goes on a public page.'),
 ("How does my login work?",
  'Your profile page comes with a username and password from us. Sign in on the <a href="/account.html" rel="nofollow">featured player login</a> page to update your profile, metrics and videos. If you need a login or a reset, message <a href="' + IG + '" target="_blank" rel="noopener">@peachstaterecruits</a> on Instagram.'),
 ("What should I do after my feature goes live?",
  'Share the post to your Instagram story and tag @peachstaterecruits. It helps more people see your feature.'),
 ("Can my teammates get a feature too?",
  f'Yes. If a teammate wants a feature, send them our way. They can message <a href="{IG}" target="_blank" rel="noopener">@peachstaterecruits</a> on Instagram or choose a package on this site.'),
 ("What if I need a change or have a problem?",
  f'Message <a href="{IG}" target="_blank" rel="noopener">@peachstaterecruits</a> on Instagram. Every package includes one free remake: if something is not right, tell us what to change and we will remake it at no charge. If something is still not right with your order, we will work with you to fix it. You can also ask us to take your profile down at any time.'),
 ("Is Peach State Recruits real?",
  'Yes. Every player we have featured has a public profile page on this site, and you can <a href="/players.html">browse all featured players</a>. Our features post on the @peachstaterecruits Instagram account, and our Instagram totals show 5M+ views on our features as of December 2026.'),
 ("Do you guarantee offers or scholarships?",
  'No. We make your game easy for coaches to see. Your play and your outreach do the rest.'),
]

def plain(s):
    return html.unescape(re.sub(r"<[^>]+>", "", s)).strip()

src = open(os.path.join(ROOT, "baseball-player-features.html"), encoding="utf-8").read()
header = re.search(r"<header class=\"nav\">.*?</header>", src, re.S).group(0)
footer = re.search(r"<footer>.*?</footer>", src, re.S).group(0)

def absolutize(block):
    def fix(m):
        h = m.group(2)
        if re.match(r"(https?:|mailto:|tel:|/|#)", h): return m.group(0)
        if re.match(r"index\.html(#|$)", h): return f'{m.group(1)}="/{h[10:]}"'  # the home page is "/", never "/index.html"
        return f'{m.group(1)}="/{h}"'
    return re.sub(r'\b(href|src)="([^"]*)"', fix, block)

header, footer = absolutize(header), absolutize(footer)
if 'href="/faq/"' not in footer:
    footer = footer.replace('<a href="/#faq">FAQ</a>', '<a href="/#faq">FAQ</a>\n      <a href="/faq/">How a feature works</a>', 1)

TITLE = "How a Player Feature Works: FAQ | Peach State Recruits"
DESC = "How a Peach State Recruits baseball player feature works, start to finish: packages, payment, what to send, timing, your profile page and what to do if you need a change."
OG_DESC = "Answers about getting a baseball player feature from Peach State Recruits: packages, how to pay, what to send, timing, your profile page and support."

faq_ld = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
    {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": plain(a)}} for q, a in QA]}
crumb_ld = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
    {"@type": "ListItem", "position": 1, "name": "Home", "item": "https://peachstaterecruits.com/"},
    {"@type": "ListItem", "position": 2, "name": "How a Player Feature Works", "item": URL}]}
ld = lambda o: '<script type="application/ld+json">' + json.dumps(o, ensure_ascii=False, separators=(",", ":")) + "</script>"

items = "\n".join(f"      <details><summary>{html.escape(q)}</summary><p>{a}</p></details>" for q, a in QA)

page = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<base href="/">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{TITLE}</title>
<meta name="description" content="{html.escape(DESC)}">
<link rel="canonical" href="{URL}">
<meta property="og:url" content="{URL}">
<meta property="og:type" content="website">
<meta property="og:title" content="{TITLE}">
<meta property="og:description" content="{html.escape(OG_DESC)}">
<meta property="og:image" content="https://peachstaterecruits.com/images/share.jpg?v=12">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{TITLE}">
<meta name="twitter:description" content="{html.escape(OG_DESC)}">
<meta name="twitter:image" content="https://peachstaterecruits.com/images/share.jpg?v=12">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon.png">
<link rel="icon" sizes="any" href="/favicon.ico">
<link rel="apple-touch-icon" href="/images/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png">
<meta name="theme-color" content="#0c162c">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,600;0,700;0,800;1,700;1,800&family=Barlow:wght@400;500;600;700&display=swap"><link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,600;0,700;0,800;1,700;1,800&family=Barlow:wght@400;500;600;700&display=swap" rel="stylesheet" media="print" onload="this.media='all'"><noscript><link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,600;0,700;0,800;1,700;1,800&family=Barlow:wght@400;500;600;700&display=swap" rel="stylesheet"></noscript>
<link rel="stylesheet" href="/styles.css?v=124">
<link rel="stylesheet" href="/recruiting/rec.css?v=64">
<link rel="stylesheet" href="/faq/faq.css?v=2">
{ld(faq_ld)}
{ld(crumb_ld)}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
{header}
<main id="main" class="rc-page lp faq-page">
<section class="rc-intro">
  <div class="rc-wrap">
    <nav class="pf-crumbs lp-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <span>How a Player Feature Works</span></nav>
    <h1>How a feature works</h1>
    <p>From your first message to your live profile page, here is how a Peach State Recruits baseball player feature works. Questions that are not covered here? Message <a class="rc-link" href="{IG}" target="_blank" rel="noopener">@peachstaterecruits</a> on Instagram.</p>
    <p class="lp-cta"><a class="btn btn-peach" href="/#packages">See packages</a> <a class="btn btn-line" href="/players.html">See featured players</a></p>
  </div>
</section>
<div class="rc-wrap rc-body lp-body">
  <div class="faq faq-single">
{items}
  </div>
</div>
</main>
{footer}
<script src="/config.js?v=56"></script>
<script src="/shared.js?v=83"></script>
<script>document.getElementById("copy").textContent = "\\u00a9 " + new Date().getFullYear() + " Peach State Recruits"; try {{ window.PSR.logoMark(window.PSR_CONFIG || {{}}); window.PSR.initNav(); window.PSR.applyCheckoutCopy(window.PSR_CONFIG || {{}}); }} catch (e) {{}}</script>
</body>
</html>
'''
open(os.path.join(ROOT, "faq", "index.html"), "w", encoding="utf-8").write(page)
print("wrote faq/index.html with", len(QA), "questions")
