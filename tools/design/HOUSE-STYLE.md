# Peach State Recruits house style (Instagram, 1080x1350)

Code: `psr_style.py` (Pillow, no browser). Used by `tools/roster-post/carousel.py` (daily roster carousel) and
`tools/commits-roundup/make_slides.py` (Georgia commits roundup). Research behind it: project file
`peach-state/design/style-study.md`.

## Look in one line
Vintage ballpark, like the logo: deep navy and cream paper, peach as the one loud color, heavy condensed italic
headlines, a film grain over everything and a faint baseball seam. No rounded "app cards", no pills, no gradients-as-decoration.

## Colors (from the logo and the site)
- Navy `#141b29` (dark slides), panel navy `#2c3850`
- Cream paper `#f2e9d8` (light slides), rules `#ddcfb3`
- Peach `#ff8a4c`: the one accent on navy. On cream use burnt `#b84a14` for accent text (readable on cream).
- Bat tan `#d6a46b` and slate `#7d879a`: only as chart fills.
- School color: no stripe across the top of roster slides (removed at Dawson's request, Dec 2026). Accents on roster carousels (big numbers, kickers, tags, highlights, the website in the footer) use the school's own colors from tools/roster-post/school_colors.json: a color that reads well on navy for the navy slides and one that reads well on cream for the cream slides (lightened or darkened when the official color is too dark or too light). Schools not in that file use the color from their logo. Add a school there (slug: [primary, secondary]) before its post if its logo color is off.

## Type (all SIL Open Font License, files in tools/fonts)
- Headlines and names: Barlow Condensed Black Italic, all caps, tight lines (0.84-0.9).
- Big numbers: Anton. One giant number per slide at most (the "hero stat").
- Labels: Barlow Condensed Bold/SemiBold, caps, letter-spaced 0.14-0.18em.
- Sentences: Barlow SemiBold, 33-46px, bold spans in the accent color.
- Never below 20px (source lines). Most text 24px or larger so it reads on a phone.

## Grid
- 72px side margins; brand bar at top (logo, PEACH STATE RECRUITS, section, 01/04 counter).
- Footer: a rule, @peachstaterecruits left, peachstaterecruits.com right. Source line sits just above it.
- Key content inside the middle so Instagram's 3:4 grid crop never cuts it.
- Slides alternate navy and cream so a carousel has rhythm.

## Templates
- Cover (navy): kicker, school or title huge, one hero stat (big Anton number + one plain line), peach "Swipe" tab.
  Field photo, if any, goes behind it as a navy duotone.
- Stat slide (cream): kicker, headline, 2-3 big numbers with labels, slanted bar chart, navy tiles.
- Table slide (navy): Anton numbers, the column that matters tinted peach, zeros dimmed.
- Player/commit card (navy): trading-card frame, peach corner tag "COMMIT 1 OF 6", first name smaller, last name huge,
  college in peach, position as a big faint watermark, stat strip (class, position, high school).
- Closing slide: one ask (send to the group chat / DM LEVEL), in a navy or peach block.

## Rules of thumb
- One idea per slide, one hero number, max ~25 words of sentences.
- Every number from official sources; sources in small print, never hidden.
- Each script prints gapAboveFooter per slide; any value below 0 means text runs into the footer. Look at every slide.
