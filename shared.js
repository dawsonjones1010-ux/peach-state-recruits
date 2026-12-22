/* Shared helpers for Peach State Recruits pages */
(function () {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // Your logo: set logoImage in config.js (e.g. "images/logo.png"). Until then, only the script wordmark shows.
  // The badge is in the page markup (images/logo-160.png). If config.js names a different
  // logoImage, swap it in; nothing is inserted, so this never duplicates the badge.
  function logoMark(cfg) {
    const src = cfg && cfg.logoImage;
    if (src) document.querySelectorAll("img.logo-mark").forEach(i => { if (i.getAttribute("src") !== src) i.src = src; });
    return "";
  }
  const LOGO = "";

  // Generated cover graphic, used when a player has no cover image yet.
  function cover(p, opts = {}) {
    const name = String(p.name || "Athlete").toUpperCase();
    const parts = name.split(" ");
    const first = parts.shift() || "";
    const last = parts.join(" ") || "";
    const hue = p.coverColor || "#f5874a";
    const num = p.number ? String(p.number) : "";
    const id = "g" + Math.random().toString(36).slice(2, 8);
    const pos = (p.position || "").toUpperCase();
    const cls = p.gradYear ? "CLASS OF " + p.gradYear : "";
    const F = "'Barlow Condensed','Arial Narrow',sans-serif";
    return `<svg viewBox="0 0 400 500" role="img" aria-label="${esc(p.name)} feature cover" ${opts.cls ? `class="${opts.cls}"` : ""}>
      <defs>
        <linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d2c4a"/><stop offset="1" stop-color="#0e1b33"/></linearGradient>
        <pattern id="${id}p" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(-25)"><rect width="1.5" height="14" fill="#fff" opacity=".05"/></pattern>
        <clipPath id="${id}c"><rect width="400" height="500"/></clipPath>
      </defs>
      <g clip-path="url(#${id}c)">
        <rect width="400" height="500" fill="url(#${id}a)"/>
        <rect width="400" height="500" fill="url(#${id}p)"/>
        <text x="408" y="300" text-anchor="end" font-family="${F}" font-weight="800" font-size="330" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="2">${esc(num)}</text>
        <path d="M0 330 L400 255 L400 300 L0 375 Z" fill="${hue}"/>
        <path d="M0 384 L400 309 L400 316 L0 391 Z" fill="${hue}" opacity=".45"/>
        <rect x="28" y="30" width="44" height="4" fill="${hue}"/>
        <text x="28" y="58" font-family="${F}" font-weight="700" font-size="20" letter-spacing="1.5" fill="#fff">BASEBALL</text>
        <text x="372" y="58" text-anchor="end" font-family="${F}" font-weight="600" font-size="15" letter-spacing="1" fill="#fff" opacity=".55">PEACH STATE RECRUITS</text>
        <text x="28" y="404" font-family="${F}" font-weight="700" font-size="19" letter-spacing=".5" fill="${hue}">${esc([pos, cls].filter(Boolean).join("  |  "))}</text>
        <text x="28" y="440" font-family="${F}" font-weight="600" font-size="34" fill="#fff" opacity=".85">${esc(first)}</text>
        <text x="25" y="486" font-family="${F}" font-weight="800" font-size="${Math.min(64, Math.floor(600 / Math.max(last.length, 1)))}" fill="#fff">${esc(last)}</text>
      </g>
    </svg>`;
  }

  // Frame sizes used by srcset. The box itself keeps its CSS aspect-ratio;
  // the photo is shown in full (object-fit:contain) over a dark placeholder.
  const PHOTO_SIZES = {
    card: "(max-width: 700px) 80vw, (max-width: 1100px) 45vw, 380px",
    hero: "(max-width: 900px) 70vw, 420px",
    spot: "92px",
    profile: "(max-width: 760px) 80vw, 460px",
    mini: "(max-width: 700px) 96px, 140px",
    thumb: "56px",
    preview: "220px",
    video: "(max-width: 700px) 92vw, 640px"
  };
  const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.gif,.heic,.heif";

  function initials(name) {
    const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "PS";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  const GH_ASSET_PREFIX = /^https?:\/\/dawsonjones1010-ux\.github\.io\/peach-state-recruits\/?/i;
  const SITE_ASSET_PREFIX = /^https?:\/\/(?:www\.)?peachstaterecruits\.com\/?/i;
  const OWN_COVER_JPG = /^((?:images\/players\/|images\/)[\w-]+)\.jpe?g(\?.*)?$/i;

  function publicAssetUrl(url) {
    if (!url) return "";
    return String(url).replace(GH_ASSET_PREFIX, "").replace(SITE_ASSET_PREFIX, "");
  }

  function photoSrc(p) {
    return publicAssetUrl((p && (p.coverImage || p.image || p.cover_url)) || "");
  }

  function photoVariants(src) {
    const raw = publicAssetUrl(src);
    const m = String(raw).match(OWN_COVER_JPG);
    if (!m) return null;
    const base = m[1], q = m[2] || "";
    return {
      full: raw,
      webp480: base + "-480.webp" + q,
      jpeg480: base + "-480.jpg" + q,
      webp640: base + "-640.webp" + q,
      jpeg640: base + "-640.jpg" + q
    };
  }

  function cardPhotoUrl(p) {
    const v = photoVariants(photoSrc(p));
    return v ? v.jpeg480 : photoSrc(p);
  }

  function photoFallback(img) {
    // A missing card variant falls back to the full image before giving up.
    // Initials on navy show if that fails too, never a broken-image icon.
    const full = img && img.getAttribute && img.getAttribute("data-full");
    if (full && img.getAttribute("data-fb") !== "full") {
      img.setAttribute("data-fb", "full");
      img.removeAttribute("srcset");
      img.removeAttribute("data-srcset");
      img.removeAttribute("data-src");
      img.setAttribute("src", full);
      const pic = img.closest && img.closest("picture");
      if (pic) pic.querySelectorAll("source").forEach((s) => s.remove());
      return;
    }
    const frame = img && img.closest && img.closest(".photo-frame");
    if (frame) frame.classList.add("is-fallback");
    if (img) { img.removeAttribute("src"); img.removeAttribute("srcset"); }
  }

  function applyLazyPhoto(img) {
    if (!img) return;
    const pic = img.closest && img.closest("picture");
    if (pic) {
      pic.querySelectorAll("source[data-srcset]").forEach((s) => {
        s.setAttribute("srcset", s.getAttribute("data-srcset"));
        s.removeAttribute("data-srcset");
      });
    }
    const srcset = img.getAttribute("data-srcset");
    const src = img.getAttribute("data-src");
    if (srcset) { img.setAttribute("srcset", srcset); img.removeAttribute("data-srcset"); }
    if (src) { img.setAttribute("src", src); img.removeAttribute("data-src"); }
  }

  function hydratePhotos(root) {
    const imgs = [...(root || document).querySelectorAll("img.photo-frame-img[data-src]")];
    if (!imgs.length) return;
    if (!("IntersectionObserver" in window)) { imgs.forEach(applyLazyPhoto); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        applyLazyPhoto(en.target);
        io.unobserve(en.target);
      });
    }, { rootMargin: "1400px 0px", threshold: 0.01 });
    imgs.forEach((img) => io.observe(img));
  }

  function preloadCardPhotos(list, n) {
    (list || []).slice(0, n == null ? 6 : n).forEach((p) => {
      const v = photoVariants(photoSrc(p));
      if (!v) return;
      const href = v.webp480;
      if ([...document.querySelectorAll('link[rel="preload"][as="image"]')].some((l) => l.getAttribute("href") === href)) return;
      const l = document.createElement("link");
      l.rel = "preload"; l.as = "image"; l.href = href; l.type = "image/webp";
      document.head.appendChild(l);
    });
  }

  // Reusable cover: the whole photo, any aspect ratio, in a fixed frame.
  // Missing photos get the generated graphic; a broken image falls back to initials on navy.
  // Cards use 480/640 variants only so a 3x phone never fetches the full image.
  function photoFrame(p, opts = {}) {
    const src = photoSrc(p);
    const cls = ["photo-frame", opts.cls].filter(Boolean).join(" ");
    const sizes = opts.sizes || PHOTO_SIZES.card;
    const extra = opts.extra || "";
    const name = (p && p.name) || "Athlete";
    if (!src) {
      return `<div class="${cls} is-generated">${cover(p || {}, { cls: "photo-frame-img" })}${extra}</div>`;
    }
    const eager = !!opts.eager;
    const v = photoVariants(src);
    const ph = `<span class="photo-frame-ph" aria-hidden="true">${esc(initials(name))}</span>`;
    // Known size (opts.w/opts.h) reserves the box before the photo loads, so nothing below it jumps.
    const dims = opts.w && opts.h ? ` width="${+opts.w}" height="${+opts.h}" data-ar style="--ar:${+opts.w}/${+opts.h}"` : "";
    const imgCore = (attrs) =>
      `<img class="photo-frame-img" ${attrs}${dims} alt="${esc(name)} feature cover" decoding="async" onerror="window.PSR.photoFallback(this)">`;
    if (!v) {
      const safe = esc(src);
      const attrs = eager
        ? `src="${safe}" fetchpriority="high"`
        : `data-src="${safe}" loading="lazy"`;
      return `<div class="${cls}">${imgCore(attrs)}${ph}${extra}</div>`;
    }
    const cardWebp = `${esc(v.webp480)} 480w, ${esc(v.webp640)} 640w`;
    const cardJpeg = `${esc(v.jpeg480)} 480w, ${esc(v.jpeg640)} 640w`;
    const srcsetWebp = opts.full ? cardWebp : cardWebp;
    const srcsetJpeg = opts.full ? `${cardJpeg}, ${esc(v.full)} 1400w` : cardJpeg;
    const fallbackSrc = esc(opts.full ? v.full : v.jpeg480);
    const sizesAttr = `sizes="${esc(sizes)}"`;
    const dataFull = `data-full="${esc(v.full)}"`;
    if (eager) {
      return `<div class="${cls}"><picture><source type="image/webp" srcset="${srcsetWebp}" ${sizesAttr}>${imgCore(`src="${fallbackSrc}" srcset="${srcsetJpeg}" ${sizesAttr} ${dataFull} fetchpriority="high"`)}</picture>${ph}${extra}</div>`;
    }
    return `<div class="${cls}"><picture><source type="image/webp" data-srcset="${srcsetWebp}" ${sizesAttr}>${imgCore(`data-src="${fallbackSrc}" data-srcset="${srcsetJpeg}" ${sizesAttr} ${dataFull} loading="lazy"`)}</picture>${ph}${extra}</div>`;
  }

  function coverOrImage(p, cls, eager) {
    return photoFrame(p, { cls, eager });
  }

  function isHeicFile(file) {
    const t = (file.type || "").toLowerCase();
    const n = (file.name || "").toLowerCase();
    return /image\/hei[cf]/.test(t) || /\.hei[cf]$/.test(n);
  }

  function isImageFile(file) {
    const t = (file.type || "").toLowerCase();
    const n = (file.name || "").toLowerCase();
    return /image\/(jpeg|jpg|pjpeg|png|webp|gif|hei[cf])/.test(t) || /\.(jpe?g|png|webp|gif|hei[cf])$/.test(n);
  }

  let heicLoading = null;
  function loadHeic2any() {
    if (window.heic2any) return Promise.resolve(window.heic2any);
    if (!heicLoading) heicLoading = new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "vendor/heic2any.min.js?v=1";
      s.async = true;
      s.onload = () => window.heic2any ? res(window.heic2any) : rej(new Error("Couldn't load the HEIC converter."));
      s.onerror = () => rej(new Error("Couldn't load the HEIC converter. Check your connection and try again, or export the photo as a JPG first."));
      document.head.appendChild(s);
    });
    return heicLoading;
  }

  async function blobToBitmap(blob) {
    if (typeof createImageBitmap === "function") {
      try { return await createImageBitmap(blob, { imageOrientation: "from-image" }); }
      catch (e) {
        try { return await createImageBitmap(blob); } catch (e2) {}
      }
    }
    return await new Promise((res, rej) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); res(img); };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("Couldn't read that photo.")); };
      img.src = url;
    });
  }

  // Convert any common photo (JPG, PNG, WebP, GIF, iPhone HEIC) to a reasonably
  // sized JPEG before upload. Max long edge ~1600px, quality ~0.85, EXIF orientation applied.
  async function prepareImageFile(file, opts = {}) {
    const maxEdge = opts.maxEdge || 1600;
    const quality = opts.quality == null ? 0.85 : opts.quality;
    if (!file) throw new Error("Choose a photo first.");
    if (!isImageFile(file) && !isHeicFile(file)) {
      throw new Error("Use a JPG, PNG, WebP, GIF, or an iPhone photo (HEIC).");
    }
    let blob = file;
    if (isHeicFile(file)) {
      try {
        const heic2any = await loadHeic2any();
        blob = await heic2any({ blob: file, toType: "image/jpeg", quality });
        if (Array.isArray(blob)) blob = blob[0];
      } catch (e) {
        const msg = (e && e.message) || String(e || "");
        if (/Couldn't load the HEIC converter/.test(msg)) throw e;
        throw new Error("Couldn't convert that iPhone photo. Try exporting it as a JPG in Photos and upload that instead.");
      }
    }
    let bmp;
    try { bmp = await blobToBitmap(blob); }
    catch (e) { throw new Error("Couldn't read that photo. Try a JPG or PNG, or export it from your phone as a JPG."); }
    const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight;
    if (!w || !h) throw new Error("That photo looks empty. Try a different file.");
    const scale = Math.min(1, maxEdge / Math.max(w, h));
    const tw = Math.max(1, Math.round(w * scale)), th = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement("canvas");
    canvas.width = tw; canvas.height = th;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#0c162c";
    ctx.fillRect(0, 0, tw, th);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, tw, th);
    if (bmp.close) try { bmp.close(); } catch (e) {}
    const jpeg = await new Promise((res, rej) => {
      canvas.toBlob(b => b ? res(b) : rej(new Error("Couldn't process that photo.")), "image/jpeg", quality);
    });
    const base = (file.name || "cover").replace(/\.[^.]+$/, "").replace(/[^\w.-]+/g, "-").slice(0, 40) || "cover";
    return new File([jpeg], base + ".jpg", { type: "image/jpeg", lastModified: Date.now() });
  }


  // checkoutEnabled lives in config.js. false hides Stripe Buy buttons site-wide.
  function checkoutEnabled(cfg) {
    return !!(cfg || C()).checkoutEnabled;
  }
  function checkoutDmHref(cfg) {
    const handle = (cfg || C()).instagram || "peachstaterecruits";
    return "https://ig.me/m/" + handle;
  }
  function checkoutCtaLabel(cfg) {
    const handle = (cfg || C()).instagram || "peachstaterecruits";
    return "Get featured: DM @" + handle;
  }
  function payLink(cfg, id) {
    if (checkoutEnabled(cfg)) {
      const link = cfg.paymentLinks && cfg.paymentLinks[id];
      if (link) return link;
    }
    return checkoutDmHref(cfg);
  }
  function applyCheckoutCopy(cfg) {
    cfg = cfg || C();
    const on = checkoutEnabled(cfg);
    const handle = cfg.instagram || "peachstaterecruits";
    const setTxt = (id, s) => { const el = document.getElementById(id); if (el) el.textContent = s; };
    const setHtml = (id, s) => { const el = document.getElementById(id); if (el) el.innerHTML = s; };
    if (on) {
      setHtml("pkgLead", "No contracts and no subscriptions. Choose a package, pay by card, then send the player's info and clips on the next page. <a href=\"baseball-player-features.html\">See what a feature includes</a>.");
      setTxt("howPayTitle", "Pay securely");
      setTxt("howPay", "Check out by card, Apple Pay or Google Pay through Stripe.");
      setTxt("howClips", "Right after paying, a short form asks for the player's details, your clips and one cover photo.");
      setTxt("faqOrder", "Tap a package and pay by card, Apple Pay or Google Pay through Stripe's secure checkout. Right after paying, you'll fill in a short form with the player's info and upload clips. Questions first? Message @" + handle + " on Instagram.");
      setTxt("faqSend", "Your best clips (or links to them), one good photo for the cover, and the player's position, grad year, school, team and any stats you want shown. You'll enter it all on the order form right after checkout.");
      setTxt("lpHowPayTitle", "Pay securely.");
      setTxt("lpHowPay", "Card, Apple Pay or Google Pay through Stripe.");
      setTxt("lpHowClipsTitle", "Send player info and clips.");
      setTxt("lpHowClips", "Right after paying, a short form asks for the player's details, your clips and one cover photo.");
    } else {
      setHtml("pkgLead", "No contracts and no subscriptions. Choose a package, then message <a href=\"" + checkoutDmHref(cfg) + "\" target=\"_blank\" rel=\"noopener\">@" + esc(handle) + "</a> on Instagram to order. <a href=\"baseball-player-features.html\">See what a feature includes</a>.");
      setTxt("howPayTitle", "Message us");
      setTxt("howPay", "Send a DM to @" + handle + " on Instagram with the package you want. We'll reply with how to pay.");
      setTxt("howClips", "In the same conversation, send the player's details, your clips and one cover photo.");
      setTxt("faqOrder", "Message @" + handle + " on Instagram with the package you want. We'll reply with how to pay and what to send.");
      setTxt("faqSend", "Your best clips (or links to them), one good photo for the cover, and the player's position, grad year, school, team and any stats you want shown. Send them in your Instagram DM when you order.");
      setTxt("lpHowPayTitle", "Message us.");
      setTxt("lpHowPay", "Send a DM to @" + handle + " on Instagram with the package you want. We'll reply with how to pay.");
      setTxt("lpHowClipsTitle", "Send player info and clips.");
      setTxt("lpHowClips", "In the same conversation, send the player's details, your clips and one cover photo.");
    }
  }

  function toast(msg) {
    let t = document.querySelector(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("show");
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2200);
  }

  // ---- Data: live database when configured, otherwise players.json ----
  const C = () => window.PSR_CONFIG || {};
  const hasDb = () => !!(C().supabaseUrl && C().supabaseAnonKey);

  function fromRow(r) {
    const measurables = (r.measurables && r.measurables.length) ? r.measurables
      : [r.height && { label: "Height", value: r.height }, r.weight && { label: "Weight", value: r.weight }].filter(Boolean);
    return {
      id: r.id, slug: r.slug, name: r.name, sport: r.sport, position: r.position, gradYear: r.grad_year,
      school: r.school, team: r.team, location: r.location, coverImage: publicAssetUrl(r.cover_url),
      measurables, report: r.report, stats: r.stats, academics: r.academics || [], links: r.links || [],
      video: { file: r.video_url || "", poster: r.video_poster || "" },
      highlights: r.post_url ? [{ title: "Watch the feature on Instagram", url: r.post_url }] : [],
      postUrl: r.post_url, views: r.views, viewsAsOf: r.views_as_of,
      contactInstagram: r.ig_account,
      showOnHome: r.show_on_home, active: r.published, account: r.ig_account,
      sample: !!r.sample, sampleNote: r.sample_note || "",
      coachReport: r.coach_report || "", featuredRank: r.featured_rank || null, featureDate: r.feature_date || "",
      headline: r.headline || "", playerInstagram: (r.player_instagram || []).filter(Boolean),
      videos: (r.player_videos || []).slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    };
  }

  // Baseball-only site: rows tagged with another sport never show publicly.
  const isBaseball = (p) => !p || !p.sport || /baseball/i.test(p.sport);
  async function fetchPlayersJson() {
    try {
      const r = await fetch("players.json");
      if (!r.ok) throw new Error(r.status);
      return (await r.json()).filter(isBaseball);
    } catch (e) {
      return (window.PSR_PLAYERS || []).filter(isBaseball);
    }
  }

  // Public profile fields only. owner_id and owner_email are not granted to the anon key
  // (or to a signed-in player); those go through my_player() / admin_players().
  const PLAYER_COLS = "id,slug,name,sport,position,grad_year,school,team,location,height,weight,measurables,stats,academics,links,report,cover_url,video_url,video_poster,post_url,ig_media_id,ig_account,views,views_as_of,published,show_on_home,posted_at,created_at,updated_at,sample,sample_note,headline,player_instagram,coach_report,featured_rank,feature_date";
  const PLAYER_LIST_SELECT = PLAYER_COLS + ",player_videos(id,kind,url,title,created_at)";

  // Example (sample) profiles are left out of every public list and search. Only the example's own profile
  // page asks for it, by slug (opts.includeSlug), so that page still renders with its "sample profile" bar.
  async function fetchPlayersDb(opts) {
    if (!hasDb()) return null;
    try {
      const h = { headers: { apikey: C().supabaseAnonKey, Authorization: `Bearer ${C().supabaseAnonKey}` } };
      const slug = opts && opts.includeSlug && /^[\w-]+$/.test(opts.includeSlug) ? opts.includeSlug : "";
      const noSample = slug ? `or=(sample.is.null,sample.is.false,slug.eq.${slug})` : "or=(sample.is.null,sample.is.false)";
      const u = `${C().supabaseUrl}/rest/v1/players?published=eq.true&${noSample}&order=posted_at.desc.nullslast&select=`;
      let r = await fetch(u + encodeURIComponent(PLAYER_LIST_SELECT), h);
      if (!r.ok) r = await fetch(u + PLAYER_COLS, h);
      if (r.ok) {
        const rows = await r.json();
        if (rows.length) return rows.map(fromRow).filter(isBaseball);
      }
    } catch (e) {}
    return null;
  }

  async function loadPlayers(opts) {
    const db = await fetchPlayersDb(opts);
    if (db && db.length) return db;
    return fetchPlayersJson();
  }

  // Render from players.json as soon as it arrives so card photos can start,
  // then refresh from the live database when that returns.
  async function loadPlayersProgressive(onList) {
    let settled = false;
    const jsonPromise = fetchPlayersJson().then((list) => {
      if (!settled && list && list.length && onList) onList(list, "json");
      return list;
    }).catch(() => null);
    const db = await fetchPlayersDb();
    if (db && db.length) {
      settled = true;
      if (onList) onList(db, "db");
      return db;
    }
    const list = (await jsonPromise) || (window.PSR_PLAYERS || []).filter(isBaseball);
    settled = true;
    if (onList) onList(list, "json");
    return list;
  }

  // ---- Player of the Week (v14): one owner-picked row; nothing set = null ----
  // Includes slug so the homepage can match players.json on first paint, then refresh from the database.
  async function loadPlayerOfWeek() {
    if (!hasDb()) return null;
    try {
      const h = { headers: { apikey: C().supabaseAnonKey, Authorization: `Bearer ${C().supabaseAnonKey}` } };
      const r = await fetch(`${C().supabaseUrl}/rest/v1/player_of_week?id=eq.1&select=player_id,note,week_of`, h);
      if (!r.ok) return null;
      const row = (await r.json())[0];
      if (!row || !row.player_id) return null;
      let slug = "";
      try {
        const pr = await fetch(`${C().supabaseUrl}/rest/v1/players?id=eq.${encodeURIComponent(row.player_id)}&select=slug,published`, h);
        if (pr.ok) {
          const pl = (await pr.json())[0];
          if (!pl || pl.published === false) return null;
          slug = pl.slug || "";
        }
      } catch (e) {}
      return { playerId: row.player_id, note: row.note || "", weekOf: row.week_of || "", slug };
    } catch (e) { return null; }
  }
  function weekLabel(d) {
    if (!d) return "";
    const t = new Date(String(d) + "T12:00:00");
    return isNaN(t) ? "" : "Week of " + t.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }
  function findPotwPlayer(potw, players) {
    if (!potw || !players || !players.length) return null;
    return players.find((p) => {
      if (!p || p.active === false) return false;
      if (potw.playerId && p.id && p.id === potw.playerId) return true;
      if (potw.slug && p.slug && p.slug === potw.slug) return true;
      return false;
    }) || null;
  }
  function isPotwPlayer(p, potw) {
    return !!findPotwPlayer(potw, p ? [p] : []);
  }
  // The standalone homepage POTW section is no longer shown: the pick is the hero card instead.
  function renderPlayerOfWeek(sec, potw, players) {
    if (sec) { sec.hidden = true; sec.setAttribute("hidden", ""); }
    return !!findPotwPlayer(potw, players);
  }

  // A tracked Email Coach link (?c=<token>) was opened. Records only that the link was opened, never who
  // opened it. Same skip rules as views (bots, owner devices, Do Not Track); the database also drops the
  // player's own opens, staff, repeats within 30 minutes and unknown tokens.
  function recordLinkOpen(token) {
    const t = String(token || "");
    if (!/^[A-Za-z0-9]{10}$/.test(t)) return;
    whenTrackingReady(() => {
      try {
        if (!hasDb() || !canTrack()) return;
        const key = "psr_c_" + t;
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, "1");
        fetch(`${C().supabaseUrl}/rest/v1/rpc/record_coach_link_open`, {
          method: "POST", keepalive: true,
          headers: { apikey: C().supabaseAnonKey, Authorization: `Bearer ${loginToken() || C().supabaseAnonKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ p_token: t, p_visitor: visitorId(), p_ua: shortUa() })
        }).catch(() => {});
      } catch (e) {}
    });
  }

  // Counts a profile view for the player card and owner dashboard (database mode only).
  // Same skip rules as page views (bots, owner devices, local/dev). SessionStorage
  // drops refreshes in this tab. visitor_id lets the database count unique visitors
  // per day and drop the player's own visits; user_id is set from the login token.
  function countView(slug, sourceOverride) {
    const s = String(slug || "").toLowerCase();
    if (!s || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s)) return;
    whenTrackingReady(() => {
      try {
        if (!hasDb() || !canTrack()) return;
        const key = "psr_v_" + s;
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, "1");
        const ref = sourceOverride ? String(sourceOverride).slice(0, 38) : document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, "").slice(0, 38) : "direct";
        fetch(`${C().supabaseUrl}/rest/v1/profile_views`, {
          method: "POST", keepalive: true,
          headers: { apikey: C().supabaseAnonKey, Authorization: `Bearer ${loginToken() || C().supabaseAnonKey}`, "Content-Type": "application/json", Prefer: "return=minimal" },
          body: JSON.stringify({ slug: s.slice(0, 80), source: ref, visitor_id: visitorId(), ua: shortUa() })
        }).catch(() => {});
      } catch (e) {}
    });
  }

  // Homepage "Recent features": newest synced posts, or the hand-entered list in config.js
  function playerToFeature(p) {
    if (!p) return null;
    return {
      id: p.id, slug: p.slug,
      name: p.name, sport: p.sport,
      detail: [p.position, p.gradYear ? "Class of " + p.gradYear : "", p.school || p.team].filter(Boolean).join(", "),
      views: p.views, viewsAsOf: p.viewsAsOf, image: p.coverImage, postUrl: p.postUrl,
      profile: p.slug, account: p.account, position: p.position, gradYear: p.gradYear,
      school: p.school || p.team, location: p.location, headline: p.headline, coverImage: p.coverImage
    };
  }
  function recentFromPlayers(players) {
    const live = (players || []).filter(p => p.showOnHome && p.coverImage).slice(0, 9);
    if (!live.length) return C().recentFeatures || [];
    return live.map(playerToFeature);
  }
  // Homepage hero list: Player of the Week first when set, then the usual recent features, no duplicates.
  function featuredForHome(players, potw) {
    const rest = recentFromPlayers(players);
    const pick = findPotwPlayer(potw, players);
    if (!pick) return rest;
    const feat = playerToFeature(pick);
    return [feat, ...rest.filter((f) => (f.profile || f.slug) !== pick.slug)];
  }

  // Clean profile address (player/<slug>/), the page Google indexes. A player published since the last
  // build has no folder yet; 404.html sends that address on to player.html?slug=<slug>.
  function profileUrl(slug) { return `player/${encodeURIComponent(slug)}/`; }

  // The site's address: config.siteUrl if set, otherwise the current origin + folder
  // (e.g. https://user.github.io/peach-state-recruits). No trailing slash.
  function siteBase() {
    const set = String(C().siteUrl || "").trim();
    if (set) return set.replace(/\/+$/, "");
    const path = location.pathname.replace(/\/player\/[^/]*\/?$/, "/").replace(/[^/]*$/, "");
    return (location.origin + path).replace(/\/+$/, "");
  }
  // Shareable profile link (/player/slug works on Vercel, Apache and GitHub Pages via 404.html)
  function shareProfileUrl(slug) { return `${siteBase()}/player/${encodeURIComponent(slug)}`; }
  // The same address without https:// or www., for showing on the page
  function displayUrl(url) { return String(url).replace(/^https?:\/\//, "").replace(/^www\./, ""); }

  // ---- Player videos: turn a pasted link into {kind, url, embed} ----
  function parseVideo(raw) {
    let url = String(raw || "").trim();
    if (!url) return null;
    if (!/^https?:\/\//i.test(url)) url = "https://" + url;
    let u; try { u = new URL(url); } catch (e) { return null; }
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    u.protocol = "https:";
    const host = u.hostname.replace(/^(www|m)\./, "");
    let m;
    if (host === "youtu.be" && (m = u.pathname.match(/^\/([\w-]{11})/))) return { kind: "youtube", url: u.href, id: m[1] };
    if (/(^|\.)youtube(-nocookie)?\.com$/.test(host)) {
      const id = u.searchParams.get("v") || ((m = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{11})/)) && m[1]);
      if (id && /^[\w-]{11}$/.test(id)) return { kind: "youtube", url: u.href, id };
    }
    if (/(^|\.)vimeo\.com$/.test(host) && (m = u.pathname.match(/(?:^|\/)(\d{6,})(?:\/|$)/))) return { kind: "vimeo", url: u.href, id: m[1] };
    if (/(^|\.)hudl\.com$/.test(host)) return { kind: "hudl", url: u.href };
    if (/(^|\.)instagram\.com$/.test(host)) return { kind: "instagram", url: u.href };
    return { kind: "link", url: u.href };
  }
  const VIDEO_LABEL = { youtube: "YouTube", vimeo: "Vimeo", hudl: "Hudl", instagram: "Instagram", link: "Video link", file: "Uploaded clip" };
  // HTML for one video: embedded player for YouTube/Vimeo/uploads, a link card for everything else
  function videoHtml(v, name, poster) {
    const p = v.kind === "file" ? { kind: "file", url: v.url } : (parseVideo(v.url) || { kind: "link", url: v.url });
    const t = esc(v.title || `${name || "Player"} highlights`);
    if (p.kind === "youtube") return `<div class="video${/\/shorts\//.test(p.url) ? " is-portrait yt-short" : " is-landscape"}"><iframe src="https://www.youtube-nocookie.com/embed/${esc(p.id)}" title="${t}" allow="accelerometer; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`;
    if (p.kind === "vimeo") return `<div class="video is-landscape"><iframe src="https://player.vimeo.com/video/${esc(p.id)}" title="${t}" allow="fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`;
    // Uploaded clips keep their own shape: portrait phone clips stay portrait, landscape spans the row.
    // With a poster (the player's cover), nothing downloads until play is tapped. Without one, only a first frame.
    if (p.kind === "file") return poster
      ? `<div class="video video-file is-portrait"><video src="${esc(p.url)}" poster="${esc(poster)}" controls playsinline preload="none" aria-label="${t}" onloadedmetadata="window.PSR.fitVideo(this)"></video></div>`
      : `<div class="video video-file is-portrait"><video src="${esc(p.url)}#t=0.1" controls playsinline preload="metadata" aria-label="${t}" onloadedmetadata="window.PSR.fitVideo(this)"></video></div>`;
    return `<a class="vlink" href="${esc(p.url)}" target="_blank" rel="noopener"><span class="vlink-ic">${ICON.play}</span><span><b>${esc(v.title || "Watch on " + VIDEO_LABEL[p.kind])}</b><small>${esc(VIDEO_LABEL[p.kind])} · ${esc(displayUrl(p.url)).slice(0, 48)}</small></span><span aria-hidden="true">↗</span></a>`;
  }

  function fitVideo(v) {
    const w = v.videoWidth, h = v.videoHeight, box = v.closest(".video");
    if (!w || !h || !box) return;
    box.style.aspectRatio = `${w} / ${h}`;
    box.classList.toggle("is-portrait", h > w);
    box.classList.toggle("is-landscape", w >= h);
  }

  // Instagram's official embed (blockquote + embed.js), loaded only when someone taps play.
  let igLoading = null;
  function loadIgEmbed() {
    if (window.instgrm) return Promise.resolve(window.instgrm);
    if (!igLoading) igLoading = new Promise((res, rej) => {
      const s = document.createElement("script"); s.src = "https://www.instagram.com/embed.js"; s.async = true;
      s.onload = () => window.instgrm ? res(window.instgrm) : rej(new Error("embed unavailable"));
      s.onerror = rej; document.head.appendChild(s);
    });
    return igLoading;
  }
  function igPermalink(url) {
    const m = String(url || "").match(/instagram\.com\/(?:[\w.]+\/)?(p|reel|tv)\/([\w-]+)/);
    return m ? `https://www.instagram.com/${m[1]}/${m[2]}/` : "";
  }
  async function playIg(box, url) {
    const link = igPermalink(url); if (!box || !link) return false;
    box.innerHTML = `<blockquote class="instagram-media" data-instgrm-permalink="${esc(link)}?utm_source=ig_embed" data-instgrm-version="14" style="margin:0;width:100%;min-width:0;max-width:100%;border:0;background:#fff"><a href="${esc(link)}" target="_blank" rel="noopener">View this post on Instagram</a></blockquote>`;
    box.classList.add("is-embed");
    try { const ig = await loadIgEmbed(); ig.Embeds.process(); return true; }
    catch (e) { box.innerHTML = `<a class="ig-fallback" href="${esc(link)}" target="_blank" rel="noopener">${ICON.ig}<span>Watch the feature on Instagram</span></a>`; return false; }
  }

  // ---- v2 helpers: icons, nav, motion, sharing, QR ----
  const ICON = {
    eye: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    arrow: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    share: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v13"/></svg>',
    link: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>',
    qr: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/></svg>',
    mail: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
    ig: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>',
    play: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
    print: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2"/><rect x="6" y="14" width="12" height="7"/></svg>',
    search: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    lock: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'
  };

  const reducedMotion = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Mobile menu toggle (button#menuBtn + #mobileMenu), closes on link tap and Escape.
  // Signed-in email from the Supabase session in this browser (no network call). Null when signed out.
  function signedInEmail() {
    try {
      const ref = new URL(C().supabaseUrl).hostname.split(".")[0];
      const raw = localStorage.getItem(`sb-${ref}-auth-token`);
      const s = raw && JSON.parse(raw);
      return (s && s.user && s.user.email) || null;
    } catch (e) { return null; }
  }
  // Sign-in button in the header and a sign-in line at the top of the phone menu, on every page.
  function renderAccountNav() {
    if (/\/(admin|admin-recruiting|account)\.html$/.test(location.pathname)) return;
    const email = signedInEmail(), base = siteBase();
    const href = base + "/my-recruiting.html" + (email ? "" : "#signin");
    // One header control: the "Player login" text link (pages carry it in their HTML). Signed in, it opens My Recruiting.
    const right = document.querySelector(".sn-right, .nav-right");
    if (right) {
      const old = right.querySelector(".nav-acct"); if (old) old.remove();
      let a = right.querySelector(".nav-login");
      if (!a) { a = document.createElement("a"); a.className = "nav-login"; a.rel = "nofollow"; right.insertBefore(a, right.firstChild); }
      if (email) { a.href = base + "/my-recruiting.html"; a.textContent = "My account"; a.setAttribute("aria-label", `My account, signed in as ${email}`); a.removeAttribute("rel"); }
      else { a.href = base + "/account.html"; a.textContent = "Log in"; a.removeAttribute("aria-label"); }
    }
    const menu = document.getElementById("mobileMenu");
    const login = menu && menu.querySelector(".mm-login");
    if (login) {
      // Compact menu: one quiet text link at the bottom, no account card.
      login.href = email ? href : base + "/account.html";
      login.textContent = email ? "My account" : (login.classList.contains("sn-menu-login") ? "Log in" : "Player log in");
      if (email) { login.removeAttribute("rel"); login.setAttribute("aria-label", `My account, signed in as ${email}`); }
      else { login.rel = "nofollow"; login.removeAttribute("aria-label"); }
    } else if (menu) {
      let m = menu.querySelector(".mm-acct");
      if (!m) { m = document.createElement("a"); m.className = "mm-acct"; menu.insertBefore(m, menu.firstChild); }
      m.href = email ? href : base + "/account.html";
      if (email) m.removeAttribute("rel"); else m.rel = "nofollow";
      m.innerHTML = email
        ? `<b>My account</b><span>Signed in as ${esc(email)}</span>`
        : `<b>Log in</b><span>Free accounts and featured players. My Recruiting, your level and your profile.</span>`;
    }
  }

  let navReady = false;
  function initNav() {
    // Runs once per page: shared.js starts it on every page (Dec 22); pages that still call PSR.initNav() are no-ops.
    if (navReady) return; navReady = true;
    document.documentElement.classList.add("js");
    renderAccountNav();
    const navEl = document.querySelector(".nav");
    if (navEl) { const onS = () => navEl.classList.toggle("is-scrolled", window.scrollY > 8); onS(); window.addEventListener("scroll", onS, { passive: true }); }
    // Free tools dropdown (site header, a <details>): opens by tap, click or keyboard on its own; this closes it
    // on an outside tap, on Escape, when focus leaves it, and logs nav_click "bar.tools" when it opens.
    document.querySelectorAll(".sn-tools").forEach(d => {
      d.addEventListener("toggle", () => { if (d.open) track("nav_click", "bar.tools"); });
      d.addEventListener("focusout", e => { if (d.open && e.relatedTarget && !d.contains(e.relatedTarget)) d.open = false; });
      d.addEventListener("click", e => { if (e.target.closest("a")) d.open = false; });
    });
    document.addEventListener("click", e => { document.querySelectorAll(".sn-tools[open]").forEach(d => { if (!d.contains(e.target)) d.open = false; }); });
    document.addEventListener("keydown", e => {
      if (e.key !== "Escape") return;
      document.querySelectorAll(".sn-tools[open]").forEach(d => { d.open = false; const s = d.querySelector("summary"); if (s) s.focus(); });
    });
    const btn = document.getElementById("menuBtn"), menu = document.getElementById("mobileMenu");
    if (!btn || !menu) return;
    let closing = 0;
    const isOpen = () => btn.getAttribute("aria-expanded") === "true";
    const set = (open) => {
      if (open === isOpen()) return;
      btn.setAttribute("aria-expanded", String(open));
      clearTimeout(closing); menu.removeAttribute("data-closing");
      if (open) { menu.classList.add("open"); track("nav_click", "menu.open"); return; }
      // A short fade on close (the new header); straight away for reduced motion and the older menus.
      if (reducedMotion() || !menu.classList.contains("sn-menu")) { menu.classList.remove("open"); return; }
      menu.setAttribute("data-closing", "");
      closing = setTimeout(() => { menu.classList.remove("open"); menu.removeAttribute("data-closing"); }, 140);
    };
    btn.addEventListener("click", () => set(!isOpen()));
    menu.addEventListener("click", (e) => { if (e.target.closest("a")) set(false); });
    document.addEventListener("click", (e) => { if (isOpen() && !menu.contains(e.target) && !btn.contains(e.target)) set(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && isOpen()) { set(false); btn.focus(); } });
    window.addEventListener("resize", () => { if (window.innerWidth >= 896) set(false); });
  }

  // Fade-up on scroll for elements with .reveal (skipped for reduced motion).
  function reveal(root) {
    hydratePhotos(root || document);
    const els = [...(root || document).querySelectorAll(".reveal:not(.in)")];
    if (!("IntersectionObserver" in window) || reducedMotion()) { els.forEach(e => e.classList.add("in")); return; }
    const io = new IntersectionObserver((entries) => entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
    }), { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    els.forEach(e => io.observe(e));
  }

  async function copyText(text, okMsg) {
    try { await navigator.clipboard.writeText(text); toast(okMsg || "Copied"); return true; }
    catch (e) {
      const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch (_) {}
      ta.remove(); toast(ok ? (okMsg || "Copied") : text); return ok;
    }
  }

  // Native share sheet on phones, copy link everywhere else.
  async function shareLink(url, title, text) {
    if (navigator.share) {
      try { await navigator.share({ url, title, text }); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    copyText(url, "Profile link copied");
  }

  // QR code as inline SVG, drawn on the device (vendor/qrcode.min.js, loaded only when needed). No outside service.
  let qrLoading = null;
  function loadQr() {
    if (window.qrcode) return Promise.resolve(window.qrcode);
    if (!qrLoading) qrLoading = new Promise((res, rej) => {
      const s = document.createElement("script"); s.src = "vendor/qrcode.min.js?v=4"; s.async = true;
      s.onload = () => res(window.qrcode); s.onerror = rej; document.head.appendChild(s);
    });
    return qrLoading;
  }
  async function qrSvg(text, label) {
    const qrcode = await loadQr();
    const q = qrcode(0, "M"); q.addData(text); q.make();
    const n = q.getModuleCount(), m = 2, size = n + m * 2;
    let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
    return `<svg viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(label || "QR code")}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#0c162c"/></svg>`;
  }

  // Anonymous page counts for the owner dashboard. Sends the page, the referring site's
  // name, campaign tags (?utm_...), phone/tablet/desktop, and a random visitor id kept in
  // localStorage (psr_vid) so unique people can be counted. No IP, no fingerprint, no personal info.
  // Skipped for automated browsers (navigator.webdriver), the owner's own browsing
  // (signed-in admin, or localStorage psr_owner=1 / ?psr_owner=1 on a device),
  // automated or AI browsers, the owner's own pages, local testing, preview mode and Do Not Track / GPC.
  function ownerFlag() {
    try { return localStorage.getItem("psr_owner") === "1"; } catch (e) { return false; }
  }
  function setOwnerFlag(on) {
    try {
      if (on) localStorage.setItem("psr_owner", "1");
      else localStorage.removeItem("psr_owner");
    } catch (e) {}
  }
  // Mark or unmark this device as the owner's so its browsing is never counted,
  // even while signed out. The query param is dropped from the address bar
  // so it is not copied into a shared link. ?psr_owner=1 sets the flag;
  // ?psr_owner=0 clears it.
  function applyOwnerParam() {
    try {
      const u = new URL(window.location.href);
      const v = u.searchParams.get("psr_owner");
      if (v !== "1" && v !== "0") return;
      setOwnerFlag(v === "1");
      u.searchParams.delete("psr_owner");
      const q = u.searchParams.toString();
      history.replaceState(null, "", u.pathname + (q ? "?" + q : "") + u.hash);
    } catch (e) {}
  }
  applyOwnerParam();
  const BOT_UA = /headlesschrome|\bheadless\b|playwright|puppeteer|phantomjs|lighthouse|slimerjs|selenium|webdriver|gptbot|chatgpt-user|oai-searchbot|claudebot|claude-user|claude-searchbot|anthropic|perplexitybot|perplexity-user|google-extended|googlebot|google-inspectiontool|storebot-google|adsbot-google|apis-google|bingbot|bingpreview|ccbot|bytespider|amazonbot|applebot|facebookexternalhit|meta-externalagent|meta-externalfetcher|facebot|yandexbot|yandex\.com\/bots|duckduckbot|diffbot|cohere-ai|youbot|semrushbot|ahrefsbot|dataforseobot|petalbot|dotbot|mj12bot|baiduspider|sogou|exabot|ia_archiver|twitterbot|linkedinbot|slackbot|discordbot|whatsapp|telegrambot|pinterest|redditbot|(^|[^a-z])(bot|crawler|spider|scrapy)([^a-z]|$)/i;
  function isAutomated() {
    if (navigator.webdriver) return true;
    try {
      const ua = navigator.userAgent || "";
      if (BOT_UA.test(ua)) return true;
    } catch (e) {}
    try {
      const sw = window.screen ? screen.width : null, sh = window.screen ? screen.height : null;
      if (sw === 0 && sh === 0) return true;
      if ((window.innerWidth === 0 && window.innerHeight === 0) && (!sw || sw === 0)) return true;
    } catch (e) {}
    return false;
  }
  function shortUa() {
    try {
      const ua = (navigator.userAgent || "").slice(0, 160);
      return ua || null;
    } catch (e) { return null; }
  }
  function canTrack() {
    const loc = window.location;
    if (isAutomated()) return false;
    if (ownerFlag()) return false;
    if (!hasDb() || loc.protocol !== "https:" || /^(localhost|127\.|0\.0\.0\.0)/.test(loc.hostname)) return false;
    if (/\/(admin|admin-recruiting|account)\.html$/.test(loc.pathname)) return false;
    if (new URLSearchParams(loc.search).has("demo") || navigator.globalPrivacyControl === true || navigator.doNotTrack === "1") return false;
    return true;
  }
  // When someone is signed in, send their login token with the count so the database can record which account
  // it was (it reads the user id from the verified token, never from anything the page sends). Signed out: anonymous as before.
  const VID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  function newVisitorId() {
    try { if (crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
    try {
      const b = new Uint8Array(16);
      crypto.getRandomValues(b);
      b[6] = (b[6] & 0x0f) | 0x40;
      b[8] = (b[8] & 0x3f) | 0x80;
      const h = Array.from(b, x => x.toString(16).padStart(2, "0")).join("");
      return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
    } catch (e) { return null; }
  }
  // Random anonymous id for unique-visitor counts. Created on first visit and reused in this browser.
  function visitorId() {
    try {
      let id = localStorage.getItem("psr_vid");
      if (!id || !VID_RE.test(id)) {
        id = newVisitorId();
        if (!id) return null;
        localStorage.setItem("psr_vid", id);
      }
      return id;
    } catch (e) { return null; }
  }
  function loginToken() {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (/^sb-[a-z0-9]+-auth-token$/.test(k)) {
          const t = JSON.parse(localStorage.getItem(k) || "null");
          if (t && t.access_token && t.expires_at * 1000 > Date.now() + 15000) return t.access_token;
        }
      }
    } catch (e) {}
    return null;
  }
  function pagePath() {
    const loc = window.location, base = new URL(siteBase() + "/").pathname;
    let path = loc.pathname.startsWith(base) ? "/" + loc.pathname.slice(base.length) : loc.pathname;
    path = path.replace(/^(\/player\/[^/]+)(\/index\.html|\/)?$/, "$1/");
    return path === "/" ? "/index.html" : path;
  }
  const ACTIONS = ["fml_result", "fml_share", "fml_offer_click", "college_email_click", "email_handoff", "email_drafted", "email_opened", "package_click", "camp_click", "fml_unlock_click", "fml_getfeatured_dm", "fml_getfeatured_order", "home_route", "mr_next_click", "fml_share_open", "fml_share_done", "home_fml_start", "fml_list_click", "fml_link_copy", "fml_link_open", "profile_fml_click", "return_panel_click", "return_banner_click", "fml_start", "fml_step", "signup_start", "signup_success", "pkg_section_view", "fml_save_prompt", "fml_save_click", "weekly_plan_view", "weekly_plan_item_done", "weekly_plan_item_click", "account_dm_click", "fml_journey_click", "fml_retest_reminder", "evidence_view", "evidence_me_set", "evidence_email_click", "email_fact_added", "getbar_click", "bio_click", "ref_land", "ref_link_made", "ref_link_copy", "checkout_start", "share_click", "guide_click", "nav_click"];
  // Counts a key action (finished result, drafted email, package click). Same rules as page views:
  // no player data, no personal info; detail is a short code such as a level band or package id.
  function registerOwnerVisitor() {
    try {
      const tok = loginToken();
      const id = visitorId();
      if (!tok || !id || !hasDb()) return;
      fetch(`${C().supabaseUrl}/rest/v1/rpc/register_excluded_visitor`, {
        method: "POST",
        headers: { apikey: C().supabaseAnonKey, Authorization: `Bearer ${tok}`, "Content-Type": "application/json" },
        body: JSON.stringify({ p_visitor: id })
      }).catch(() => {});
    } catch (e) {}
  }
  // If this browser is already flagged, or nobody is signed in, tracking can
  // start immediately. If there is a login, wait for an admin check so the
  // owner's first page view is not counted before the flag is set.
  let trackingReady = false;
  const pendingTrack = [];
  function whenTrackingReady(fn) {
    if (trackingReady) fn();
    else pendingTrack.push(fn);
  }
  function releaseTracking() {
    if (trackingReady) return;
    trackingReady = true;
    while (pendingTrack.length) {
      try { pendingTrack.shift()(); } catch (e) {}
    }
  }
  function prepareOwnerTracking() {
    if (ownerFlag()) {
      registerOwnerVisitor();
      releaseTracking();
      return;
    }
    const tok = loginToken();
    if (!tok || !hasDb()) {
      releaseTracking();
      return;
    }
    const t = setTimeout(releaseTracking, 2500);
    fetch(`${C().supabaseUrl}/rest/v1/rpc/is_admin`, {
      method: "POST",
      headers: { apikey: C().supabaseAnonKey, Authorization: `Bearer ${tok}`, "Content-Type": "application/json" },
      body: "{}"
    }).then(r => r.ok ? r.json() : false).then(isAdm => {
      if (isAdm === true) {
        setOwnerFlag(true);
        registerOwnerVisitor();
      }
    }).catch(() => {}).finally(() => { clearTimeout(t); releaseTracking(); });
  }
  // Campaign tags from the link that brought this visitor in. Last touch is kept for the tab session (sessionStorage) and
  // rides along on key actions so a package click can be tied to e.g. the Instagram bio link. First touch is kept in this
  // browser (localStorage) and never overwritten. Only the three utm_ values are stored, nothing personal.
  function sessionUtm() {
    try { const u = JSON.parse(sessionStorage.getItem("psr_utm") || "null"); return u && typeof u === "object" ? { utm_source: u.s || null, utm_medium: u.m || null, utm_campaign: u.c || null } : {}; } catch (e) { return {}; }
  }
  function rememberUtm(s, m, c) {
    if (!s && !m && !c) return;
    try { sessionStorage.setItem("psr_utm", JSON.stringify({ s, m, c })); } catch (e) {}
    try { if (!localStorage.getItem("psr_utm_first")) localStorage.setItem("psr_utm_first", JSON.stringify({ s, m, c, t: Date.now() })); } catch (e) {}
  }
  // Short code for "where this happened": page name plus ?next= / ?from= when present (e.g. my-recruiting.fml).
  function pageKey() {
    try {
      let k = pagePath().replace(/^\/|\/$/g, "").replace(/\.html$/, "").replace(/\/index$/, "").replace(/\//g, "-") || "index";
      const q = new URLSearchParams(window.location.search), extra = q.get("next") || q.get("from");
      if (extra) k += "." + extra;
      return k.toLowerCase().replace(/[^a-z0-9_.-]/g, "-").slice(0, 40);
    } catch (e) { return "unknown"; }
  }
  function track(action, detail) {
    whenTrackingReady(() => {
      try {
        if (!ACTIONS.includes(action) || !canTrack()) return;
        const d = detail ? String(detail).toLowerCase().replace(/[^a-z0-9_.-]/g, "-").slice(0, 40) : null;
        fetch(`${C().supabaseUrl}/rest/v1/site_events`, {
          method: "POST", keepalive: true,
          headers: { apikey: C().supabaseAnonKey, Authorization: `Bearer ${loginToken() || C().supabaseAnonKey}`, "Content-Type": "application/json", Prefer: "return=minimal" },
          body: JSON.stringify(Object.assign({ path: pagePath().slice(0, 120), action, detail: d, first_page: false, visitor_id: visitorId(), ua: shortUa() }, sessionUtm()))
        }).catch(() => {});
      } catch (e) {}
    });
  }
  // ---- Buy step: ask for the Instagram handle before any Stripe payment link ----
  // Every Basic/Pro/Elite button that points at buy.stripe.com opens a small step first. The handle is required, is saved
  // with the click (public.buy_clicks: insert-only for the browser; the account id is added by the database when signed in),
  // and is appended to the SAME payment link as ?client_reference_id=ig_<handle> so the payment itself carries it.
  const STRIPE_HOST_RE = /^https:\/\/buy\.stripe\.com\//i;
  const BUY_PKGS = ["basic", "pro", "elite"];
  // ---- Paid order pass: a buyer who reached /order-details.html from Stripe is remembered on this device for 30 days,
  // so a reload, a closed tab or a trip back to the site never sends them to pay again. Removed once the details are sent.
  const PAID_KEY = "psr_paid_order", PAID_MS = 30 * 24 * 3600 * 1000;
  function paidPass() {
    try {
      const p = JSON.parse(localStorage.getItem(PAID_KEY) || "null");
      if (!p || typeof p.at !== "number" || Date.now() - p.at > PAID_MS) return null;
      return { pkg: BUY_PKGS.includes(p.pkg) ? p.pkg : "", session: typeof p.session === "string" ? p.session.slice(0, 200) : "", at: p.at };
    } catch (e) { return null; }
  }
  function markPaid(info) {
    try {
      const old = paidPass();
      const pkg = BUY_PKGS.includes(info && info.pkg) ? info.pkg : (old && old.pkg) || "";
      const session = String((info && info.session) || (old && old.session) || "").slice(0, 200);
      localStorage.setItem(PAID_KEY, JSON.stringify({ pkg, session, at: old ? old.at : Date.now() }));
    } catch (e) {}
  }
  function markPaidDone() { try { localStorage.removeItem(PAID_KEY); } catch (e) {} }
  function paidOrderLink(p) {
    const q = new URLSearchParams();
    if (p && p.pkg) q.set("pkg", p.pkg);
    if (p && p.session) q.set("session_id", p.session);
    const qs = q.toString();
    return "/order-details.html" + (qs ? "?" + qs : "");
  }
  function normHandle(raw) {
    let h = String(raw == null ? "" : raw).trim();
    h = h.replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "").replace(/[/?#].*$/, "").replace(/^@+/, "").toLowerCase();
    if (!h) return { ok: false, msg: "Enter your Instagram handle to continue." };
    if (/\s/.test(h)) return { ok: false, msg: "No spaces. Type just the handle, like @yourhandle." };
    if (!/^[a-z0-9._]+$/.test(h)) return { ok: false, msg: "Handles can only use letters, numbers, periods and underscores." };
    if (h.length > 30) return { ok: false, msg: "Instagram handles are 30 characters or fewer." };
    if (/\.\./.test(h) || /\.$/.test(h)) return { ok: false, msg: "A handle can't have two periods in a row or end with a period." };
    return { ok: true, handle: h };
  }
  // Stripe keeps only letters, digits, '-' and '_' in client_reference_id, so '.' travels as '-' (handles never contain '-').
  // The payment-alert function reverses this (supabase/functions/stripe-payment-alert/instagram.ts).
  function igRefId(h) { return "ig_" + String(h).toLowerCase().replace(/\./g, "-"); }
  // ---- Referrals: https://peachstaterecruits.com/?ref=<Peach State account username> ----
  // Only a real account username counts (referral_code_ok checks public.usernames; the database checks again on every
  // order, checkout start and referral row). The referrer is remembered on this device for 30 days (newest valid link
  // wins) and rides along to Stripe in the same
  // client_reference_id as the buyer: ig_<buyer>--ref-<referrer>. Encoded handles never contain "--" (no ".." in a
  // handle), so the payment-alert function can split it safely. The buyer pays the normal price; nothing changes in Stripe.
  const REF_KEY = "psr_ref", REF_DAYS = 30;
  // A referral code is a Peach State account username (same rules as the account function: 3 to 20 letters, numbers,
  // dots or underscores, not starting or ending with a dot or underscore). ".." is refused so the code can ride in
  // client_reference_id ('.' travels as '-', and "--" separates the buyer from the referrer).
  function normUsername(raw) {
    const u = String(raw == null ? "" : raw).trim().replace(/^@+/, "").toLowerCase();
    if (!u) return { ok: false, msg: "Enter their Peach State username." };
    if (!/^[a-z0-9_.]{3,20}$/.test(u) || /^[._]|[._]$/.test(u) || /\.\./.test(u)) return { ok: false, msg: "Usernames are 3 to 20 letters, numbers, dots or underscores." };
    return { ok: true, handle: u };
  }
  // Is this a real account username? true / false, or null when the check couldn't run (offline, no database).
  const refChecks = {}, refPending = {};
  function refCodeOk(handle) {
    const r = normUsername(handle);
    if (!r.ok) return Promise.resolve(false);
    if (refChecks[r.handle] !== undefined) return Promise.resolve(refChecks[r.handle]);
    if (!hasDb()) return Promise.resolve(null);
    if (refPending[r.handle]) return refPending[r.handle];
    return refPending[r.handle] = fetch(`${C().supabaseUrl}/rest/v1/rpc/referral_code_ok`, {
      method: "POST", headers: { apikey: C().supabaseAnonKey, Authorization: `Bearer ${C().supabaseAnonKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_code: r.handle })
    }).then(res => res.ok ? res.json() : null).then(v => {
      if (v === true || v === false) refChecks[r.handle] = v;
      return v === true || v === false ? v : null;
    }).catch(() => null).finally(() => { delete refPending[r.handle]; });
  }
  function captureRef() {
    try {
      const raw = new URLSearchParams(window.location.search).get("ref");
      if (!raw) return;
      const r = normUsername(raw);
      if (!r.ok) return;
      // A link only counts once the username is confirmed as a real account; a made-up code is never kept.
      refCodeOk(r.handle).then(ok => {
        if (ok !== true) return;
        try { localStorage.setItem(REF_KEY, JSON.stringify({ handle: r.handle, at: Date.now(), ok: true })); } catch (e) {}
        track("ref_land", r.handle);
        const box = buyEl && !buyEl.hidden && buyEl.querySelector("#buyStepRef");
        if (box && !box.value) box.value = r.handle;
      });
    } catch (e) {}
  }
  // Keep a referrer the buyer chose (a checked real account) so the order form after payment starts with it.
  function saveRef(handle) {
    try { localStorage.setItem(REF_KEY, JSON.stringify({ handle, at: Date.now(), ok: true })); } catch (e) {}
  }
  // "Who referred you?" on the order form and the upload pages (after payment). Starts with the saved referral
  // link's username; the buyer can change or clear it.
  function refField(input) {
    if (!input) return;
    if (!input.value.trim()) { const r = currentRef(null); if (r) { input.value = r; if (refChecks[r] === undefined) refChecks[r] = true; } }
    input.addEventListener("input", () => { if (/^\s*@/.test(input.value)) input.value = input.value.replace(/^\s*@+/, ""); input.removeAttribute("aria-invalid"); });
    input.addEventListener("change", () => { const v = input.value.trim(); if (v) refCodeOk(v); });
  }
  // Blank is fine: { ok: true, handle: null }. A real account: { ok: true, handle }. Otherwise { ok: false, msg }.
  // If the check can't run (offline), the username goes through and the database checks it again.
  async function checkRefField(raw, buyer) {
    const t = String(raw == null ? "" : raw).trim();
    if (!t) return { ok: true, handle: null };
    const r = normUsername(t);
    if (!r.ok) return { ok: false, msg: "Who referred you: " + r.msg + " Or leave it blank." };
    if (buyer && r.handle === String(buyer).trim().replace(/^@+/, "").toLowerCase()) return { ok: false, msg: "You can't refer yourself. Leave \"Who referred you?\" blank or enter the friend who sent you." };
    const ok = await refCodeOk(r.handle);
    if (ok === false) return { ok: false, msg: "We can't find that Peach State username. Check the spelling, or leave \"Who referred you?\" blank." };
    if (ok === true) saveRef(r.handle);
    return { ok: true, handle: r.handle };
  }
  function currentRef(buyer) {
    try {
      const v = JSON.parse(localStorage.getItem(REF_KEY) || "null");
      if (!v || !v.handle || v.ok !== true || !normUsername(v.handle).ok) return null;
      if (!(Date.now() - Number(v.at) <= REF_DAYS * 864e5)) { localStorage.removeItem(REF_KEY); return null; }
      return v.handle === buyer ? null : v.handle;
    } catch (e) { return null; }
  }
  function clientRefId(buyer, ref) { return ref ? igRefId(buyer) + "--ref-" + igRefId(ref).slice(3) : igRefId(buyer); }
  function pkgFromLink(href) {
    try {
      const L = C().paymentLinks || {}, base = String(href).split("?")[0];
      return BUY_PKGS.find(id => L[id] && String(L[id]).split("?")[0] === base) || null;
    } catch (e) { return null; }
  }
  // The signed-in player's own profile slug (my_player() returns only the caller's row), or null. One request per page.
  let ownSlugP = null;
  function ownPlayerSlug() {
    if (ownSlugP) return ownSlugP;
    const tok = loginToken();
    if (!tok || !hasDb()) return (ownSlugP = Promise.resolve(null));
    return (ownSlugP = fetch(`${C().supabaseUrl}/rest/v1/rpc/my_player`, { method: "POST", headers: { apikey: C().supabaseAnonKey, Authorization: `Bearer ${tok}`, "Content-Type": "application/json" }, body: "{}" })
      .then(r => r.ok ? r.json() : []).then(rows => (Array.isArray(rows) && rows[0] && rows[0].slug) || null).catch(() => null));
  }
  function buyTarget(e) {
    const a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a || a.dataset.psrGo || !STRIPE_HOST_RE.test(a.href)) return null;
    const pkg = (a.dataset.pkg || "").toLowerCase();
    const id = BUY_PKGS.includes(pkg) ? pkg : pkgFromLink(a.href);
    // Where the button sits (data-buy-src="player_card"): added to the event detail as "<package>.<where>".
    const src = (a.dataset.buySrc || "").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 30);
    return id ? { a, id, src } : null;
  }
  function deviceKind() {
    const w = Math.min(window.screen ? screen.width : 1200, window.innerWidth || 1200);
    return w < 600 ? "phone" : w < 1024 ? "tablet" : "desktop";
  }
  function saveBuyClick(pkg, handle, ref) {
    try {
      if (isAutomated() || ownerFlag() || !hasDb()) return;
      const loc = window.location;
      if (loc.protocol !== "https:" || /^(localhost|127\.|0\.0\.0\.0)/.test(loc.hostname)) return;
      fetch(`${C().supabaseUrl}/rest/v1/buy_clicks`, {
        method: "POST", keepalive: true,
        headers: { apikey: C().supabaseAnonKey, Authorization: `Bearer ${loginToken() || C().supabaseAnonKey}`, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ visitor_id: visitorId(), package: pkg, page: pagePath().slice(0, 120), ig_handle: handle, ref_handle: ref || null, device: deviceKind(), ua: shortUa() })
      }).catch(() => {});
    } catch (e) {}
  }
  let buyEl = null, buyCtx = null, buyReturnFocus = null;
  function buyStepEl() {
    if (buyEl) return buyEl;
    const el = document.createElement("div");
    el.className = "buy-step"; el.hidden = true;
    el.innerHTML = `<div class="buy-step-card" role="dialog" aria-modal="true" aria-labelledby="buyStepT">
      <button class="buy-step-x" type="button" aria-label="Close" data-buy-close>&times;</button>
      <p class="buy-step-pkg" id="buyStepPkg"></p>
      <div class="buy-step-paid" id="buyStepPaid" hidden>
        <p><b>You already paid<span id="buyStepPaidPkg"></span>.</b> Finish your order here. You won't be charged again.</p>
        <a class="btn btn-peach btn-block" id="buyStepPaidGo" href="/order-details.html">Finish my order</a>
        <p class="buy-step-paid-or">Buying another feature? Keep going below.</p>
      </div>
      <div class="buy-step-title" id="buyStepT">What's your Instagram?</div>
      <p class="buy-step-sub">We use it to follow up on your order. Player or parent handle both work.</p>
      <form id="buyStepForm" novalidate>
        <label class="buy-step-lab" for="buyStepIg">Instagram handle</label>
        <div class="buy-step-field"><span aria-hidden="true">@</span>
          <input id="buyStepIg" name="ig" type="text" inputmode="text" enterkeyhint="go" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="60" placeholder="yourhandle" aria-describedby="buyStepErr" required></div>
        <p class="buy-step-err" id="buyStepErr" role="alert" aria-live="polite"></p>
        <label class="buy-step-lab" for="buyStepRef">Who sent you? <span class="buy-step-opt">Their Peach State username, optional</span></label>
        <div class="buy-step-field" id="buyStepRefField"><span aria-hidden="true">@</span>
          <input id="buyStepRef" name="ref" type="text" inputmode="text" enterkeyhint="go" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="60" placeholder="username" aria-describedby="buyStepRefErr"></div>
        <p class="buy-step-err" id="buyStepRefErr" role="alert" aria-live="polite"></p>
        <button class="btn btn-peach btn-block buy-step-go" type="submit">Continue to secure checkout</button>
        <button class="buy-step-cancel" type="button" data-buy-close>Cancel</button>
      </form>
      <p class="buy-step-note">Next you pay on Stripe's secure checkout page. The price doesn't change.</p>
    </div>`;
    document.body.appendChild(el);
    el.addEventListener("click", e => { if (e.target === el || (e.target.closest && e.target.closest("[data-buy-close]"))) closeBuyStep(); });
    el.querySelector("#buyStepForm").addEventListener("submit", e => { e.preventDefault(); submitBuyStep(); });
    el.querySelector("#buyStepIg").addEventListener("input", e => { if (/^\s*@/.test(e.target.value)) e.target.value = e.target.value.replace(/^\s*@+/, ""); setBuyErr(""); });
    el.querySelector("#buyStepRef").addEventListener("input", e => { if (/^\s*@/.test(e.target.value)) e.target.value = e.target.value.replace(/^\s*@+/, ""); setRefErr(""); });
    // Check a typed username as soon as they leave the box, so "Continue" doesn't wait on it.
    el.querySelector("#buyStepRef").addEventListener("change", e => { const v = e.target.value.trim(); if (v) refCodeOk(v); });
    el.addEventListener("keydown", e => {
      if (e.key === "Escape") { closeBuyStep(); return; }
      if (e.key !== "Tab") return;
      const f = [...el.querySelectorAll("button, input, a[href]")].filter(x => !x.disabled && x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    window.addEventListener("pageshow", e => { if (e.persisted) closeBuyStep(); });
    buyEl = el; return el;
  }
  function setBuyErr(msg) {
    const el = buyStepEl(), inp = el.querySelector("#buyStepIg");
    el.querySelector("#buyStepErr").textContent = msg || "";
    el.querySelector(".buy-step-field").classList.toggle("bad", !!msg);
    inp.setAttribute("aria-invalid", msg ? "true" : "false");
  }
  function setRefErr(msg) {
    const el = buyStepEl();
    el.querySelector("#buyStepRefErr").textContent = msg || "";
    el.querySelector("#buyStepRefField").classList.toggle("bad", !!msg);
    el.querySelector("#buyStepRef").setAttribute("aria-invalid", msg ? "true" : "false");
  }
  function closeBuyStep() {
    if (!buyEl || buyEl.hidden) return;
    buyEl.hidden = true; buyCtx = null;
    document.documentElement.classList.remove("buy-step-open");
    const go = buyEl.querySelector(".buy-step-go"); go.disabled = false; go.textContent = "Continue to secure checkout";
    try { if (buyReturnFocus && buyReturnFocus.focus) buyReturnFocus.focus(); } catch (e) {}
  }
  function openBuyStep(a, id, src) {
    const tag = src ? id + "." + src : id;
    track("package_click", tag);
    const el = buyStepEl(), inp = el.querySelector("#buyStepIg");
    const p = ((C().packages) || []).find(x => x.id === id);
    buyCtx = { a, id, tag };
    buyReturnFocus = document.activeElement;
    el.querySelector("#buyStepPkg").textContent = p ? `${p.name}, $${p.price}` : "Your package";
    const paid = paidPass(), paidBox = el.querySelector("#buyStepPaid");
    paidBox.hidden = !paid;
    if (paid) {
      const pp = ((C().packages) || []).find(x => x.id === paid.pkg);
      el.querySelector("#buyStepPaidPkg").textContent = pp ? ` for the ${pp.name}` : "";
      el.querySelector("#buyStepPaidGo").href = paidOrderLink(paid);
    }
    let last = ""; try { last = localStorage.getItem("psr_buy_ig") || ""; } catch (e) {}
    inp.value = last; setBuyErr("");
    // A friend's referral link (?ref=, kept 30 days) fills in "Who sent you?"; the buyer can change or clear it.
    const savedRef = currentRef(null);
    if (savedRef && refChecks[savedRef] === undefined) refChecks[savedRef] = true; // confirmed when the link was opened
    el.querySelector("#buyStepRef").value = savedRef || ""; setRefErr("");
    el.hidden = false;
    document.documentElement.classList.add("buy-step-open");
    // Signed-in visitors: prefill the handle they used last time (their own rows only; the database enforces that).
    const tok = loginToken();
    if (tok && hasDb() && !last) {
      fetch(`${C().supabaseUrl}/rest/v1/buy_clicks?select=ig_handle&order=created_at.desc&limit=1`, { headers: { apikey: C().supabaseAnonKey, Authorization: `Bearer ${tok}` } })
        .then(r => r.ok ? r.json() : []).then(rows => {
          const h = rows && rows[0] && rows[0].ig_handle;
          if (h && buyCtx && !inp.value && normHandle(h).ok) inp.value = h;
        }).catch(() => {});
    }
    setTimeout(() => { try { if (paid) el.querySelector("#buyStepPaidGo").focus(); else { inp.focus(); inp.select(); } } catch (e) {} }, 60);
  }
  async function submitBuyStep() {
    if (!buyCtx) return;
    const el = buyStepEl(), inp = el.querySelector("#buyStepIg");
    const r = normHandle(inp.value);
    if (!r.ok) { setBuyErr(r.msg); inp.focus(); return; }
    setBuyErr("");
    inp.value = r.handle;
    let waited = false;
    try { localStorage.setItem("psr_buy_ig", r.handle); } catch (e) {}
    const refInp = el.querySelector("#buyStepRef");
    let ref = null;
    if (refInp.value.trim()) {
      const rr = normUsername(refInp.value);
      if (!rr.ok) { setRefErr(rr.msg); refInp.focus(); return; }
      if (rr.handle === r.handle) { setRefErr("You can't refer yourself. Leave this blank or enter the friend who sent you."); refInp.focus(); return; }
      // Only a real Peach State account counts. If the check can't run, go on: the database checks it again.
      let ok = refChecks[rr.handle];
      if (ok === undefined) {
        const gb = el.querySelector(".buy-step-go"), was = gb.textContent;
        if (gb.disabled) return;
        waited = true; gb.disabled = true; gb.textContent = "Checking username...";
        ok = await refCodeOk(rr.handle);
        gb.disabled = false; gb.textContent = was;
      }
      if (ok === false) { setRefErr("We can't find that username. Check the spelling, or leave this blank."); refInp.focus(); return; }
      setRefErr(""); refInp.value = rr.handle; ref = rr.handle;
      if (ok === true) saveRef(rr.handle);
    }
    // Checkout started: the handle passed and the payment page is about to open (detail: package id).
    track("checkout_start", buyCtx.tag || buyCtx.id);
    saveBuyClick(buyCtx.id, r.handle, ref);
    // Same payment link, same tab behavior as the button had, with the handle riding along.
    let url = buyCtx.a.href;
    try { const u = new URL(url); u.searchParams.set("client_reference_id", clientRefId(r.handle, ref)); url = u.toString(); } catch (e) {}
    const go = el.querySelector(".buy-step-go"); go.disabled = true; go.textContent = "Opening secure checkout...";
    const nav = document.createElement("a");
    nav.href = url; nav.dataset.psrGo = "1";
    // After waiting on the username check, a new tab could be blocked as a pop-up, so open checkout in this tab instead.
    if (buyCtx.a.target && !waited) nav.target = buyCtx.a.target;
    nav.rel = "noopener";
    nav.style.display = "none"; document.body.appendChild(nav);
    nav.click(); nav.remove();
    // Checkout opened in another tab: close this step so the page is clean when they come back. Same tab: it's leaving anyway.
    setTimeout(() => { if (buyEl && !buyEl.hidden) { if (nav.target === "_blank") closeBuyStep(); else { go.disabled = false; go.textContent = "Continue to secure checkout"; } } }, 700);
  }
  // Package buttons anywhere on the site: <a data-pkg="pro"> (or any link to a Stripe payment link).
  // Any element: <a data-track="camp_click" data-track-detail="d1">.
  // "Send to a parent" (guide pages): the phone share sheet, else copy the message. Without JavaScript the link is a mailto.
  document.addEventListener("click", e => {
    const a = e.target.closest ? e.target.closest("[data-share-parent]") : null;
    if (!a) return;
    const text = a.dataset.shareText || "", url = a.dataset.shareUrl || location.href;
    e.preventDefault();
    if (navigator.share) { navigator.share({ title: "Peach State Recruits", text, url }).catch(() => {}); return; }
    copyText(text + " " + url, "Copied. Paste it in a text or email to a parent.");
  });
  document.addEventListener("click", e => {
    if (!e.target.closest) return;
    const buy = buyTarget(e);
    if (buy) { e.preventDefault(); openBuyStep(buy.a, buy.id, buy.src); }
    else { const a = e.target.closest("[data-pkg]"); if (a) track("package_click", a.dataset.pkg); }
    const t = e.target.closest("[data-track]"); if (t) track(t.dataset.track, t.dataset.trackDetail);
  }, true);
  document.addEventListener("auxclick", e => {
    if (e.button !== 1) return;
    const buy = buyTarget(e);
    if (buy) { e.preventDefault(); openBuyStep(buy.a, buy.id, buy.src); }
  }, true);

  function trackPage() {
    whenTrackingReady(() => {
    try {
      const loc = window.location;
      if (!canTrack()) return;
      const q = new URLSearchParams(loc.search);
      const path = pagePath();
      let first = false;
      try { first = !sessionStorage.getItem("psr_visit"); sessionStorage.setItem("psr_visit", "1"); } catch (e) {}
      let ref = null;
      if (document.referrer) {
        const h = new URL(document.referrer).hostname.replace(/^(www|m|l|lm)\./, "");
        if (h && h !== loc.hostname) ref = h.slice(0, 60);
      }
      const tag = (k, n) => { const v = (q.get(k) || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "-").slice(0, n); return v || null; };
      rememberUtm(tag("utm_source", 40), tag("utm_medium", 40), tag("utm_campaign", 60));
      const w = Math.min(window.screen ? screen.width : 1200, window.innerWidth || 1200);
      const device = w < 600 ? "phone" : w < 1024 ? "tablet" : "desktop";
      fetch(`${C().supabaseUrl}/rest/v1/site_events`, {
        method: "POST", keepalive: true,
        headers: { apikey: C().supabaseAnonKey, Authorization: `Bearer ${loginToken() || C().supabaseAnonKey}`, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ path: path.slice(0, 120), ref, utm_source: tag("utm_source", 40), utm_medium: tag("utm_medium", 40), utm_campaign: tag("utm_campaign", 60), device, first_page: first, visitor_id: visitorId(), ua: shortUa() })
      }).catch(() => {});
    } catch (e) {}
    });
  }
  // Package section seen: once per page load, when a quarter of #packages or any [data-pkg-section] (or 40% of the screen) is in view.
  // Observe only; never changes the page or any button.
  function watchPackages() {
    try {
      if (!("IntersectionObserver" in window)) return;
      const els = document.querySelectorAll("#packages, [data-pkg-section]");
      if (!els.length) return;
      let sent = false;
      const io = new IntersectionObserver(entries => {
        if (sent) return;
        const vh = window.innerHeight || 700;
        if (entries.some(en => en.isIntersecting && (en.intersectionRatio >= 0.25 || en.intersectionRect.height >= vh * 0.4))) { sent = true; io.disconnect(); track("pkg_section_view", pageKey()); }
      }, { threshold: [0, 0.1, 0.25, 0.5, 1] });
      els.forEach(el => io.observe(el));
    } catch (e) {}
  }
  prepareOwnerTracking();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => { trackPage(); watchPackages(); }, { once: true }); else { trackPage(); watchPackages(); }


  // Compact real-feature proof shown next to the $25 button and on Get featured.
  // Beck Hoover's Instagram post was verified live on @peachstaterecruits
  // (https://www.instagram.com/p/Df0o6AulBGh/ embed). Package is not certain, so the
  // title says "A real feature" rather than "A real Basic feature".
  const FEATURE_PROOF_POST = "https://www.instagram.com/p/Df0o6AulBGh/";
  function basicFeatureProof() {
    const name = "Beck Hoover";
    const post = FEATURE_PROOF_POST;
    const jpg = "images/players/beck-hoover-480.jpg";
    const webp = "images/players/beck-hoover-480.webp";
    return `<aside class="feat-proof" aria-label="A real feature">
      <a class="feat-proof-media" href="${esc(post)}" target="_blank" rel="noopener">
        <picture>
          <source type="image/webp" srcset="${esc(webp)}">
          <img src="${esc(jpg)}" alt="${esc(name)} feature cover" width="480" height="295" loading="lazy" decoding="async">
        </picture>
      </a>
      <div class="feat-proof-copy">
        <p class="feat-proof-title">A real feature: ${esc(name)}</p>
        <p class="feat-proof-includes">Highlight edit, custom graphic, write-up, collab post, profile page, and up to 3 videos.</p>
        <a class="feat-proof-link" href="${esc(post)}" target="_blank" rel="noopener">See the post</a>
      </div>
    </aside>`;
  }

  
  // Long static card lists (players/ list pages): show the first batch, then "Show more". Every card stays in
  // the HTML for search engines; only the view is shortened.
  function pageLongLists() {
    document.querySelectorAll(".samples[data-more]").forEach(box => {
      const per = +box.dataset.more || 24, cards = [...box.children].filter(c => c.matches("a.pc, .pc"));
      if (cards.length <= per) return;
      let shown = per;
      const btnWrap = document.createElement("div"); btnWrap.className = "more-wrap"; btnWrap.style.cssText = "grid-column:1/-1;text-align:center";
      const btn = document.createElement("button"); btn.type = "button"; btn.className = "btn btn-line"; btnWrap.appendChild(btn); box.appendChild(btnWrap);
      const paint = () => { cards.forEach((c, i) => { c.hidden = i >= shown; }); btn.textContent = `Show more players (${Math.max(0, cards.length - shown)} left)`; btnWrap.hidden = shown >= cards.length; };
      btn.onclick = () => { const at = shown; shown += per; paint(); if (cards[at]) cards[at].focus(); };
      paint();
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", pageLongLists); else pageLongLists();

  // Phone buy bar (Dec 18): on every public page for phone visitors, "Get featured, from $25" with an Order
  // button for the Basic feature. Order goes through the same Instagram-handle step and Basic link as every
  // other buy button, tracked as package_click "basic.site_bar". Not added on the home page (it has its own
  // bar), on player profiles (players share them, so since Dec 22 they carry no order prompt at all), or on
  // account, admin, order, upload and legal pages. It shows after a short scroll and steps aside while the footer, the
  // page's own buy card, packages or a menu is on screen, and while someone is typing.
  function getBar() {
    try {
      if (document.getElementById("buybar") || document.getElementById("psrGetbar")) return;
      const path = pagePath();
      if (/^\/(index\.html)?$|^\/(account|admin|admin-recruiting|order-details|coach-quote|privacy|terms)\.html$|^\/(upload|preview)\/|^\/player(\.html$|\/)/.test(path)) return;
      const pk = (C().packages || []).map(p => +p.price).filter(n => n > 0);
      const from = pk.length ? Math.min(...pk) : 25;
      const price = "$" + (Number.isInteger(from) ? from : from.toFixed(2));
      const link = (C().paymentLinks || {}).basic || "";
      const css = document.createElement("style");
      css.textContent = `.psr-getbar{display:none}
@media (max-width:640px){
.psr-getbar{display:flex;align-items:center;gap:10px;position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:40;padding:8px 8px 8px 14px;border-radius:16px;background:rgba(12,22,44,.94);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,.1);box-shadow:0 30px 60px -20px rgba(0,0,0,.55);transform:translateY(140%);transition:transform .3s cubic-bezier(.2,.7,.2,1)}
.psr-getbar.is-on{transform:none}
.psr-getbar p{flex:1 1 auto;min-width:0;max-width:none;margin:0;color:#fff;font-size:14px;line-height:1.3}
.psr-getbar p b{color:#f2803f;font-weight:700;white-space:nowrap}
.psr-getbar a{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 22px;border-radius:10px;background:#f2803f;color:#14213d;text-decoration:none;font-family:"Barlow Condensed","Arial Narrow",sans-serif;font-style:italic;font-weight:800;font-size:20px;line-height:1;letter-spacing:0;text-transform:uppercase}
.psr-getbar a:hover{background:#f69660}
.psr-getbar a:focus-visible{outline:3px solid #fff;outline-offset:2px}
html.has-getbar body{padding-bottom:calc(84px + env(safe-area-inset-bottom))}
}
@media (prefers-reduced-motion:reduce){.psr-getbar{transition:none}}`;
      document.head.appendChild(css);
      const bar = document.createElement("div");
      bar.className = "psr-getbar"; bar.id = "psrGetbar";
      const href = link ? `href="${esc(link)}" data-pkg="basic" data-buy-src="site_bar" rel="noopener"` : `href="/#packages"`;
      bar.innerHTML = `<p>Get featured, <b>from ${esc(price)}</b></p><a ${href}>Order</a>`;
      document.body.appendChild(bar);
      document.documentElement.classList.add("has-getbar");
      const btn = bar.querySelector("a");
      const inView = new Set();
      let typing = false, scrolled = false;
      const menuOpen = () => !!document.querySelector(".mobile-menu.open, .sn-menu.open, .menu[data-open], html.buy-step-open");
      const paint = () => {
        const on = scrolled && !inView.size && !typing && !menuOpen() && !document.querySelector(".p-sticky");
        if (bar.classList.contains("is-on") === on) return;
        bar.classList.toggle("is-on", on);
        bar.setAttribute("aria-hidden", String(!on));
        btn.tabIndex = on ? 0 : -1;
      };
      bar.setAttribute("aria-hidden", "true"); btn.tabIndex = -1;
      // A short scroll: 320px, less on short pages; a page that barely scrolls shows it right away.
      const onScroll = () => {
        const vh = window.innerHeight || 800, max = document.documentElement.scrollHeight - vh;
        const s = (window.scrollY || 0) > (max < 120 ? -1 : Math.min(320, vh * 0.4, max * 0.5));
        if (s !== scrolled) { scrolled = s; paint(); }
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      // The page's own buy cards and packages: any other buy link, plus the known card and section blocks.
      const OWN = "#packages, [data-pkg-section], .plans, .lvl-getfeat, .pf-buy, .cta-mini, .feat, a[href*='buy.stripe.com'], footer, .footer";
      let io = null, rescan = 0;
      const watch = () => {
        rescan = 0;
        if (!io) return;
        document.querySelectorAll(OWN).forEach(el => { if (!bar.contains(el)) io.observe(el); });
        inView.forEach(el => { if (!el.isConnected) inView.delete(el); });
      };
      if ("IntersectionObserver" in window) {
        io = new IntersectionObserver(es => { es.forEach(e => e.isIntersecting ? inView.add(e.target) : inView.delete(e.target)); paint(); });
        watch();
      }
      const field = el => el && el.matches && el.matches("input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select, [contenteditable]");
      document.addEventListener("focusin", e => { if (field(e.target)) { typing = true; paint(); } });
      document.addEventListener("focusout", () => { setTimeout(() => { typing = field(document.activeElement); paint(); }, 0); });
      new MutationObserver(muts => {
        if (!rescan && muts.some(m => m.type === "childList")) rescan = setTimeout(() => { watch(); onScroll(); }, 250);
        paint();
      }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["class", "data-open"], childList: true });
      onScroll(); paint();
    } catch (e) {}
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", getBar, { once: true }); else getBar();
  // The site header (menu, Free tools dropdown, Log in) on every page, including those that never called PSR.initNav().
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initNav, { once: true }); else initNav();

  // Light motion on scroll (Dec 22): sections below the first screen fade and rise 12px into place as they come into
  // view; on the homepage the package cards, steps and questions come in one after another. Transform and
  // opacity only, so nothing moves the layout. Only blocks still below the first screen when the page loads are touched,
  // so nothing on screen blinks; off for reduced motion and in print; with no script nothing is ever hidden.
  function scrollMotion() {
    try {
      if (reducedMotion() || !("IntersectionObserver" in window)) return;
      const main = document.querySelector("main"); if (!main) return;
      const GROUP = ".pk, .how-steps li, .faq-list details, .lp-ex li, .proof li";
      const fold = window.innerHeight || 800, picked = [];
      const below = el => el.getBoundingClientRect().top > fold;
      main.querySelectorAll("section").forEach(sec => {
        if (sec.parentElement && sec.parentElement.closest("main section")) return; // nested: its outer section decides
        if (!sec.querySelector(GROUP)) { if (below(sec)) picked.push([sec, 0]); return; }
        // A section of cards: its heading, then each card with a short stagger.
        sec.querySelectorAll("h2").forEach(h => { if (below(h)) picked.push([h, 0]); });
        sec.querySelectorAll(GROUP).forEach(el => {
          if (!below(el)) return;
          const i = [...el.parentElement.children].indexOf(el);
          picked.push([el, Math.min(i, 4) * 60]);
        });
      });
      if (!picked.length) return;
      const css = document.createElement("style");
      css.textContent = ".sn-rv{opacity:0;transform:translateY(12px)}.sn-rv.sn-in{opacity:1;transform:none;transition:opacity .45s cubic-bezier(.16,1,.3,1),transform .45s cubic-bezier(.16,1,.3,1);transition-delay:var(--sn-d,0ms)}@media print{.sn-rv{opacity:1!important;transform:none!important}}@media (prefers-reduced-motion:reduce){.sn-rv{opacity:1!important;transform:none!important;transition:none!important}}";
      document.head.appendChild(css);
      const io = new IntersectionObserver(es => es.forEach(e => {
        if (!e.isIntersecting) return;
        e.target.classList.add("sn-in"); io.unobserve(e.target);
        // Hand the element back to its own styles once it has arrived (keeps hover and other transitions intact).
        setTimeout(() => { e.target.classList.remove("sn-rv", "sn-in"); e.target.style.removeProperty("--sn-d"); }, 1200);
      }), { threshold: 0 }); // any pixel in view: the last block on a short page still arrives
      picked.forEach(([el, d]) => { el.classList.add("sn-rv"); if (d) el.style.setProperty("--sn-d", d + "ms"); io.observe(el); });
      // Backup for pages that copy or move their own markup: anything still faded that is on screen arrives.
      let raf = 0;
      const sweep = () => { raf = 0; document.querySelectorAll(".sn-rv:not(.sn-in)").forEach(el => { const r = el.getBoundingClientRect(); if (r.height && r.top < innerHeight && r.bottom > 0) { el.classList.add("sn-in"); setTimeout(() => el.classList.remove("sn-rv", "sn-in"), 1200); } }); };
      const later = () => { if (!raf) raf = requestAnimationFrame(sweep); };
      addEventListener("scroll", later, { passive: true }); addEventListener("resize", later);
    } catch (e) {}
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", scrollMotion, { once: true }); else scrollMotion();

window.PSR = { track, pageKey, renderAccountNav, loadPlayerOfWeek, renderPlayerOfWeek, weekLabel, findPotwPlayer, isPotwPlayer, featuredForHome, esc, LOGO, logoMark, cover, coverOrImage, photoFrame, photoFallback, photoSrc, photoVariants, cardPhotoUrl, publicAssetUrl, hydratePhotos, preloadCardPhotos, initials, PHOTO_SIZES, IMAGE_ACCEPT, prepareImageFile, isHeicFile, isImageFile, payLink, checkoutEnabled, checkoutDmHref, checkoutCtaLabel, applyCheckoutCopy, basicFeatureProof, toast, loadPlayers, loadPlayersProgressive, countView, recordLinkOpen, recentFromPlayers, fromRow, hasDb, PLAYER_COLS, profileUrl, siteBase, shareProfileUrl, displayUrl,
    ICON, initNav, reveal, fitVideo, playIg, igPermalink, copyText, shareLink, qrSvg, reducedMotion, parseVideo, videoHtml, VIDEO_LABEL };
  window.PSR.buyStep = { normHandle, normUsername, igRefId, clientRefId, currentRef, refCodeOk, refField, checkRefField };
  Object.assign(window.PSR, { paidPass, markPaid, markPaidDone, paidOrderLink });
  window.PSR.ownPlayerSlug = ownPlayerSlug;
  captureRef();
})();
