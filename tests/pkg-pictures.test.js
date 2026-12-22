// Dec 22: the package cards' pictures on the homepage and the features page (both written by tools/seo_static.js).
// Basic shows Collin Vaughan's real collab post: the full, uncropped Instagram screenshot, opening full size.
// Pro and Elite show labeled design samples for a made-up player, rendered by tools/build_pkg_samples.py.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const exists = f => fs.existsSync(path.join(root, f));
const card = (html, id) => { const i = html.indexOf(`id="plan-${id}"`); return html.slice(i, html.indexOf("</article>", i)); };
const jpegSize = f => { const b = fs.readFileSync(path.join(root, f)); for (let i = 2; i < b.length;) { const m = b[i + 1], len = b.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + len; } };
const PAGES = { "index.html": 'data-track="home_route" data-track-detail="collab_proof"', "baseball-player-features.html": 'data-track="guide_click" data-track-detail="features.collab_proof"' };

test("Basic: the collab post is Collin Vaughan's full Instagram screenshot, uncropped, opening full size, tagged", () => {
  for (const [page, tag] of Object.entries(PAGES)) {
    const c = card(read(page), "basic");
    assert.match(c, new RegExp(`<a class="pk-shot pk-shot--proof" href="images/proof/collin-vaughan-collab-ig-1080\\.jpg" target="_blank" rel="noopener" ${tag}><picture><source type="image/webp" srcset="images/proof/collin-vaughan-collab-ig-480\\.webp"><img src="images/proof/collin-vaughan-collab-ig-480\\.jpg" alt="Collin Vaughan’s collab post on Instagram" width="480" height="815"`), page);
    assert.match(c, /<\/a>Collab post<\/li>/, page);
    assert.match(c, /<p class="pk-note">From Collin Vaughan’s feature<\/p>/, page);
  }
  for (const f of ["480.jpg", "480.webp", "1080.jpg", "1080.webp"]) assert.ok(exists("images/proof/collin-vaughan-collab-ig-" + f), f);
  // Same shape as the 1320 x 2241 original: nothing cropped off (the views, likes and shares sit at the bottom).
  for (const [f, w] of [["images/proof/collin-vaughan-collab-ig-480.jpg", 480], ["images/proof/collin-vaughan-collab-ig-1080.jpg", 1080]]) {
    const [W, H] = jpegSize(f); assert.equal(W, w); assert.ok(Math.abs(H - w * 2241 / 1320) <= 1, `${f}: ${W}x${H}`);
  }
  // Shown whole in the tile (contain, never cover) on both stylesheets.
  assert.match(read("home.css"), /\.pk-shot--proof img \{ object-fit: contain;/);
  assert.match(read("styles.css"), /\.pk-shot--proof img\{object-fit:contain/);
  assert.ok(!exists("incoming"), "the incoming/ folder stays off main");
});

test("Pro and Elite: labeled design samples for a made-up player, each tagged Sample, easy to swap", () => {
  const want = { pro: ["pro-coach-video-960", "pro-stat-card-480"], elite: ["elite-recruiting-pdf-480", "elite-schedule-480"] };
  for (const page of Object.keys(PAGES)) {
    const html = read(page);
    for (const [id, stems] of Object.entries(want)) {
      const c = card(html, id);
      const imgs = [...c.matchAll(/<img src="images\/samples\/([^"]+)\.jpg" alt="([^"]*)"/g)];
      assert.deepEqual(imgs.map(m => m[1]), stems, `${page} ${id}`);
      for (const m of imgs) assert.match(m[2], /^Sample .* for a made-up player$/, m[2]);
      assert.equal((c.match(/<span class="pk-shot pk-shot--sample[^"]*">/g) || []).length, stems.length);
      assert.equal((c.match(/<span class="pk-sample" aria-hidden="true">Sample<\/span>/g) || []).length, stems.length);
      assert.match(c, /<p class="pk-note">Samples with a made-up player<\/p>/);
      assert.doesNotMatch(c, /images\/players\//, "no real player's picture on Pro or Elite");
    }
    assert.match(card(html, "pro"), /<li class="pk-wide"><span class="pk-shot pk-shot--sample pk-shot--wide">/);
  }
  for (const s of [...want.pro, ...want.elite]) for (const ext of ["jpg", "webp"]) assert.ok(exists(`images/samples/${s}.${ext}`), s + ext);
  assert.deepEqual(jpegSize("images/samples/pro-coach-video-960.jpg"), [960, 540]); // horizontal 16:9
  // The source names no real player: only "Sample Player", sample school and team, example.com contacts.
  const src = read("tools/pkg_samples/samples.html");
  const players = JSON.parse(read("players.json"));
  const list = Array.isArray(players) ? players : players.players || [];
  assert.ok(list.length > 20);
  for (const p of list) if (p.name) assert.ok(!src.includes(p.name), p.name);
  assert.match(src, /Sample Player/);
  assert.doesNotMatch(src, /images\/players\//);
  assert.ok((src.match(/<span class="tag">Sample<\/span>/g) || []).length === 4, "every sample image carries its own Sample tag");
});
