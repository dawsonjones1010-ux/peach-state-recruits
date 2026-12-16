> Current upgrade: read **docs/history/START_HERE_V24.md** and **docs/history/WEBSITE_RESEARCH_V24.md** first. This source includes the public Recruiting Roadmap and reviewed 2026–27 DI calendar context. Earlier version notes below are historical.

# v22 Find My Level and Email Coach update

Read [docs/history/START_HERE_V22.md](docs/history/START_HERE_V22.md) for the current installation and validation handoff.

# Peach State Recruits website

**Auto-posting from Instagram and player logins:** see `SETUP.md`. Without that setup, the site still works from `players.json`, as described below.

A storefront and player profile pages, built as a plain website. There's no build step and no coding needed to run it.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The storefront: packages, profiles, teams, FAQ |
| `player.html` | The profile page template. One template serves every player |
| `players.json` | **Your player list.** Add a player here to give them a profile |
| `config.js` | **Your settings:** prices, payment links, Instagram, email |
| `styles.css`, `shared.js` | Design and shared code. You don't need to touch these |
| `vercel.json` / `.htaccess` | Make `/player/name` links work on Vercel or Plesk/Apache. `vercel.json` also schedules the daily Instagram sync |
| `admin.html` | Your admin page: sync Instagram, edit players, give logins |
| `account.html` | Player login: players edit their own profile |
| `api/` | Server code for the Instagram sync and logins (runs on Vercel) |
| `supabase/schema.sql` | Database setup, run once in Supabase |

## 1. Turn on card payments (about 15 minutes)

1. In Stripe (or Square), create a **Payment Link** for each product: Basic $25, Pro $49, Elite $99, Profile $49 (a one-time payment, **not** a subscription: the site promises no automatic charges, so you send a renewal reminder and a new link each year) and Team $349.
2. In each link's settings, set "After payment" to redirect to your intake Google Form (clips, cover photo, player info, and parent consent for athletes under 18).
3. Paste each link into `config.js` under `paymentLinks`.

Until a link is pasted in, that button says "Order on Instagram" and opens a DM to @peachstaterecruits, so the site works from day one. Once you add the links, the buttons switch to card checkout automatically.

## 2. Add a player profile

**Preferred:** put the owner-approved cover, clips and write-up in `players-in/<slug>/` and run `bin/add-player.sh <slug>` (see [docs/PUBLISH_PLAYER.md](docs/PUBLISH_PLAYER.md)). That compresses media, rebuilds the share page from `tools/build_stubs.py`, updates `players.json` / the sitemap, and emits the Supabase SQL. Use `--dry-run` first. Do not hand-copy another player's page.

To add a profile by hand, copy one block in `players.json`, change the details and save. The key fields:

- `slug`: the end of their link, e.g. `marcus-reed`, which becomes `yoursite.com/player/marcus-reed`. Use lowercase with dashes.
- `sample`: set to `false` (or delete it) for real players. Samples show a "not a real athlete" banner.
- `active`: set to `false` to hide a profile, for example when a family doesn't renew after their year.
- `coverImage`: path to the feature cover you made, e.g. `images/marcus-reed.jpg` (put the file in an `images` folder). If left empty, a branded cover is generated automatically.
- `video.youtube`: just the YouTube video ID (the part after `v=`). Upload the highlight as **Unlisted** on YouTube.
- `measurables`, `stats`, `academics`: any labels you want. Use whatever baseball labels you want (e.g. Exit velo, 60 time, FB velo).
- Contact: Instagram is the only public contact. Profiles never carry an email, phone number or home address (`contactEmail` is no longer used).

Delete the three sample players once you have real ones.

## 3. Put it online

**Vercel (easiest):** create a new project, upload this folder (or connect it to a GitHub repo), and deploy. Then add your domain under Domains.

**Plesk:** upload every file, including `.htaccess`, to `httpdocs`.

Profile links then look like `yourdomain.com/player/jordan-hayes`. The "Copy profile link" button on each profile copies that link.

## Rules this site keeps

- No guarantees of offers, scholarships or college interest (see the footer and FAQ).
- Parent or guardian approval before anything about a minor goes on a public page.
- Contact goes to an approved email only.

## 4. Your logo and link previews

- **Logo:** put your logo file in `images` (e.g. `images/logo.png`) and set `logoImage: "images/logo.png"` in `config.js`. Until then, the site shows only the script wordmark.
- **Link previews:** `images/share.jpg` (built by `tools/build_share.py`) is the picture that appears when someone texts or DMs a site link. Important type sits in a centered 630×630 safe zone so Instagram's square crop does not chop the headline. Pages point at the absolute URL `https://peachstaterecruits.com/images/share.jpg?v=12`; bump the `?v=` if you change the image so apps fetch the new file. Player profile links use that player's own `images/og/<slug>.jpg` card instead.

## Design refresh (v2, Nov 2026)

- New look: navy + peach design system in `styles.css` (Inter for text, Barlow Condensed for headlines, script wordmark kept).
- Homepage: three featured examples, packages with a collapsible comparison, and a sticky "Get featured" bar on phones. The full player directory lives on `players.html` (search, class-year and position filters). The site is baseball only; players tagged with another sport are never shown publicly. Everything still reads from `config.js` and `players.json` (or Supabase).
- Profile pages: key measurables up top, one-tap Share (phone share sheet or copy link), a QR code drawn on the device, and a print-friendly one-page sheet.
- `vendor/qrcode.min.js` is the QR code library (MIT license). It only loads on profile pages.
- After changing `styles.css` or a `.js` file, bump the `?v=` number where it's linked in the `.html` files so visitors get the new version.

## Player share pages (link previews)
Each published player has a static page at `player/<slug>/index.html` with that player's title,
description and preview image (`images/og/<slug>.jpg`) baked in, so links pasted into iMessage,
Instagram DMs, X or Facebook show the player's card. They are built from `player.html` by:

    python3 tools/build_stubs.py

Run it (then commit) after adding a player, changing a cover or editing `player.html`. It also
makes the 640px card copies of covers (`images/players/<slug>-640.jpg`) and rewrites `sitemap.xml`.
Players without a built page still open fine through `404.html`, just with the generic preview.


## Find My Level (College Baseball Level Estimator)

Page: `find-my-level.html` (linked as "Find My Level" in the nav, footer and a homepage band).
Runs entirely in the browser: no accounts, no API keys, no backend, nothing stored or sent.

- `data/level-benchmarks-v1.0.json`: the research data, copied unchanged from the estimator package
  (schema 1.0, research as of 2026-11-19). Bump the file name when the data changes and update
  `DATA_URL` in `estimator/config.js`.
- `estimator/config.js`: category and position mappings, the documented "provisional range" rule
  (`HIGHLIGHT_RULE`, a product heuristic, not a prediction) and typo-guard input ranges. No benchmark numbers.
- `estimator/logic.js`: pure comparison functions (browser and Node).
- `estimator/summary.js` (v13): pure presentation helpers for the results page (headline, next step,
  level statuses, match percentages, recommendation outlook, metric bars, source-free wording).
  Percentages and bars are derived from existing comparisons and do not change the highlight rule
  or any target number.
- `estimator/ui.js`: the stepped form and the results board (college fit, outlook, metrics summary).
- Tests: `npm test` (logic + summary, `node --test`) and
  `node tests/estimator.ui.js <site-url> [screenshot-dir]` (Playwright, desktop 1440 and phone 390).

Rules it follows: blank is unknown (never zero); guidelines (NextCommit, NCSA), sample means (BaseballPath,
Flatground, Slammers) and college norms (Pitching Coach U, SEC study) stay separate; only NextCommit
guidelines feed the provisional range; missing benchmarks stay missing; no offer odds, percentiles
or growth forecasts; a match percentage shows the share of entered metrics that meet each level's
existing published targets (height and weight are not counted and never change the comparison).

### Results page (v13)

Main view, in order: "Your results as a <position>." on a dark results board; Your college fit (a
radial ring for the headline level's match percentage, plus a tile for each of Power D1, Mid-major
D1, Lower D1, D2, D3, NAIA and JUCO); the exact match-percentage disclaimer under those tiles;
Your level outlook (the headline and any entered metrics below the next level's existing target);
Your metrics summary (horizontal bars for entered, scored metrics versus the headline level's
published target, with MEETS/BELOW — height, weight and GPA are never shown); a 3-step How it works
strip (enter metrics, see your match by level, take next steps); then the existing next-step card,
CTA, "Share my result" button and one status row with every level. The college-fit chart is not a
donut that splits 100% across levels, because each percentage is independent. Detail sits in four
closed sections: All levels in detail, How you compare with committed players, Sources (the only
place sources are named, plus the tag legend) and How this works. Two-way players get one tab per
position. Pitcher results stay labeled "Velocity comparison only".

- **Headline**: the first level in that list that passes the existing `HIGHLIGHT_RULE`. Fallbacks:
  "Your metrics don't fully meet any level's listed targets yet." (something compared, nothing passes)
  or "More information needed for an overall range." (not enough comparable metrics).
- **Level status** (from the existing per-tool statuses):
  Meets targets = passes the highlight rule; Close = at least one compared tool meets that level's
  published target and at least one is below; Below targets = compared tools exist and none meets;
  Needs more metrics = targets exist but too few metrics could be compared; No published target = the
  source has no classifiable target for any tool at that level.
- **Match by level**: for each category, the share of the player's entered metrics that meet that
  level's existing published target, shown as e.g. "D2: 100% match · 3 of 3 metrics". Only metrics
  with a published target at that level are counted. If fewer than 2 position metrics (or a pitcher's
  fastball) can be compared, the page says so instead of showing a percentage. A disclaimer sits
  directly under the percentages. This does not change the headline or highlight rule.
- **Next step**: the nearest level above the headline with a metric below target (no headline: the level
  with the fewest metrics below target, ties to the later level). Only that level's smallest gap relative
  to its target (gap ÷ threshold) is shown, using the existing gap figures.
- **Share image**: a 1080x1920 PNG drawn on a canvas in the browser (logo, position, class, three numbers,
  headline level, @peachstaterecruits). Download link, plus the native share sheet when
  `navigator.canShare({ files })` is true. Nothing is uploaded.

## Player of the Week (v14)

Owner dashboard (Overview) has a "Player of the Week" control: pick a published player, an optional week
date and an optional note (160 characters max), then Save; Clear removes it. Stored in Supabase table
`player_of_week` (one row, `id = 1`; migration `supabase/migrations/20261119_v14_player_of_week.sql`).
RLS: anyone can read it (only while the picked player is published); only `public.is_admin()` can write.
A trigger rejects unpublished players. The homepage section (`#potw`) stays hidden when nothing is set
or the player isn't published. Tests: `node tests/potw.ui.js <site-url> [screenshot-dir]` (uses mocked
responses for the "set" cases, so it never writes to the live database).

## Deploying (v14)

GitHub Pages is built by `.github/workflows/pages.yml` (Pages source: "GitHub Actions"), which publishes
an allowlist of site files only. README, SETUP, package.json, vercel.json, .htaccess, tests/, tools/,
supabase/, api/, .github/, bin/, docs/, players-in/, .media-cache/ and .publish-staging/ stay in the
repo but are not served. If you add a new top-level page, file or
folder, add it to `SITE_FILES` or `SITE_DIRS` in that workflow, or it won't go live. To roll back, set
Pages back to "Deploy from a branch" (main, /) in the repo settings.
