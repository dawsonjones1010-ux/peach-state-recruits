# Instagram link-in-bio page (`/links/`)

**Status:** built on branch `claude/link-in-bio`, not live. Goes live when this branch merges to `main` (GitHub Pages).

## Route
`https://peachstaterecruits.com/links/` (GitHub Pages also serves `/links` by redirect). `noindex`, not in the sitemap.
The Instagram bio should point at plain `peachstaterecruits.com/links` (short, clean in the bio).

## Layout (phone first, one column)
1. Logo + `@peachstaterecruits`.
2. **Latest roster breakdown:** the school from the newest daily roster post. Top of its breakdown graphic, school name,
   3 chips (players, pitchers, players in their final season), button "See the full {School} breakdown" → College Finder
   school view (`/colleges.html#school=<slug>`). Under it, a swipe row of the 4 previous schools in the series.
3. **Free recruiting tools:** Find My Level (outlined, first), College Finder, Camp Finder, Email Coach.
4. **Get your film featured:** "Get featured, from $25" → `/lp/feature/` (existing landing page with the Stripe checkout),
   plus "See players" and "DM us".

## Where today's school comes from
The daily routine moves a school to `## DONE` in `tools/roster-post/daily-queue.txt` on branch `daily-posts` when it posts.
The page reads that file from `raw.githubusercontent.com` (public repo, CORS open, cached 5 min) and uses the **last DONE line**.
No change to the routine. Name: short-name map in the page (matches the graphics), else from the slug.
Stats: `data/school-evidence-v1.json`. Picture: `images/roster-breakdowns/<slug>-2027.{webp,jpg}`.
If the fetch fails or is slow (4 s), the card stays on its fallback: "Roster breakdowns" → College Finder.
Kicker says "Latest roster breakdown", so it stays true before the 7:13 AM post or if a day is skipped.

## Tracking
- The page tags its own visit `utm_source=instagram&utm_medium=bio` (only when the link has no utm tags), before shared.js counts it.
- Every outbound link carries `utm_source=instagram&utm_medium=bio&utm_campaign=` `roster-<slug>` / `tools` / `featured` / `home`,
  so the next page view and any later package click (session utm) are tied to the bio.
- Taps send `bio_click` with detail `school-<slug>`, `recent-<slug>`, `fml`, `colleges`, `camps`, `email`, `feature`, `players`, `dm`, `home`.
  Needs `supabase/migrations/20261216_bio_click.sql` applied (also restores `getbar_click`, which was missing from the live
  constraint on Dec 16, 2026) and `bio_click` in `ACTIONS` in `shared.js` (done on this branch).

## To go live
1. Apply `supabase/migrations/20261216_bio_click.sql`.
2. Bump `shared.js?v=` on the other pages (this branch bumps only `/links/` to v=69).
3. Merge to `main`, open `/links/` on a phone, check the card shows the newest school.
4. Owner changes the Instagram bio link to `peachstaterecruits.com/links`.
