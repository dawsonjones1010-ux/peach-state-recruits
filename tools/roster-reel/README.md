# Roster Reels

Instagram Reel (1080x1920 MP4, 13.8 s, 30 fps) made from a school's roster breakdown.
Two versions from the same numbers:

- Stats only:   python3 -I make_reel.py specs/<slug>.json out.mp4 cover.png
- With clips:   python3 -I make_reel.py --clips specs/<slug>.json out.mp4 cover.png

specs/<slug>.json holds only numbers already on that school's roster graphic
(tools/roster-post/daily/<slug>.png): roster size, freshmen, last season's record,
freshman share of at-bats and innings, freshmen + sophomores share. The school logo is
cut from that graphic. From a batch post.json instead: make_reel.py --post post.json out.mp4

Clip slots (--clips). Put clips in specs/clips/ as clip_1.mp4, clip_2.mp4, clip_3.mp4.
Any shape works; each is cropped to fill the screen and darkened so the stats stay readable.
  clip 1: 4.2 s, behind the hook and the school intro (best: a freshman big swing)
  clip 2: 2.5 s, behind the freshman at-bats stat (a freshman hitter)
  clip 3: 2.5 s, behind the freshman innings stat (a freshman pitcher)
Set "start" (seconds) in the spec to skip into a clip, and "label" for the player tag.
A missing clip shows a "CLIP n" placeholder. Only use clips you have permission to post;
specs/clips/ is git-ignored.

Needs Python 3 + Pillow, ffmpeg, Inter fonts. The output has a silent audio track; add a
trending sound in Instagram.
